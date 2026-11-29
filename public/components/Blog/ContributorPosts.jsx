import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { isPublicBlogCoverPath } from "./BlogPresentation.jsx";
import { requestBlog } from "./blogApi.js";
import "./ContributorPosts.css";

const FIELDS = [
    { name: "title", label: "Title", maxLength: 160 },
    { name: "summary", label: "Summary", maxLength: 400, rows: 3 },
    { name: "content", label: "Article content", maxLength: 30000, rows: 12 },
    { name: "coverImageUrl", label: "Cover image path", maxLength: 255, optional: true }
];
const STATUS_LABELS = {
    draft: "Draft",
    pending: "Awaiting review",
    approved: "Approved",
    rejected: "Rejected"
};

function postFields(post) {
    return {
        title: post?.title ?? "",
        summary: post?.summary ?? "",
        content: post?.content ?? "",
        coverImageUrl: post?.coverImageUrl ?? ""
    };
}

export default function ContributorPosts({ canPublish = false, startEditing = false }) {
    const { getToken } = useAuth();
    const [posts, setPosts] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [editor, setEditor] = useState(() => startEditing ? postFields() : null);
    const [values, setValues] = useState(postFields());
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const editorHeading = useRef(null);
    const newPostButton = useRef(null);
    const returnFocus = useRef(null);

    const editing = editor !== null && posts !== null;
    const submitLabel = canPublish ? "Publish post" : "Submit for review";
    const dirty = editing && FIELDS.some(({ name }) => values[name] !== (editor[name] ?? ""));

    useEffect(() => {
        const controller = new AbortController();

        requestBlog(getToken, "/mine", { signal: controller.signal })
            .then(data => {
                if (controller.signal.aborted) return;
                if (!Array.isArray(data)) throw new Error("Could not read your posts. Try again.");
                setPosts(data);
            })
            .catch(requestError => {
                if (!controller.signal.aborted) setLoadError(requestError.message);
            });

        return () => controller.abort();
    }, [getToken, loadAttempt]);

    useEffect(() => {
        if (editing) editorHeading.current?.focus();
        else returnFocus.current?.focus();
    }, [editing]);

    function openEditor(post, event) {
        if (dirty && !window.confirm("Discard your unsaved changes?")) return;
        const nextValues = postFields(post);
        returnFocus.current = event.currentTarget;
        setEditor(post || nextValues);
        setValues(nextValues);
        setError("");
        setNotice("");
        if (editing) editorHeading.current?.focus();
    }

    function closeEditor() {
        if (dirty && !window.confirm("Discard your unsaved changes?")) return;
        returnFocus.current ??= newPostButton.current;
        setEditor(null);
        setError("");
    }

    async function savePost(event) {
        event.preventDefault();
        if (busy) return;

        const body = {
            title: values.title.trim(),
            summary: values.summary.trim(),
            content: values.content.trim(),
            coverImageUrl: values.coverImageUrl.trim()
        };
        const invalid = FIELDS.find(({ name, maxLength, optional }) =>
            (!optional && !body[name]) || body[name].length > maxLength
        );

        setError("");
        setNotice("");
        if (invalid) {
            setError(`Enter ${invalid.label.toLowerCase()} (1 to ${invalid.maxLength} characters).`);
            event.currentTarget.elements.namedItem(invalid.name)?.focus();
            return;
        }

        if (body.coverImageUrl && !isPublicBlogCoverPath(body.coverImageUrl)) {
            setError("Enter a site image path such as /images/awareness-festival.png.");
            event.currentTarget.elements.namedItem("coverImageUrl")?.focus();
            return;
        }

        setBusy("saving");
        try {
            const data = await requestBlog(getToken, editor.id ? `/mine/${editor.id}` : "/mine", {
                method: editor.id ? "PUT" : "POST",
                body
            });
            const post = { ...editor, ...body, id: editor.id ?? data.id, status: "draft" };
            setPosts(current => [post, ...current.filter(item => item.id !== post.id)]);
            setEditor(post);
            setValues(body);
            setNotice("Draft saved.");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy("");
        }
    }

    async function submitPost() {
        if (busy || dirty || !editor?.id || editor.status !== "draft") return;

        setBusy("submitting");
        setNotice("");
        setError("");
        try {
            const { status } = await requestBlog(getToken, `/mine/${editor.id}/submit`, { method: "POST" });
            const published = status === "approved";
            setPosts(current => current.map(post =>
                post.id === editor.id
                    ? { ...post, status, published: published || post.published, reviewFeedback: published ? null : post.reviewFeedback }
                    : post
            ));
            returnFocus.current = newPostButton.current;
            setEditor(null);
            setNotice(published ? "Post published." : "Post submitted for review.");
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy("");
        }
    }

    return (
        <div className="contributor-posts">
            <div className="account-welcome">
                <h1>My blog posts</h1>
                <p>{canPublish ? "Write, save, and publish your posts." : "Write a post and send it to an administrator for review."}</p>
            </div>

            <div className="contributor-posts__actions">
                <button
                    ref={newPostButton}
                    type="button"
                    className="button button--primary"
                    disabled={!posts || Boolean(busy)}
                    onClick={event => openEditor(null, event)}
                >
                    New post
                </button>
            </div>
            <div role="status">{notice}</div>

            {editing && (
                <section className="account-empty-state" aria-labelledby="post-editor-title">
                    <h2 ref={editorHeading} id="post-editor-title" tabIndex={-1}>
                        {editor.id ? "Edit post" : "New post"}
                    </h2>
                    {(editor.publishedAt || editor.published) && (
                        <p>{canPublish
                            ? "The current version stays public until you publish your changes."
                            : "The current version stays public while your changes are reviewed."}</p>
                    )}
                    <form onSubmit={savePost}>
                        <fieldset className="contributor-posts__fields" disabled={Boolean(busy)}>
                            <legend>Post details</legend>
                            {FIELDS.map(({ name, label, maxLength, rows, optional }) => {
                                const Field = rows ? "textarea" : "input";
                                return (
                                    <label key={name} htmlFor={`blog-${name}`}>
                                        <span>{label}{optional && " (optional)"}</span>
                                        <Field
                                            id={`blog-${name}`}
                                            name={name}
                                            type={rows ? undefined : "text"}
                                            rows={rows}
                                            required={!optional}
                                            aria-describedby={optional ? "blog-cover-hint" : undefined}
                                            maxLength={maxLength}
                                            value={values[name]}
                                            onChange={event => setValues({ ...values, [name]: event.target.value })}
                                        />
                                        {optional && (
                                            <small id="blog-cover-hint">
                                                Use an existing site image, for example /images/awareness-festival.png.
                                            </small>
                                        )}
                                    </label>
                                );
                            })}
                        </fieldset>

                        <div className="contributor-posts__actions">
                            <button type="submit" className="button button--primary" disabled={Boolean(busy)}>
                                {busy === "saving" ? "Saving…" : "Save draft"}
                            </button>
                            <button
                                type="button"
                                className="button button--outline"
                                onClick={submitPost}
                                disabled={Boolean(busy) || dirty || !editor.id || editor.status !== "draft"}
                            >
                                {busy === "submitting" ? (canPublish ? "Publishing…" : "Submitting…") : submitLabel}
                            </button>
                            <button
                                type="button"
                                className="button button--outline"
                                onClick={closeEditor}
                                disabled={Boolean(busy)}
                            >
                                Close editor
                            </button>
                        </div>
                        {(dirty || !editor.id || editor.status !== "draft") && (
                            <p>{canPublish ? "Save your draft before publishing." : "Save your draft before submitting it for review."}</p>
                        )}
                        {error && <p className="contributor-posts__error" role="alert">{error}</p>}
                    </form>
                </section>
            )}

            <section className="account-empty-state" aria-labelledby="saved-posts-title">
                <h2 id="saved-posts-title">Your posts</h2>
                {loadError ? (
                    <>
                        <p className="contributor-posts__error" role="alert">{loadError}</p>
                        <button
                            type="button"
                            className="button button--outline"
                            onClick={() => {
                                setLoadError("");
                                setLoadAttempt(attempt => attempt + 1);
                            }}
                        >
                            Try again
                        </button>
                    </>
                ) : !posts ? (
                    <p role="status">Loading your posts…</p>
                ) : posts.length === 0 ? (
                    <p>You haven’t written any posts yet.</p>
                ) : (
                    <ul className="contributor-posts__list">
                        {posts.map(post => (
                            <li key={post.id}>
                                <h3>{post.title}</h3>
                                <p>
                                    <strong>{STATUS_LABELS[post.status]}</strong>
                                    {(post.publishedAt || post.published) && " · Published version live"}
                                </p>
                                {post.reviewFeedback && (
                                    <p className="contributor-posts__feedback">
                                        <strong>Review feedback</strong>
                                        <br />
                                        {post.reviewFeedback}
                                    </p>
                                )}
                                <p>{post.summary}</p>
                                {post.status !== "pending" && (
                                    <button
                                        type="button"
                                        className="button button--outline"
                                        aria-label={`Edit post: ${post.title}`}
                                        disabled={Boolean(busy)}
                                        onClick={event => openEditor(post, event)}
                                    >
                                        Edit post
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

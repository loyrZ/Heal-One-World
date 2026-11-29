import { useEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/react";
import { useApplicationPermissions } from "../../components/Account/ApplicationAccountGate.jsx";
import { BlogCover } from "../../components/Blog/BlogPresentation.jsx";
import ContributorPosts from "../../components/Blog/ContributorPosts.jsx";
import { requestBlog } from "../../components/Blog/blogApi.js";
import AdminLayout from "../AdminLayout.jsx";
import ConfirmDialog from "../classes/ConfirmDialog.jsx";
import "./AdminBlogPosts.css";

const STATUS_LABELS = {
    draft: "Unsubmitted revision",
    pending: "Awaiting review",
    approved: "Approved",
    rejected: "Rejected"
};

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function formatDate(value) {
    return DATE_FORMAT.format(new Date(value));
}

function PostStatus({ post }) {
    return (
        <p className="admin-blog__status">
            <strong>{STATUS_LABELS[post.status]}</strong>
            <span>{post.publishedAt ? "Published version live" : "Not published"}</span>
        </p>
    );
}

function PostDetails({ post, pending, onReview, onManage, headingRef }) {
    const [feedback, setFeedback] = useState("");

    function rejectPost(event) {
        event.preventDefault();
        if (feedback.trim()) onReview("reject", feedback.trim());
    }

    return (
        <section className="admin-blog__card" aria-labelledby="blog-review-title">
            <h2 id="blog-review-title" ref={headingRef} tabIndex={-1}>{post.title}</h2>
            <PostStatus post={post} />
            {post.status === "draft" && <p>Showing the published version while the author edits a draft.</p>}
            <dl className="admin-blog__metadata">
                <div><dt>Author</dt><dd>{post.authorName}</dd></div>
                {post.submittedAt && <div><dt>Submitted</dt><dd>{formatDate(post.submittedAt)}</dd></div>}
                {post.reviewedAt && (
                    <div>
                        <dt>Last review</dt>
                        <dd>{post.reviewerName || "Former administrator"} · {formatDate(post.reviewedAt)}</dd>
                    </div>
                )}
                {post.publishedAt && <div><dt>Published</dt><dd>{formatDate(post.publishedAt)}</dd></div>}
            </dl>

            <BlogCover src={post.coverImageUrl} />

            <h3>Summary</h3>
            <p className="admin-blog__text">{post.summary}</p>
            <h3>Article</h3>
            <p className="admin-blog__text">{post.content}</p>

            {post.reviewFeedback && (
                <>
                    <h3>Previous review feedback</h3>
                    <p className="admin-blog__text">{post.reviewFeedback}</p>
                </>
            )}

            {post.status === "pending" && (
                <form className="admin-blog__form" onSubmit={rejectPost}>
                    <label htmlFor="blog-rejection-feedback">Feedback for the contributor</label>
                    <textarea
                        id="blog-rejection-feedback"
                        value={feedback}
                        maxLength={1000}
                        rows={4}
                        required
                        disabled={pending}
                        onChange={event => setFeedback(event.target.value)}
                    />
                    <div className="admin-blog__actions">
                        <button
                            type="button"
                            className="button button--primary"
                            disabled={pending}
                            onClick={() => onReview("approve")}
                        >
                            Approve and publish
                        </button>
                        <button type="submit" className="button button--outline" disabled={pending || !feedback.trim()}>
                            Reject with feedback
                        </button>
                    </div>
                </form>
            )}

            <div className="admin-blog__actions">
                {post.publishedAt && (
                    <button
                        type="button"
                        className="button button--outline"
                        disabled={pending}
                        onClick={() => onManage("unpublish")}
                    >
                        Unpublish
                    </button>
                )}
                <button
                    type="button"
                    className="button button--outline"
                    disabled={pending}
                    onClick={() => onManage("delete")}
                >
                    Delete post
                </button>
            </div>
        </section>
    );
}

function AdminBlogReview() {
    const { getToken } = useAuth();
    const heading = useRef(null);
    const [posts, setPosts] = useState([]);
    const [selectedId, setSelectedId] = useState(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [confirmation, setConfirmation] = useState(null);

    const selectedPost = posts.find(post => post.id === selectedId);

    useEffect(() => {
        const controller = new AbortController();

        requestBlog(getToken, "/admin", { signal: controller.signal })
            .then(data => {
                if (controller.signal.aborted) return;
                if (!Array.isArray(data)) throw new Error("Could not read blog submissions.");
                setPosts(data);
                setLoading(false);
            })
            .catch(error => {
                if (controller.signal.aborted) return;
                setLoadError(error.message);
                setLoading(false);
            });

        return () => controller.abort();
    }, [getToken, loadAttempt]);

    useEffect(() => {
        if (selectedId !== null) heading.current?.focus();
    }, [selectedId]);

    function refreshPosts() {
        setLoading(true);
        setLoadError("");
        setActionError("");
        setLoadAttempt(attempt => attempt + 1);
    }

    function startManagement(action) {
        setActionError("");
        setConfirmation(action);
    }

    function closeConfirmation() {
        setConfirmation(null);
        setActionError("");
    }

    async function applyChange(action, feedback) {
        if (!selectedPost || busy || loading) return;

        const path = `/admin/${selectedPost.id}`;
        const messages = {
            approve: "Post approved and published.",
            reject: "Post rejected. The contributor can see your feedback.",
            unpublish: "Post unpublished.",
            delete: "Post deleted."
        };

        setBusy(true);
        setActionError("");
        setNotice("");
        try {
            if (action === "delete") {
                await requestBlog(getToken, path, { method: "DELETE" });
                setSelectedId(null);
            } else if (action === "unpublish") {
                await requestBlog(getToken, `${path}/unpublish`, { method: "POST" });
            } else {
                await requestBlog(getToken, `${path}/review`, {
                    method: "POST",
                    body: { revision: selectedPost.revision, decision: action, feedback }
                });
            }
            setConfirmation(null);
            setNotice(messages[action]);
            refreshPosts();
        } catch (error) {
            setActionError(error.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <AdminLayout>
            <div className="admin-blog">
                <h1>Blog posts</h1>
                <p className="admin-subtitle">Review contributor submissions and manage published posts.</p>
                <div className="admin-blog__actions">
                    <a className="button button--outline" href="/admin/blog?view=write">Write a post</a>
                    <button type="button" className="button button--outline" disabled={loading || busy} onClick={refreshPosts}>
                        Refresh posts
                    </button>
                </div>
                <div role="status">{notice}</div>
                {loading && <p role="status">Loading blog posts…</p>}
                {loadError && <p role="alert" className="admin-blog__error">{loadError}</p>}

                {!loading && !loadError && (
                    <div className="admin-blog__workspace">
                        <section className="admin-blog__card" aria-labelledby="blog-queue-title">
                            <h2 id="blog-queue-title">Submissions</h2>
                            {posts.length === 0 ? <p>No posts have been submitted yet.</p> : (
                                <ul className="admin-blog__queue">
                                    {posts.map(post => (
                                        <li key={post.id}>
                                            <button
                                                type="button"
                                                className="admin-blog__post"
                                                aria-pressed={selectedId === post.id}
                                                disabled={busy}
                                                onClick={() => {
                                                    setActionError("");
                                                    setSelectedId(post.id);
                                                }}
                                            >
                                                <strong>{post.title}</strong>
                                                <span>{post.authorName} · {STATUS_LABELS[post.status]}</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        {selectedPost && (
                            <div className="admin-blog__review">
                                {actionError && !confirmation && (
                                    <p role="alert" className="admin-blog__error">{actionError}</p>
                                )}
                                <PostDetails
                                    key={`${selectedPost.id}:${selectedPost.revision}`}
                                    post={selectedPost}
                                    pending={busy}
                                    headingRef={heading}
                                    onReview={applyChange}
                                    onManage={startManagement}
                                />
                            </div>
                        )}
                    </div>
                )}

                {confirmation && selectedPost && (
                    <ConfirmDialog
                        title={confirmation === "delete" ? "Delete this post?" : "Unpublish this post?"}
                        message={confirmation === "delete"
                            ? `“${selectedPost.title}” and its saved content will be permanently deleted.`
                            : `“${selectedPost.title}” will be hidden from visitors. Its saved content will stay in the editor.`}
                        confirmLabel={confirmation === "delete" ? "Delete post" : "Unpublish post"}
                        cancelLabel="Keep post"
                        onConfirm={() => applyChange(confirmation)}
                        onClose={closeConfirmation}
                        busy={busy}
                        error={actionError}
                    />
                )}
            </div>
        </AdminLayout>
    );
}

export default function AdminBlogPosts() {
    const permissions = useApplicationPermissions();

    if (permissions?.administrator !== true) {
        return (
            <main className="container">
                <h1>Blog posts</h1>
                <p>Administrator access is required to review posts.</p>
                <a href="/dashboard">Back to your dashboard</a>
            </main>
        );
    }

    if (new URLSearchParams(window.location.search).get("view") === "write") {
        return (
            <AdminLayout>
                <p><a href="/admin/blog">Back to blog review</a></p>
                <ContributorPosts canPublish startEditing />
            </AdminLayout>
        );
    }

    return <AdminBlogReview />;
}

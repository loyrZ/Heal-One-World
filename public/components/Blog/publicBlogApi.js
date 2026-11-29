import { useEffect, useState } from "react";

function isPublicPost(post) {
    return typeof post?.publicId === "string" &&
        /^[A-Za-z0-9_-]{16}$/.test(post.publicId) &&
        typeof post.title === "string";
}

export function usePublicBlog(publicId) {
    const [state, setState] = useState({ status: "loading" });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        async function loadPosts() {
            try {
                const path = publicId === undefined ? "" : `/${encodeURIComponent(publicId)}`;
                const response = await fetch(`/api/blog-posts/public${path}`, {
                    headers: { Accept: "application/json" },
                    signal: controller.signal
                });

                if (controller.signal.aborted) return;

                if (publicId !== undefined && response.status === 404) {
                    setState({ status: "missing" });
                    return;
                }

                if (!response.ok) throw new Error("The blog is unavailable.");

                const data = await response.json();
                const valid = publicId === undefined
                    ? Array.isArray(data) && data.every(isPublicPost)
                    : isPublicPost(data);
                if (!valid) {
                    throw new Error("The blog response could not be read.");
                }

                if (!controller.signal.aborted) setState({ status: "loaded", data });
            } catch (error) {
                if (!controller.signal.aborted) setState({ status: "error" });
            }
        }

        loadPosts();
        return () => controller.abort();
    }, [publicId, attempt]);

    function retry() {
        setState({ status: "loading" });
        setAttempt(previous => previous + 1);
    }

    return { ...state, retry };
}

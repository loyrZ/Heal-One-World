import { useEffect, useState } from "react";

export function usePublicBlog(postId) {
    const [state, setState] = useState({ status: "loading" });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        async function loadPosts() {
            try {
                const path = postId === undefined ? "" : `/${encodeURIComponent(postId)}`;
                const response = await fetch(`/api/blog-posts/public${path}`, {
                    headers: { Accept: "application/json" },
                    signal: controller.signal
                });

                if (controller.signal.aborted) return;

                if (postId !== undefined && response.status === 404) {
                    setState({ status: "missing" });
                    return;
                }

                if (!response.ok) throw new Error("The blog is unavailable.");

                const data = await response.json();
                if (postId === undefined ? !Array.isArray(data) : typeof data?.title !== "string") {
                    throw new Error("The blog response could not be read.");
                }

                if (!controller.signal.aborted) setState({ status: "loaded", data });
            } catch (error) {
                if (!controller.signal.aborted) setState({ status: "error" });
            }
        }

        loadPosts();
        return () => controller.abort();
    }, [postId, attempt]);

    function retry() {
        setState({ status: "loading" });
        setAttempt(previous => previous + 1);
    }

    return { ...state, retry };
}

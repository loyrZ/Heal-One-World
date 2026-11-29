export async function requestBlog(getToken, path, { method = "GET", body, signal } = {}) {
    const token = await getToken();
    if (!token) throw new Error("Your session expired. Sign in again to access your posts.");

    const headers = {
        Accept: "application/json",
        Authorization: `Bearer ${token}`
    };

    if (body !== undefined) headers["Content-Type"] = "application/json";

    let response;
    try {
        response = await fetch(`/api/blog-posts${path}`, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal
        });
    } catch (error) {
        if (signal?.aborted) throw error;
        throw new Error("Could not reach the blog service. Check your connection and try again.");
    }

    if (response.status === 204) return;

    const data = await response.json().catch(() => null);
    if (response.ok && data !== null) return data;

    const message = response.status >= 500
        ? "The blog service is unavailable. Please try again."
        : data?.error || "The blog request could not be completed. Please try again.";
    throw new Error(message);
}

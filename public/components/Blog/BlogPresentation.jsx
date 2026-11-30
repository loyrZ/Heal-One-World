import { useState } from "react";

const BLOG_COVER_COLORS = ["blue", "green", "mint", "navy", "turquoise"];
const PUBLIC_IMAGE_PATH = /^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:avif|gif|jpe?g|png|webp)$/i;
const PUBLICATION_DATE = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeZone: "America/Los_Angeles"
});

export function PublishedDate({ value }) {
    if (!value) return null;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return <time dateTime={date.toISOString()}>{PUBLICATION_DATE.format(date)}</time>;
}

export function isPublicBlogCoverPath(path) {
    return typeof path === "string" && path.length <= 255 && PUBLIC_IMAGE_PATH.test(path);
}

export function BlogCover({ src, lazy = false }) {
    const [failedSrc, setFailedSrc] = useState(null);
    if (!isPublicBlogCoverPath(src) || src === failedSrc) return null;

    return (
        <img
            className="public-blog__cover"
            src={src}
            alt=""
            loading={lazy ? "lazy" : undefined}
            decoding="async"
            onError={() => setFailedSrc(src)}
        />
    );
}

export function BlogArtwork({ post, className, lazy = false }) {
    const color = BLOG_COVER_COLORS[post.publicId.charCodeAt(0) % BLOG_COVER_COLORS.length];

    return (
        <div
            className={`public-blog__artwork ${className}`}
            data-color={color}
            aria-hidden="true"
        >
            <BlogCover src={post.coverImageUrl} lazy={lazy} />
        </div>
    );
}

export function BlogLoadError({ message, onRetry }) {
    return (
        <div className="public-blog__message">
            <p role="alert">{message}</p>
            <button type="button" className="button button--outline" onClick={onRetry}>Try again</button>
        </div>
    );
}

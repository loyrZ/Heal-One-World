import { BlogArtwork, BlogLoadError, PublishedDate } from "./BlogPresentation.jsx";
import { usePublicBlog } from "./publicBlogApi.js";
import "./PublicBlog.css";

export default function PublicBlog() {
    const { status, data: posts, retry } = usePublicBlog();

    return (
        <main className="public-blog" id="main-content" tabIndex={-1}>
            <header className="public-blog__hero">
                <div className="container">
                    <h1>Heal One World Blog</h1>
                    <p>Stories from our classes, instructors, and community.</p>
                </div>
            </header>

            <div className="container public-blog__body">
                {status === "loading" && <p role="status">Loading blog posts…</p>}
                {status === "error" && (
                    <BlogLoadError message="We couldn’t load the blog posts right now." onRetry={retry} />
                )}
                {status === "loaded" && (
                    posts.length === 0 ? (
                        <p className="public-blog__message">There are no published posts yet.</p>
                    ) : (
                        <ul className="public-blog__list" aria-label="Published blog posts">
                            {posts.map(post => (
                                <li key={post.publicId}>
                                    <a
                                        className="public-blog__card"
                                        href={`/blog/${post.publicId}`}
                                        aria-labelledby={`blog-post-title-${post.publicId}`}
                                    >
                                        <BlogArtwork post={post} className="public-blog__card-cover" lazy />
                                        <div className="public-blog__card-body">
                                            <PublishedDate value={post.publishedAt} />
                                            <h2 id={`blog-post-title-${post.publicId}`}>{post.title}</h2>
                                            <p>{post.summary}</p>
                                            <span className="public-blog__card-action">
                                                Read article <span aria-hidden="true">→</span>
                                            </span>
                                        </div>
                                    </a>
                                </li>
                            ))}
                        </ul>
                    )
                )}
            </div>
        </main>
    );
}

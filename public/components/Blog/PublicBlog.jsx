import { BlogCover, BlogLoadError, PublishedDate } from "./BlogPresentation.jsx";
import { usePublicBlog } from "./publicBlogApi.js";
import "./PublicBlog.css";

const BLOG_COVER_COLORS = ["blue", "green", "sand", "navy", "turquoise"];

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
                                <li key={post.id}>
                                    <article className="public-blog__card">
                                        <div
                                            className="public-blog__card-cover"
                                            data-color={BLOG_COVER_COLORS[post.id % BLOG_COVER_COLORS.length]}
                                            aria-hidden="true"
                                        >
                                            <BlogCover src={post.coverImageUrl} lazy />
                                        </div>
                                        <div className="public-blog__card-body">
                                            <PublishedDate value={post.publishedAt} />
                                            <h2>{post.title}</h2>
                                            <p>{post.summary}</p>
                                        </div>
                                    </article>
                                </li>
                            ))}
                        </ul>
                    )
                )}
            </div>
        </main>
    );
}

import { BlogArtwork, BlogLoadError, PublishedDate } from "./BlogPresentation.jsx";
import { usePublicBlog } from "./publicBlogApi.js";
import "./PublicBlog.css";

export default function BlogArticle({ publicId }) {
    const { status, data: post, retry } = usePublicBlog(publicId);

    return (
        <main className="public-blog" id="main-content" tabIndex={-1}>
            {status === "loaded" ? (
                <article>
                    <header className="public-blog__hero public-blog__hero--article">
                        <BlogArtwork post={post} className="public-blog__hero-artwork" />
                        <div className="container">
                            <a className="public-blog__back" href="/blog">Back to blog</a>
                            <h1>{post.title}</h1>
                            <div className="public-blog__byline">
                                {post.authorName && (
                                    <span>By {post.authorName}{post.authorRole && ` · ${post.authorRole}`}</span>
                                )}
                                <PublishedDate value={post.publishedAt} />
                            </div>
                            {post.summary && <p>{post.summary}</p>}
                        </div>
                    </header>
                    <div className="container public-blog__body public-blog__article-wrap">
                        <div className="public-blog__article-text">{post.content}</div>
                    </div>
                </article>
            ) : (
                <div className="container public-blog__body public-blog__article-wrap">
                    <a className="public-blog__back" href="/blog">Back to blog</a>

                    {status === "loading" && <p role="status">Loading article…</p>}
                    {status === "error" && (
                        <BlogLoadError message="We couldn’t load the article right now." onRetry={retry} />
                    )}
                    {status === "missing" && (
                        <div className="public-blog__message">
                            <h1>Article not found</h1>
                            <p>This article is no longer available, or the link may be incorrect.</p>
                        </div>
                    )}
                </div>
            )}
        </main>
    );
}

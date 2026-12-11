import { useContext, useEffect, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faArrowUp,
    faComment,
    faImage,
    faPenToSquare,
    faUserCheck,
    faUserPlus
} from "@fortawesome/free-solid-svg-icons";
import { authContext } from "../contexts/authContext";
import API_BASE_URL from "../api";
import Header from "./header";
import Footer from "./footer";
import "./css/read.css";

async function requestBlogApi(path, token, options = {}) {
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
    const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.body && !isFormData ? { "Content-Type": "application/json" } : {}),
            ...options.headers
        }
    });
    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.message || "The community request could not be completed.");
    }
    return data;
}

const MAX_MEDIA_FILES = 4;
const MAX_MEDIA_FILE_BYTES = 25 * 1024 * 1024;
const MAX_MEDIA_TOTAL_BYTES = 30 * 1024 * 1024;
const ACCEPTED_MEDIA_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
    "video/mp4",
    "video/webm",
    "video/quicktime"
]);

function formatPostDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Recently";
    return new Intl.DateTimeFormat(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(date);
}

export default function Read() {
    const { loggedUser } = useContext(authContext);
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [title, setTitle] = useState("");
    const [content, setContent] = useState("");
    const [mediaFiles, setMediaFiles] = useState([]);
    const [mediaPreviews, setMediaPreviews] = useState([]);
    const [publishing, setPublishing] = useState(false);
    const [busyPostId, setBusyPostId] = useState("");
    const [busyFollowId, setBusyFollowId] = useState("");
    const [expandedPostId, setExpandedPostId] = useState("");
    const [commentDrafts, setCommentDrafts] = useState({});

    useEffect(() => {
        const previews = mediaFiles.map((file) => ({
            file,
            url: URL.createObjectURL(file)
        }));
        setMediaPreviews(previews);
        return () => previews.forEach(({ url }) => URL.revokeObjectURL(url));
    }, [mediaFiles]);

    useEffect(() => {
        let active = true;

        async function loadPosts() {
            setLoading(true);
            setLoadError("");
            try {
                const data = await requestBlogApi("/blogs", loggedUser.token);
                if (!Array.isArray(data)) {
                    throw new Error("The server returned an invalid community feed.");
                }
                if (active) setPosts(data);
            } catch (error) {
                if (active) {
                    setLoadError(error instanceof Error ? error.message : "Could not load community posts.");
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        loadPosts();
        return () => {
            active = false;
        };
    }, [loggedUser.token]);

    async function publishPost(event) {
        event.preventDefault();
        if (title.trim().length < 3 || (!content.trim() && mediaFiles.length === 0)
            || (mediaFiles.length === 0 && content.trim().length < 20)) {
            setActionError("Add a title, then write at least 20 characters or attach a photo/video.");
            return;
        }

        setPublishing(true);
        setActionError("");
        try {
            const formData = new FormData();
            formData.append("title", title);
            formData.append("content", content);
            mediaFiles.forEach((file) => formData.append("media", file));
            const post = await requestBlogApi("/blogs", loggedUser.token, {
                method: "POST",
                body: formData
            });
            setPosts((current) => [post, ...current]);
            setTitle("");
            setContent("");
            setMediaFiles([]);
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Could not publish your post.");
        } finally {
            setPublishing(false);
        }
    }

    function selectMedia(event) {
        const files = Array.from(event.target.files || []);
        event.target.value = "";
        if (files.length > MAX_MEDIA_FILES) {
            setActionError(`Choose no more than ${MAX_MEDIA_FILES} photos or videos.`);
            return;
        }
        if (files.some((file) => !ACCEPTED_MEDIA_TYPES.has(file.type))) {
            setActionError("Choose JPEG, PNG, or WebP photos, or MP4, WebM, or MOV videos.");
            return;
        }
        if (files.some((file) => file.size > MAX_MEDIA_FILE_BYTES)) {
            setActionError("Each photo or video must be 25 MB or smaller.");
            return;
        }
        if (files.reduce((total, file) => total + file.size, 0) > MAX_MEDIA_TOTAL_BYTES) {
            setActionError("The combined photo and video size must be 30 MB or less.");
            return;
        }
        setActionError("");
        setMediaFiles(files);
    }

    async function toggleFollow(authorId, isFollowing) {
        if (!authorId || authorId === loggedUser.userid) return;
        setBusyFollowId(authorId);
        setActionError("");
        try {
            await requestBlogApi(`/users/${authorId}/follow`, loggedUser.token, {
                method: isFollowing ? "DELETE" : "POST"
            });
            setPosts((current) => current.map((post) => (
                post.authorId === authorId ? { ...post, isFollowing: !isFollowing } : post
            )));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Could not update your following list.");
        } finally {
            setBusyFollowId("");
        }
    }

    async function toggleUpvote(postId) {
        setBusyPostId(postId);
        setActionError("");
        try {
            const updatedPost = await requestBlogApi(`/blogs/${postId}/upvote`, loggedUser.token, {
                method: "POST"
            });
            setPosts((current) => current.map((post) => post.id === postId ? updatedPost : post));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Could not update your upvote.");
        } finally {
            setBusyPostId("");
        }
    }

    async function addComment(event, postId) {
        event.preventDefault();
        const comment = (commentDrafts[postId] || "").trim();
        if (!comment) return;

        setBusyPostId(postId);
        setActionError("");
        try {
            const updatedPost = await requestBlogApi(`/blogs/${postId}/comments`, loggedUser.token, {
                method: "POST",
                body: JSON.stringify({ content: comment })
            });
            setPosts((current) => current.map((post) => post.id === postId ? updatedPost : post));
            setCommentDrafts((current) => ({ ...current, [postId]: "" }));
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Could not add your comment.");
        } finally {
            setBusyPostId("");
        }
    }

    return (
        <main className="container read-container">
            <Header />
            <div className="read-intro">
                <p className="read-eyebrow">NUTRITION, MADE SOCIAL</p>
                <h1 className="read-name">Learn and share with the community.</h1>
                <p>Share what works for you, discover practical ideas, and encourage one another.</p>
            </div>

            <section className="read-blog" aria-label="Community blog">
                <form className="blog-composer" onSubmit={publishPost}>
                    <div className="blog-composer-heading">
                        <span className="blog-composer-icon" aria-hidden="true">
                            <FontAwesomeIcon icon={faPenToSquare} />
                        </span>
                        <div>
                            <h2>Share a nutrition story</h2>
                            <p>Share a tip or attach photos and videos for the community.</p>
                        </div>
                    </div>
                    <label htmlFor="blog-title">Title</label>
                    <input
                        id="blog-title"
                        type="text"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        maxLength={120}
                        minLength={3}
                        placeholder="Give your post a clear title"
                        required
                    />
                    <label htmlFor="blog-content">Your post</label>
                    <textarea
                        id="blog-content"
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        maxLength={10000}
                        rows={5}
                        placeholder="Write at least 20 characters, or attach a photo/video..."
                    />
                    <label className="media-picker" htmlFor="blog-media">
                        <FontAwesomeIcon icon={faImage} aria-hidden="true" />
                        <span>Add photos or videos</span>
                        <small>Up to 4 files · 30 MB combined</small>
                    </label>
                    <input
                        id="blog-media"
                        className="media-file-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                        multiple
                        onChange={selectMedia}
                    />
                    {mediaPreviews.length > 0 && (
                        <div className="media-preview-grid" aria-label="Selected media previews">
                            {mediaPreviews.map(({ file, url }, index) => (
                                <div className="media-preview" key={`${file.name}-${file.lastModified}-${index}`}>
                                    {file.type.startsWith("video/")
                                        ? <video src={url} controls preload="metadata" />
                                        : <img src={url} alt={`Preview of ${file.name}`} />}
                                    <button
                                        type="button"
                                        className="media-remove"
                                        onClick={() => setMediaFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                                        aria-label={`Remove ${file.name}`}
                                    >
                                        Remove
                                    </button>
                                    <span>{file.name}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="blog-composer-footer">
                        <span>{content.length}/10000 characters · {mediaFiles.length}/{MAX_MEDIA_FILES} files</span>
                        <button
                            className="btn"
                            type="submit"
                            disabled={publishing || title.trim().length < 3
                                || (!content.trim() && mediaFiles.length === 0)
                                || (mediaFiles.length === 0 && content.trim().length < 20)}
                        >
                            {publishing ? "Publishing…" : "Publish post"}
                        </button>
                    </div>
                    {actionError && <p className="blog-error" role="alert">{actionError}</p>}
                </form>

                <div className="blog-feed-heading">
                    <div>
                        <p className="read-eyebrow">COMMUNITY FEED</p>
                        <h2>Latest stories</h2>
                    </div>
                    <span>{posts.length} {posts.length === 1 ? "post" : "posts"}</span>
                </div>

                {loading && <p className="blog-status" role="status">Loading community posts…</p>}
                {!loading && loadError && (
                    <div className="blog-empty-state" role="alert">
                        <h3>We couldn&apos;t load the community feed.</h3>
                        <p>{loadError}</p>
                    </div>
                )}
                {!loading && !loadError && posts.length === 0 && (
                    <div className="blog-empty-state">
                        <h3>Be the first to share.</h3>
                        <p>Start the conversation with a useful food tip, recipe, or personal insight.</p>
                    </div>
                )}

                {!loading && !loadError && posts.map((post) => (
                    <article className="community-post" key={post.id}>
                        <header className="community-post-header">
                            <div className="community-avatar" aria-hidden="true">
                                {(post.authorName || "?").trim().charAt(0).toUpperCase()}
                            </div>
                            <div className="community-author">
                                <strong>{post.authorName}</strong>
                                <time dateTime={post.createdAt}>{formatPostDate(post.createdAt)}</time>
                            </div>
                            {post.authorId !== loggedUser.userid && (
                                <button
                                    type="button"
                                    className={`follow-button${post.isFollowing ? " is-following" : ""}`}
                                    onClick={() => toggleFollow(post.authorId, post.isFollowing)}
                                    disabled={Boolean(busyFollowId)}
                                >
                                    <FontAwesomeIcon icon={post.isFollowing ? faUserCheck : faUserPlus} aria-hidden="true" />
                                    {busyFollowId === post.authorId
                                        ? "Updating…"
                                        : post.isFollowing ? "Following" : "Follow"}
                                </button>
                            )}
                        </header>
                        <h3>{post.title}</h3>
                        <p className="community-post-content">{post.content}</p>
                        {post.media?.length > 0 && (
                            <div className="community-post-media">
                                {post.media.map((media, index) => (
                                    <figure key={`${media.url}-${index}`}>
                                        {media.resourceType === "video"
                                            ? (
                                                <video
                                                    src={media.url}
                                                    controls
                                                    playsInline
                                                    preload="metadata"
                                                    aria-label={`Video ${index + 1} in ${post.title}`}
                                                />
                                            )
                                            : (
                                                <img
                                                    src={media.url}
                                                    alt={`Photo ${index + 1} in ${post.title}`}
                                                    loading="lazy"
                                                />
                                            )}
                                    </figure>
                                ))}
                            </div>
                        )}
                        <div className="community-post-actions">
                            <button
                                type="button"
                                className={`community-action${post.hasUpvoted ? " is-active" : ""}`}
                                onClick={() => toggleUpvote(post.id)}
                                disabled={Boolean(busyPostId)}
                                aria-pressed={post.hasUpvoted}
                                aria-label={`${post.hasUpvoted ? "Remove upvote from" : "Upvote"} ${post.title}`}
                            >
                                <FontAwesomeIcon icon={faArrowUp} aria-hidden="true" />
                                <span>{post.upvoteCount} {post.upvoteCount === 1 ? "upvote" : "upvotes"}</span>
                            </button>
                            <button
                                type="button"
                                className="community-action"
                                onClick={() => setExpandedPostId(
                                    (current) => current === post.id ? "" : post.id
                                )}
                                aria-expanded={expandedPostId === post.id}
                                aria-controls={`comments-${post.id}`}
                            >
                                <FontAwesomeIcon icon={faComment} aria-hidden="true" />
                                <span>{post.commentCount} {post.commentCount === 1 ? "comment" : "comments"}</span>
                            </button>
                        </div>

                        {expandedPostId === post.id && (
                            <section className="community-comments" id={`comments-${post.id}`}>
                                {post.commentCount > (post.comments || []).length && (
                                    <p className="older-comments-note">
                                        Showing the latest {post.comments.length} of {post.commentCount} comments.
                                    </p>
                                )}
                                {(post.comments || []).map((comment) => (
                                    <article className="community-comment" key={comment.id}>
                                        <strong>{comment.authorName}</strong>
                                        <time dateTime={comment.createdAt}>{formatPostDate(comment.createdAt)}</time>
                                        <p>{comment.content}</p>
                                    </article>
                                ))}
                                <form className="comment-form" onSubmit={(event) => addComment(event, post.id)}>
                                    <label className="visually-hidden" htmlFor={`comment-${post.id}`}>
                                        Add a comment
                                    </label>
                                    <textarea
                                        id={`comment-${post.id}`}
                                        value={commentDrafts[post.id] || ""}
                                        onChange={(event) => setCommentDrafts((current) => ({
                                            ...current,
                                            [post.id]: event.target.value
                                        }))}
                                        maxLength={1000}
                                        rows={2}
                                        placeholder="Write a thoughtful comment..."
                                        required
                                    />
                                    <button
                                        className="btn"
                                        type="submit"
                                        disabled={Boolean(busyPostId) || !(commentDrafts[post.id] || "").trim()}
                                    >
                                        {busyPostId === post.id ? "Sending…" : "Comment"}
                                    </button>
                                </form>
                            </section>
                        )}
                    </article>
                ))}
            </section>
            <Footer />
        </main>
    );
}

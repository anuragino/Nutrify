const MAX_VISIBLE_COMMENTS = 30;

function normalizePostInput(body, hasMedia = false) {
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const content = typeof body?.content === "string" ? body.content.trim() : "";

  if (title.length < 3 || title.length > 120) {
    return { error: "Post titles must be between 3 and 120 characters." };
  }
  if ((!hasMedia && content.length < 20) || content.length > 10000) {
    return { error: "Post content must be at least 20 characters unless a photo or video is attached (maximum 10000 characters)." };
  }

  return { value: { title, content } };
}

function normalizeCommentInput(body) {
  const content = typeof body?.content === "string" ? body.content.trim() : "";
  if (content.length < 1 || content.length > 1000) {
    return { error: "Comments must be between 1 and 1000 characters." };
  }

  return { value: { content } };
}

function serializeBlog(blog, currentUserId, followingIds = []) {
  const upvotes = blog.upvotes || [];
  const comments = blog.comments || [];
  const currentId = String(currentUserId || "");
  const authorId = String(blog.authorId?._id || blog.authorId || "");
  const following = new Set(followingIds.map((userId) => String(userId._id || userId)));

  return {
    id: String(blog._id),
    authorId,
    title: blog.title,
    content: blog.content,
    authorName: blog.authorName,
    isFollowing: following.has(authorId),
    media: (blog.media || []).map((media) => ({
      url: media.url,
      resourceType: media.resourceType,
      format: media.format || "",
      width: media.width || null,
      height: media.height || null,
      duration: media.duration || null,
    })),
    createdAt: blog.createdAt,
    upvoteCount: upvotes.length,
    hasUpvoted: upvotes.some((userId) => String(userId._id || userId) === currentId),
    commentCount: comments.length,
    comments: comments.slice(-MAX_VISIBLE_COMMENTS).map((comment) => ({
      id: String(comment._id),
      authorName: comment.authorName,
      content: comment.content,
      createdAt: comment.createdAt,
    })),
  };
}

module.exports = {
  normalizeCommentInput,
  normalizePostInput,
  serializeBlog,
};

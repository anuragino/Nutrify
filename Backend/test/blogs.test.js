const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const blogModel = require("../Models/blogModel");
const {
  normalizeCommentInput,
  normalizePostInput,
  serializeBlog,
} = require("../utils/blogs");

test("validates and trims post content", () => {
  assert.deepEqual(normalizePostInput({ title: "  Tips  ", content: `  ${"a".repeat(20)}  ` }), {
    value: { title: "Tips", content: "a".repeat(20) },
  });
  assert.match(normalizePostInput({ title: "Hi", content: "too short" }).error, /titles/);
  assert.match(
    normalizePostInput({ title: "Valid title", content: "too short" }).error,
    /content/
  );
  assert.deepEqual(normalizePostInput({ title: "Photo post", content: "" }, true), {
    value: { title: "Photo post", content: "" },
  });
});

test("validates and trims comment content", () => {
  assert.deepEqual(normalizeCommentInput({ content: "  Helpful note  " }), {
    value: { content: "Helpful note" },
  });
  assert.match(normalizeCommentInput({ content: " ".repeat(2) }).error, /Comments/);
  assert.match(normalizeCommentInput({ content: "x".repeat(1001) }).error, /Comments/);
});

test("serializes blog content without exposing author or voter identifiers", () => {
  const post = serializeBlog(
    {
      _id: "blog-1",
      title: "A useful post",
      content: "A useful nutrition note that is long enough to publish.",
      authorName: "Rachna",
      createdAt: new Date("2025-01-01T00:00:00.000Z"),
      upvotes: ["user-1"],
      comments: [
        {
          _id: "comment-1",
          authorName: "Sam",
          content: "Thanks for sharing.",
          createdAt: new Date("2025-01-02T00:00:00.000Z"),
          userId: "private-user-id",
        },
      ],
    },
    "user-1"
  );

  assert.equal(post.id, "blog-1");
  assert.equal(post.authorId, "");
  assert.equal(post.hasUpvoted, true);
  assert.equal(post.upvoteCount, 1);
  assert.equal(post.commentCount, 1);
  assert.equal(post.comments[0].authorName, "Sam");
  assert.equal("userId" in post.comments[0], false);
  assert.deepEqual(post.media, []);
});

test("serializes attached media and followed-author state without cloud storage identifiers", () => {
  const post = serializeBlog({
    _id: "blog-2",
    authorId: "creator-1",
    authorName: "Creator",
    title: "A video recipe",
    content: "",
    media: [{
      url: "https://res.cloudinary.com/demo/video/upload/sample.mp4",
      publicId: "private/storage/id",
      resourceType: "video",
      format: "mp4",
      duration: 12,
    }],
  }, "viewer", ["creator-1"]);

  assert.equal(post.authorId, "creator-1");
  assert.equal(post.isFollowing, true);
  assert.equal(post.media[0].resourceType, "video");
  assert.equal("publicId" in post.media[0], false);
});

test("allows image-only posts while requiring text for posts without media", () => {
  const authorId = new mongoose.Types.ObjectId();
  const imagePost = new blogModel({
    authorId,
    authorName: "Creator",
    title: "Photo story",
    content: "",
    media: [{
      url: "https://res.cloudinary.com/demo/image/upload/photo.webp",
      publicId: "nutrify/community-posts/photo",
      resourceType: "image",
      format: "webp",
    }],
  });
  const textPost = new blogModel({
    authorId,
    authorName: "Creator",
    title: "Text story",
    content: "Short post",
  });

  assert.equal(imagePost.validateSync(), undefined);
  assert.equal(textPost.validateSync().errors.content.kind, "user defined");
});

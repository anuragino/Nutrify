const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
    authorName: { type: String, required: true, trim: true, maxlength: 100 },
    content: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
  },
  { timestamps: true }
);

const mediaSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 2048 },
    publicId: { type: String, required: true, trim: true, maxlength: 255 },
    resourceType: { type: String, enum: ["image", "video"], required: true },
    format: { type: String, trim: true, maxlength: 20 },
    width: { type: Number, min: 1 },
    height: { type: Number, min: 1 },
    duration: { type: Number, min: 0 },
  },
  { _id: false }
);

const blogSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
    authorName: { type: String, required: true, trim: true, maxlength: 100 },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    content: {
      type: String,
      trim: true,
      default: "",
      maxlength: 10000,
      validate: {
        validator(value) {
          return value.length >= 20 || this.media?.length > 0;
        },
        message: "Add at least 20 characters or attach a photo or video.",
      },
    },
    media: { type: [mediaSchema], default: [] },
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: "users" }],
    comments: [commentSchema],
  },
  { timestamps: true }
);

blogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("blogs", blogSchema);

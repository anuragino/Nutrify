const { isProfileImageBuffer, isProfileImageMimeType } = require("./profilePicture");

const BLOG_MEDIA_MIME_TYPES = Object.freeze([
  ...["image/jpeg", "image/png", "image/webp"],
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const MAX_BLOG_MEDIA_FILES = 4;
const MAX_BLOG_MEDIA_FILE_BYTES = 25 * 1024 * 1024;
const MAX_BLOG_MEDIA_TOTAL_BYTES = 30 * 1024 * 1024;

function isBlogMediaMimeType(mimeType) {
  return BLOG_MEDIA_MIME_TYPES.includes(mimeType);
}

function getBlogMediaResourceType(mimeType) {
  return mimeType.startsWith("video/") ? "video" : "image";
}

function isValidBlogMediaBuffer(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer)) return false;
  if (isProfileImageMimeType(mimeType)) {
    return isProfileImageBuffer(buffer, mimeType);
  }
  if (mimeType === "video/mp4" || mimeType === "video/quicktime") {
    return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
  }
  if (mimeType === "video/webm") {
    return buffer.length >= 4
      && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  }
  return false;
}

function validateBlogMediaFiles(files = []) {
  if (files.length > MAX_BLOG_MEDIA_FILES) {
    return { error: `Choose no more than ${MAX_BLOG_MEDIA_FILES} photos or videos.` };
  }
  const totalBytes = files.reduce((total, file) => total + file.size, 0);
  if (files.some((file) => file.size > MAX_BLOG_MEDIA_FILE_BYTES)) {
    return { error: "Each photo or video must be 25 MB or smaller." };
  }
  if (totalBytes > MAX_BLOG_MEDIA_TOTAL_BYTES) {
    return { error: "The combined photo and video size must be 30 MB or less." };
  }
  for (const file of files) {
    if (!isBlogMediaMimeType(file.mimetype)) {
      return { error: "Use JPEG, PNG, or WebP photos, or MP4, WebM, or MOV videos." };
    }
    if (!isValidBlogMediaBuffer(file.buffer, file.mimetype)) {
      return { error: `The selected ${getBlogMediaResourceType(file.mimetype)} file is invalid.` };
    }
  }
  return { value: true };
}

module.exports = {
  BLOG_MEDIA_MIME_TYPES,
  MAX_BLOG_MEDIA_FILES,
  MAX_BLOG_MEDIA_FILE_BYTES,
  MAX_BLOG_MEDIA_TOTAL_BYTES,
  getBlogMediaResourceType,
  isBlogMediaMimeType,
  isValidBlogMediaBuffer,
  validateBlogMediaFiles,
};

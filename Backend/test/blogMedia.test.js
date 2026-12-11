const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getBlogMediaResourceType,
  isBlogMediaMimeType,
  isValidBlogMediaBuffer,
  validateBlogMediaFiles,
} = require("../utils/blogMedia");

test("accepts only supported image and video media types", () => {
  assert.equal(isBlogMediaMimeType("image/jpeg"), true);
  assert.equal(isBlogMediaMimeType("video/mp4"), true);
  assert.equal(isBlogMediaMimeType("image/svg+xml"), false);
  assert.equal(isBlogMediaMimeType("application/javascript"), false);
  assert.equal(getBlogMediaResourceType("video/webm"), "video");
  assert.equal(getBlogMediaResourceType("image/webp"), "image");
});

test("validates actual image and video signatures rather than MIME type alone", () => {
  assert.equal(isValidBlogMediaBuffer(Buffer.from("not jpeg"), "image/jpeg"), false);
  assert.equal(
    isValidBlogMediaBuffer(
      Buffer.from([0xff, 0xd8, 0xff, 0x00]),
      "image/jpeg"
    ),
    true
  );
  assert.equal(
    isValidBlogMediaBuffer(
      Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]),
      "video/mp4"
    ),
    false
  );
  assert.equal(
    isValidBlogMediaBuffer(
      Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
      "video/mp4"
    ),
    true
  );
});

test("limits the number and combined size of attached files", () => {
  assert.match(validateBlogMediaFiles(Array(5).fill({})).error, /no more than 4/);
  assert.match(
    validateBlogMediaFiles([{ size: 26 * 1024 * 1024 }]).error,
    /25 MB/
  );
  assert.match(
    validateBlogMediaFiles([{ size: 20 * 1024 * 1024 }, { size: 11 * 1024 * 1024 }]).error,
    /30 MB/
  );
});

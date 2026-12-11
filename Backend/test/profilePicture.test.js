const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
    getGoogleProfileImageUrl,
    getProfilePictureData,
    isAvatarId,
    isProfileImageBuffer,
    isProfileImageMimeType
} = require("../utils/profilePicture");

test("accepts only configured avatar ids and safe image types", () => {
    assert.equal(isAvatarId("leaf"), true);
    assert.equal(isAvatarId("unknown"), false);
    assert.equal(isProfileImageMimeType("image/jpeg"), true);
    assert.equal(isProfileImageMimeType("image/svg+xml"), false);
    assert.equal(isProfileImageBuffer(Buffer.from([0xff,0xd8,0xff]),"image/jpeg"), true);
    assert.equal(isProfileImageBuffer(Buffer.from("<svg></svg>"),"image/png"), false);
});

test("accepts HTTPS Google profile images only from Google image hosts", () => {
    assert.equal(
        getGoogleProfileImageUrl("https://lh3.googleusercontent.com/avatar"),
        "https://lh3.googleusercontent.com/avatar"
    );
    assert.equal(getGoogleProfileImageUrl("http://lh3.googleusercontent.com/avatar"), null);
    assert.equal(getGoogleProfileImageUrl("https://example.com/avatar.png"), null);
});

test("returns only display-safe profile picture data", () => {
    assert.deepEqual(
        getProfilePictureData({
            profileImageUrl:"https://res.cloudinary.com/demo/avatar.webp",
            profileImagePublicId:"private-id",
            profilePictureSource:"upload",
            avatarId:"leaf"
        }),
        {
            profileImageUrl:"https://res.cloudinary.com/demo/avatar.webp",
            avatarId:"leaf",
            profilePictureSource:"upload"
        }
    );
});

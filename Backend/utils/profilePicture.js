const AVATAR_IDS = Object.freeze(["leaf", "apple", "carrot", "seedling", "fish"]);
const PROFILE_IMAGE_MIME_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);

function isAvatarId(value) {
    return AVATAR_IDS.includes(value);
}

function isProfileImageMimeType(value) {
    return PROFILE_IMAGE_MIME_TYPES.includes(value);
}

function isProfileImageBuffer(buffer, mimeType) {
    if (!Buffer.isBuffer(buffer)) return false;
    if (mimeType === "image/jpeg") {
        return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimeType === "image/png") {
        return buffer.length >= 8
            && buffer.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
    }
    if (mimeType === "image/webp") {
        return buffer.length >= 12
            && buffer.toString("ascii",0,4) === "RIFF"
            && buffer.toString("ascii",8,12) === "WEBP";
    }
    return false;
}

function getGoogleProfileImageUrl(value) {
    if (typeof value !== "string") return null;

    try {
        const url = new URL(value);
        const isGoogleImageHost = url.hostname === "googleusercontent.com"
            || url.hostname.endsWith(".googleusercontent.com");
        return url.protocol === "https:" && isGoogleImageHost ? url.toString() : null;
    } catch {
        return null;
    }
}

function getProfilePictureData(user) {
    return {
        profileImageUrl: user.profileImageUrl || null,
        avatarId: isAvatarId(user.avatarId) ? user.avatarId : AVATAR_IDS[0],
        profilePictureSource: user.profilePictureSource
            || (user.profileImageUrl ? "google" : "avatar")
    };
}

module.exports = {
    AVATAR_IDS,
    PROFILE_IMAGE_MIME_TYPES,
    getGoogleProfileImageUrl,
    getProfilePictureData,
    isAvatarId,
    isProfileImageBuffer,
    isProfileImageMimeType
};

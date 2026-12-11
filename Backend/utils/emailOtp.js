const crypto = require("node:crypto");

// Generate a six-digit code with cryptographic randomness.
function generateEmailOtp() {
    return crypto.randomInt(100000, 1000000).toString();
}

// Bind the digest to both the account address and server secret instead of storing the code.
function hashEmailOtp(email, code, secretKey) {
    return crypto
        .createHmac("sha256", secretKey)
        .update(`${email}:${code}`)
        .digest("hex");
}

// Validate the input format before comparing fixed-size digests in constant time.
function verifyEmailOtp(email, code, storedHash, secretKey) {
    if (typeof code !== "string" || !/^\d{6}$/.test(code)
        || typeof storedHash !== "string" || !/^[a-f\d]{64}$/i.test(storedHash)) {
        return false;
    }

    const expectedHash = Buffer.from(hashEmailOtp(email, code, secretKey), "hex");
    const actualHash = Buffer.from(storedHash, "hex");
    return crypto.timingSafeEqual(expectedHash, actualHash);
}

module.exports = { generateEmailOtp, hashEmailOtp, verifyEmailOtp };

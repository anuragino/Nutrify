const mongoose = require("mongoose");

const emailOtpSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true
    },
    codeHash: {
        type: String,
        required: true
    },
    purpose: {
        type: String,
        enum: ["login", "register"],
        required: true,
        default: "login"
    },
    codeExpiresAt: {
        type: Date,
        required: true
    },
    attempts: {
        type: Number,
        default: 0
    },
    lastSentAt: {
        type: Date,
        required: true
    },
    requestWindowStartedAt: {
        type: Date,
        required: true
    },
    requestCount: {
        type: Number,
        default: 1
    },
    // Keep throttling state for an hour; codeExpiresAt separately limits code validity to 10 minutes.
    expiresAt: {
        type: Date,
        required: true,
        expires: 0
    }
});

module.exports = mongoose.model("emailOtps", emailOtpSchema);

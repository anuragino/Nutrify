const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
    generateEmailOtp,
    hashEmailOtp,
    verifyEmailOtp
} = require("../utils/emailOtp");

const secretKey = "test-email-otp-secret";

test("generates six-digit email codes", () => {
    assert.match(generateEmailOtp(), /^\d{6}$/);
});

test("verifies codes only for the matching email and secret", () => {
    const email = "user@example.test";
    const code = "123456";
    const hash = hashEmailOtp(email,code,secretKey);

    assert.equal(verifyEmailOtp(email,code,hash,secretKey),true);
    assert.equal(verifyEmailOtp("other@example.test",code,hash,secretKey),false);
    assert.equal(verifyEmailOtp(email,code,"a".repeat(64),"another-secret"),false);
});

test("rejects malformed and incorrect codes", () => {
    const email = "user@example.test";
    const hash = hashEmailOtp(email,"123456",secretKey);

    assert.equal(verifyEmailOtp(email,"12345",hash,secretKey),false);
    assert.equal(verifyEmailOtp(email,"654321",hash,secretKey),false);
});

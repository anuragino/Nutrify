const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const { createAuthToken, verifyAuthToken } = require("../utils/jwt");

const secretKey = "test-jwt-secret";

function encodeJson(value) {
    return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function createLegacyToken(payload) {
    const signingInput = `${encodeJson({alg:"HS256",typ:"JWT"})}.${encodeJson(payload)}`;
    const signature = crypto.createHmac("sha256",secretKey).update(signingInput).digest("base64url");
    return `${signingInput}.${signature}`;
}

test("signs and verifies HS256 authentication tokens", () => {
    const token = createAuthToken({email:"user@example.test"},secretKey);

    assert.equal(verifyAuthToken(token,secretKey).email,"user@example.test");
});

test("continues to verify existing HS256 token format", () => {
    const payload = {email:"user@example.test",iat:1700000000};

    assert.deepEqual(verifyAuthToken(createLegacyToken(payload),secretKey),payload);
});

test("rejects tokens with an invalid signature", () => {
    const token = createAuthToken({email:"user@example.test"},secretKey);
    const [header,payload,signature] = token.split(".");
    const alteredSignature = `${signature[0] === "a" ? "b" : "a"}${signature.slice(1)}`;
    const alteredToken = `${header}.${payload}.${alteredSignature}`;

    assert.throws(() => verifyAuthToken(alteredToken,secretKey));
});

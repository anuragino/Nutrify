const assert = require("node:assert/strict");
const { test } = require("node:test");
const userModel = require("../Models/userModel");

test("allows Google accounts without a password and normalizes their email", async () => {
    const user = new userModel({
        name:"Google User",
        email:"Google.User@Example.Test",
        googleId:"google-subject"
    });

    await user.validate();
    assert.equal(user.email,"google.user@example.test");
    assert.equal(user.avatarId,"leaf");
});

test("allows email-code accounts without a password", async () => {
    const user = new userModel({
        name:"Email Code User",
        email:"code@example.test",
        emailOtpEnabled:true
    });

    await user.validate();
});

test("requires a password when an account has no Google identity", async () => {
    const user = new userModel({
        name:"Password User",
        email:"password@example.test"
    });

    await assert.rejects(user.validate(), (error) => {
        assert.equal(error.errors.password.kind,"required");
        return true;
    });
});

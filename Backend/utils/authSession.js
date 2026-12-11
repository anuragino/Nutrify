const { createAuthToken } = require("./jwt");
const { getProfilePictureData } = require("./profilePicture");

// Return the same session shape for password, Google, and email-code authentication.
function sendAuthSession(user, res) {
    const secretKey = process.env.secretKey;
    if (typeof secretKey !== "string" || secretKey.length === 0) {
        return res.status(500).send({ message: "Authentication is not configured" });
    }

    try {
        const token = createAuthToken({ email: user.email }, secretKey);
        return res.send({
            message: "Login Success",
            token,
            userid: user._id,
            name: user.name,
            ...getProfilePictureData(user)
        });
    } catch (error) {
        console.error(error);
        return res.status(500).send({ message: "Error while creating token" });
    }
}

module.exports = { sendAuthSession };

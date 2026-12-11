const { createSigner, createVerifier } = require("fast-jwt");

const JWT_ALGORITHM = "HS256";

function createAuthToken(payload, secretKey) {
    return createSigner({key:secretKey,algorithm:JWT_ALGORITHM})(payload);
}

function verifyAuthToken(token, secretKey) {
    return createVerifier({key:secretKey,algorithms:[JWT_ALGORITHM]})(token);
}

module.exports = { createAuthToken, verifyAuthToken };

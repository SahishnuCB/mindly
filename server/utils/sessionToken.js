const crypto = require("node:crypto");

function isValidSessionToken(token) {
    return (
        typeof token === "string" &&
        token.length === 43 &&
        /^[A-Za-z0-9_-]{43}$/.test(token)
    );
}

function hashSessionToken(token) {
    if (!isValidSessionToken(token)) {
        throw new TypeError("Invalid session token format.");
    }

    return crypto
        .createHash("sha256")
        .update(token)
        .digest();
}

function generateSessionToken() {
    const token = crypto.randomBytes(32).toString("base64url");

    return {
        token,
        tokenHash: hashSessionToken(token),
    };
}

module.exports = {
    isValidSessionToken,
    hashSessionToken,
    generateSessionToken,
};
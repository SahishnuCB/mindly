const crypto = require("node:crypto");

function hashVerificationToken(token) {
    return crypto
        .createHash("sha256")
        .update(token, "utf8")
        .digest();
}

function generateVerificationToken() {
    const token = crypto.randomBytes(32).toString("base64url");

    return {
        token,
        tokenHash: hashVerificationToken(token),
    };
}

module.exports = {
    generateVerificationToken,
    hashVerificationToken,
};
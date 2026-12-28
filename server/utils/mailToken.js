const { createHmac, randomUUID } = require("node:crypto");
const { hashVerificationToken } = require("./verificationToken");

function mailKey() {
    const key = process.env.MAIL_TOKEN_KEY;
    if (!/^[a-f0-9]{64}$/i.test(key || "")) {
        throw new Error("Set MAIL_TOKEN_KEY to a shared 32-byte random hex secret.");
    }
    return Buffer.from(key, "hex");
}

function issueLink(kind, id = randomUUID()) {
    const token = createHmac("sha256", mailKey())
        .update("mindly:mail:v1:" + kind + ":" + id)
        .digest("base64url");
    return { id, token, tokenHash: hashVerificationToken(token) };
}

module.exports = { issueLink, mailKey };

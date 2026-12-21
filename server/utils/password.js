const argon2 = require("argon2");
const { randomBytes } = require("node:crypto");

const HASH_OPTIONS = {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
    hashLength: 32,
};

async function hashPassword(password) {
    return argon2.hash(password, HASH_OPTIONS);
}

async function verifyPassword(passwordHash, password) {
    return argon2.verify(passwordHash, password);
}

let dummyPasswordHash;

async function initializePasswordVerification() {
    dummyPasswordHash = await hashPassword(
        randomBytes(32).toString("base64url")
    );
}

async function verifyLoginPassword(passwordHash, password) {
    if (!dummyPasswordHash) {
        throw new Error(
            "Password verification has not been initialized."
        );
    }

    const hasPassword =
        typeof passwordHash === "string" &&
        passwordHash.length > 0;

    const hashToVerify = hasPassword
        ? passwordHash
        : dummyPasswordHash;

    const matches = await verifyPassword(
        hashToVerify,
        password
    );

    return hasPassword && matches;
}

module.exports = {
    hashPassword,
    verifyPassword,
    initializePasswordVerification,
    verifyLoginPassword,
};
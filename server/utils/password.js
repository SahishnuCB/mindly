const argon2 = require("argon2");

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

module.exports = {
    hashPassword,
    verifyPassword,
};
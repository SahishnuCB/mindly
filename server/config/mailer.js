const nodemailer = require("nodemailer");

const host = process.env.SMTP_HOST;
const port = Number(process.env.SMTP_PORT);
const secureSetting = process.env.SMTP_SECURE;
const user = process.env.SMTP_USER;
const password = process.env.SMTP_PASSWORD;

if (
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !["true", "false"].includes(secureSetting)
) {
    throw new Error("Invalid SMTP configuration.");
}

const secure = secureSetting === "true";

const localMailpit =
    process.env.NODE_ENV !== "production" &&
    host === "127.0.0.1" &&
    port === 1025;

if ((!localMailpit && (!user || !password)) ||
    Boolean(user) !== Boolean(password)) {
    throw new Error("SMTP credentials are required.");
}

const transporter = nodemailer.createTransport({
    host,
    port,
    secure,

    requireTLS: !localMailpit && !secure,

    ...(user && password
        ? {
            auth: {
                user,
                pass: password,
            },
        }
        : {}),

    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,

    disableFileAccess: true,
    disableUrlAccess: true,
});

module.exports = transporter;
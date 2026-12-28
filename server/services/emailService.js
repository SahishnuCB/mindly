const { deliver } = require("./mailDelivery");
const transporter = require("../config/mailer");

const frontendOrigin = new URL(process.env.FRONTEND_ORIGIN);

const localDevelopment =
    process.env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1"].includes(frontendOrigin.hostname);

if (
    (frontendOrigin.protocol !== "https:" &&
        !(localDevelopment && frontendOrigin.protocol === "http:")) ||
    frontendOrigin.username ||
    frontendOrigin.password ||
    frontendOrigin.pathname !== "/" ||
    frontendOrigin.search ||
    frontendOrigin.hash
) {
    throw new Error("Invalid frontend origin.");
}

if (!process.env.MAIL_FROM) {
    throw new Error("MAIL_FROM is required.");
}

async function sendVerificationEmail(email, token) {
    const verificationUrl = new URL(
        "/verify-email",
        frontendOrigin.origin
    );

    verificationUrl.hash = new URLSearchParams({
        token,
    }).toString();

    await deliver(transporter, {
        from: {
            name: "Mindly",
            address: process.env.MAIL_FROM,
        },

        to: email,

        subject: "Verify your Mindly account",

        text: [
            "Welcome to Mindly!",
            "",
            "Verify your email address to complete your registration:",
            "",
            verificationUrl.toString(),
            "",
            "This link expires in 30 minutes.",
            "",
            "If you did not request this account, ignore this email.",
            "",
            "The Mindly Team",
        ].join("\n"),
    });
}

async function sendPasswordResetEmail(email, token) {
    const resetUrl = new URL(
        "/reset-password",
        frontendOrigin.origin
    );

    resetUrl.hash = new URLSearchParams({
        token,
    }).toString();

    await deliver(transporter, {
        from: {
            name: "Mindly",
            address: process.env.MAIL_FROM,
        },

        to: email,

        subject: "Reset your Mindly password",

        text: [
            "We received a request to reset your Mindly password.",
            "",
            "Reset your password using the link below:",
            "",
            resetUrl.toString(),
            "",
            "This link expires in 30 minutes.",
            "",
            "If you did not request a password reset, ignore this email.",
            "Your password will remain unchanged.",
            "",
            "The Mindly Team",
        ].join("\n"),
    });
}

async function sendPasswordChangedEmail(email) {
    await deliver(transporter, {
        from: {
            name: "Mindly",
            address: process.env.MAIL_FROM,
        },

        to: email,

        subject: "Your Mindly password has been changed",

        text: [
            "Your Mindly password was successfully changed.",
            "",
            "All existing sessions have been signed out.",
            "",
            "If you did not make this change, reset your password immediately.",
            "",
            "The Mindly Team",
        ].join("\n"),
    });
}

module.exports = {
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendPasswordChangedEmail,
};

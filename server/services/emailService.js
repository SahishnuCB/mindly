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

    await transporter.sendMail({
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

module.exports = {
    sendVerificationEmail,
};
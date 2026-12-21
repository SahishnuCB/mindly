const configuredOrigin = new URL(
    process.env.FRONTEND_ORIGIN
);

const isLocalDevelopment =
    process.env.NODE_ENV !== "production" &&
    configuredOrigin.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(
        configuredOrigin.hostname
    );

if (
    (
        configuredOrigin.protocol !== "https:" &&
        !isLocalDevelopment
    ) ||
    configuredOrigin.username ||
    configuredOrigin.password ||
    configuredOrigin.pathname !== "/" ||
    configuredOrigin.search ||
    configuredOrigin.hash
) {
    throw new Error("Invalid FRONTEND_ORIGIN configuration.");
}

module.exports = {
    frontendOrigin: configuredOrigin.origin,
    useSecureCookies: !isLocalDevelopment,
};
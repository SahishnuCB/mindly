const { useSecureCookies } = require("./frontend");

const SESSION_COOKIE_NAME = useSecureCookies
    ? "__Host-mindly_session"
    : "mindly_session";

const SESSION_COOKIE_OPTIONS = Object.freeze({
    httpOnly: true,
    secure: useSecureCookies,
    sameSite: "lax",
    path: "/",
});

function setSessionCookie(res, session) {
    res.cookie(
        SESSION_COOKIE_NAME,
        session.token,
        {
            ...SESSION_COOKIE_OPTIONS,
            expires: session.expiresAt,
        }
    );
}

function clearSessionCookie(res) {
    res.clearCookie(
        SESSION_COOKIE_NAME,
        SESSION_COOKIE_OPTIONS
    );
}

module.exports = {
    SESSION_COOKIE_NAME,
    SESSION_COOKIE_OPTIONS,
    setSessionCookie,
    clearSessionCookie,
};
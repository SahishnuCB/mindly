const {
    getSessionUser,
} = require("../services/sessionService");

const {
    SESSION_COOKIE_NAME,
    clearSessionCookie,
} = require("../config/sessionCookie");

async function requireAuth(req, res, next) {
    res.set("Cache-Control", "no-store");

    try {
        const token =
            req.cookies?.[SESSION_COOKIE_NAME];

        const user = await getSessionUser(token);

        if (!user) {
            if (token) {
                clearSessionCookie(res);
            }

            return res.status(401).json({
                status: "error",
                message: "Authentication required.",
            });
        }

        req.user = {
            id: user.id,
            name: user.name,
            email: user.email,
            emailVerified: true,
        };

        return next();
    } catch (error) {
        return next(error);
    }
}

module.exports = requireAuth;
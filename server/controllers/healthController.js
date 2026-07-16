const getHealthStatus = (req, res) => {
    res.json({
        status: "ok",
        message: "Backend connected successfully",
        app: "Mindly",
    });
};

module.exports = {
    getHealthStatus,
};
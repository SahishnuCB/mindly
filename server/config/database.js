const { Pool } = require("pg");

const pool = new Pool({
    connectionTimeoutMillis: 5000,
});

pool.on("error", (error) => {
    console.error("PostgreSQL pool error:", error.message);
});

module.exports = pool;
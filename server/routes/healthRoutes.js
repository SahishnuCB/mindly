const express = require('express');
const { getHealthStatus } = require('../controllers/healthController');
const router = express.Router();

router.get("/", getHealthStatus);

router.get("/ready", require("../services/readiness").readiness());

module.exports = router;

const express = require('express');
const cors = require('cors');

const healthRoutes = require('./routes/healthRoutes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const uploadRoutes = require('./routes/uploadRoutes');

const app = express();

app.use(cors());
app.use(express.json());
app.use('/api/upload', uploadRoutes);
app.use('/api/health', healthRoutes);

app.get("/", (req, res) => {
    res.send("Mindly backend is running");
});

app.use("/api/health", healthRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
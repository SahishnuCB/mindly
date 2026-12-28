const { setTimeout: sleep } = require("node:timers/promises");

// Retry only explicit temporary SMTP rejections. A timeout after DATA
// can mean the message was accepted, so never replay ambiguous failures.
async function deliver(transporter, message, delay = sleep) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await transporter.sendMail(message);
        } catch (error) {
            const code = error.responseCode;
            if (attempt >= 2 || !Number.isInteger(code) || code < 400 || code >= 500) {
                throw error;
            }
            await delay(attempt === 0 ? 500 : 2000);
        }
    }
}

module.exports = { deliver };

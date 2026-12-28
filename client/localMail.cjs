const { SMTPServer } = require("smtp-server");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");

module.exports = async function localMail(tls, recipient, origin) {
  const password = randomUUID();
  const messages = [];
  let rejectFirst = true;
  const server = new SMTPServer({
    ...tls,
    secure: true,
    disableReverseLookup: true,
    onAuth(auth, session, done) {
      if (auth.username !== "test" || auth.password !== password)
        return done(new Error("Unexpected credentials"));
      done(null, { user: "test" });
    },
    onRcptTo(address, session, done) {
      done(
        address.address === recipient
          ? null
          : new Error("Unexpected recipient"),
      );
    },
    onData(stream, session, done) {
      let raw = "";
      stream.setEncoding("utf8");
      stream.on("data", (chunk) => {
        raw += chunk;
      });
      stream.on("end", () => {
        if (rejectFirst) {
          rejectFirst = false;
          return done(
            Object.assign(new Error("Temporary rejection"), {
              responseCode: 451,
            }),
          );
        }
        const text = raw.replace(/=\r?\n/g, "").replace(/=3D/gi, "=");
        messages.push(
          text.split(/\r?\n/).find((line) => line.startsWith(origin + "/")),
        );
        done();
      });
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server.server, "listening");
  Object.assign(process.env, {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(server.server.address().port),
    SMTP_SECURE: "true",
    SMTP_USER: "test",
    SMTP_PASSWORD: password,
    MAIL_FROM: "test@example.test",
  });
  // Trust only this run's SMTP certificate, without changing system trust.
  const mailer = require("../server/config/mailer");
  mailer.transporter.options.tls = { ca: tls.cert, servername: "localhost" };
  return { messages, close: () => server.close() };
};

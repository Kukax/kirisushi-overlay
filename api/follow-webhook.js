/* Webhook de EventSub: Twitch nos avisa follows firmados (HMAC).
   - verification: responde el challenge para activar la suscripción.
   - notification channel.follow: guarda el evento para el polling.
   - revocation: Twitch canceló la suscripción (log y 204). */

const crypto = require("crypto");
const store = require("./_lib/store");

function readRaw(req) {
  return new Promise((resolve, reject) => {
    if (req.rawBody) {
      resolve(Buffer.isBuffer(req.rawBody) ? req.rawBody.toString("utf8") : String(req.rawBody));
      return;
    }
    let data = "";
    if (typeof req.setEncoding === "function") req.setEncoding("utf8");
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function timingSafeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method === "GET") {
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, service: "follow-webhook" }));
    return;
  }
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end("Method Not Allowed");
    return;
  }

  const raw = await readRaw(req).catch(() => "");
  const messageId = req.headers["twitch-eventsub-message-id"] || "";
  const timestamp = req.headers["twitch-eventsub-message-timestamp"] || "";
  const signature = req.headers["twitch-eventsub-message-signature"] || "";
  const secret = process.env.EVENTSUB_SECRET || "";

  if (secret) {
    const expected =
      "sha256=" +
      crypto.createHmac("sha256", secret).update(messageId + timestamp + raw).digest("hex");
    if (!timingSafeEqual(expected, signature)) {
      res.statusCode = 401;
      res.end("Invalid signature");
      return;
    }
  }

  const ts = Date.parse(timestamp);
  if (Number.isFinite(ts) && Math.abs(Date.now() - ts) > 10 * 60 * 1000) {
    res.statusCode = 200;
    res.end("Stale");
    return;
  }

  let payload;
  try {
    payload = JSON.parse(raw || "{}");
  } catch {
    res.statusCode = 400;
    res.end("Bad JSON");
    return;
  }

  const type = req.headers["twitch-eventsub-message-type"];

  if (type === "webhook_callback_verification") {
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/plain");
    res.end(String(payload.challenge || ""));
    return;
  }

  if (type === "revocation") {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (type === "notification" && payload.subscription && payload.subscription.type === "channel.follow" && payload.event) {
    if (messageId) {
      const fresh = await store.dedupeMessage(messageId);
      if (!fresh) {
        res.statusCode = 204;
        res.end();
        return;
      }
    }
    await store.pushFollowEvent({
      id: messageId || `${payload.event.user_login}@${payload.event.followed_at}`,
      userName: payload.event.user_name || payload.event.user_login || "alguien",
      userLogin: payload.event.user_login || "",
      at: payload.event.followed_at || new Date().toISOString(),
      receivedAt: new Date().toISOString(),
    });
  }

  res.statusCode = 204;
  res.end();
};

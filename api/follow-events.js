/* Lectura para los overlays (polling) + ensure de la suscripción.
   GET /api/follow-events            -> { events: [...] } (lectura pública, sin token)
   GET /api/follow-events?ensure=1   -> verifica/crea la suscripción (cron, con CRON_SECRET) */

const store = require("./_lib/store");
const { ensureSubscription } = require("./_lib/twitch");

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");

  const url = new URL(req.url || "", `http://${req.headers.host || "localhost"}`);

  if (url.searchParams.get("ensure") === "1") {
    const cronSecret = process.env.CRON_SECRET;
    if (cronSecret && req.headers.authorization !== `Bearer ${cronSecret}`) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: "unauthorized" }));
      return;
    }
    try {
      const callback = `https://${req.headers.host}/api/follow-webhook`;
      const result = await ensureSubscription(callback);
      const failed = Boolean(result && result.error);
      res.statusCode = failed ? 502 : 200;
      res.end(JSON.stringify({ ok: !failed, result }));
    } catch (err) {
      res.statusCode = 502;
      res.end(JSON.stringify({ ok: false, error: String((err && err.message) || err).slice(0, 200) }));
    }
    return;
  }

  try {
    const events = await store.listFollowEvents();
    res.statusCode = 200;
    res.end(JSON.stringify({ events }));
  } catch {
    res.statusCode = 502;
    res.end(JSON.stringify({ events: [], error: "store unavailable" }));
  }
};

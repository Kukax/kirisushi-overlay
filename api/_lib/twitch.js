/* Tokens de Twitch y suscripción EventSub (channel.follow v2).
   Todo vive del lado servidor: el navegador jamás ve estos secretos.
   El access token se cachea en KV hasta vencer; al refrescar, Twitch
   rota el refresh token y guardamos el nuevo antes de responder. */

const store = require("./store");

async function getUserAccessToken() {
  const cached = await store.kvGet("twitch:access_token");
  const expiresAt = Number((await store.kvGet("twitch:access_expires_at")) || 0);
  if (cached && expiresAt > Date.now() + 60000) return cached;

  const clientId = process.env.TWITCH_CLIENT_ID;
  const clientSecret = process.env.TWITCH_CLIENT_SECRET;
  const refreshToken =
    (await store.kvGet("twitch:refresh_token")) || process.env.TWITCH_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Faltan TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET o TWITCH_REFRESH_TOKEN");
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  const res = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Refresh de token HTTP ${res.status}`);

  await store.kvSet("twitch:access_token", data.access_token);
  await store.kvSet(
    "twitch:access_expires_at",
    String(Date.now() + Number(data.expires_in || 14400) * 1000),
  );
  if (data.refresh_token) await store.kvSet("twitch:refresh_token", data.refresh_token);
  return data.access_token;
}

async function ensureSubscription(callbackUrl) {
  const clientId = process.env.TWITCH_CLIENT_ID;
  const broadcasterId = process.env.BROADCASTER_ID;
  const moderatorId = process.env.MODERATOR_ID || broadcasterId;
  const secret = process.env.EVENTSUB_SECRET;
  if (!clientId || !broadcasterId || !secret) {
    return { skipped: "faltan env vars (ver EVENTSUB-SETUP.md)" };
  }

  const token = await getUserAccessToken();
  const headers = { Authorization: `Bearer ${token}`, "Client-Id": clientId };

  try {
    const listUrl = new URL("https://api.twitch.tv/helix/eventsub/subscriptions");
    listUrl.searchParams.set("type", "channel.follow");
    listUrl.searchParams.set("broadcaster_id", broadcasterId);
    if (moderatorId) listUrl.searchParams.set("moderator_id", moderatorId);
    const listRes = await fetch(listUrl, { headers });
    if (listRes.ok) {
      const listData = await listRes.json();
      const found = (listData.data || []).find(
        (s) =>
          s.type === "channel.follow" &&
          s.transport &&
          s.transport.callback === callbackUrl &&
          (s.status === "enabled" || s.status === "webhook_callback_verification_pending"),
      );
      if (found) return { exists: true, id: found.id, status: found.status };
    }
  } catch {
    /* si listar falla, igual intentamos crear */
  }

  const res = await fetch("https://api.twitch.tv/helix/eventsub/subscriptions", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "channel.follow",
      version: "2",
      condition: { broadcaster_user_id: broadcasterId, moderator_user_id: moderatorId },
      transport: { method: "webhook", callback: callbackUrl, secret },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { error: `HTTP ${res.status}`, detail: String(data.message || "").slice(0, 200) };
  }
  return { created: true, id: data.data && data.data[0] ? data.data[0].id : null };
}

module.exports = { getUserAccessToken, ensureSubscription };

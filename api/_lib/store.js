/* Almacén mínimo para eventos de follow y tokens de Twitch.
   Backend: Upstash Redis vía REST (sin dependencias). Si faltan las
   variables de entorno, usa memoria del proceso como respaldo (solo
   sirve para pruebas locales: en Vercel las instancias son efímeras). */

function redisConfigured() {
  return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

async function redis(command) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  const data = await res.json();
  return data.result;
}

const memoryKv = new Map();
const memoryEvents = [];

async function kvGet(key) {
  if (redisConfigured()) {
    const value = await redis(["GET", key]);
    return value ?? null;
  }
  return memoryKv.get(key) ?? null;
}

async function kvSet(key, value, opts = {}) {
  if (redisConfigured()) {
    const command = ["SET", key, value];
    if (opts.ex) command.push("EX", String(opts.ex));
    if (opts.nx) command.push("NX");
    return redis(command);
  }
  if (opts.nx && memoryKv.has(key)) return null;
  memoryKv.set(key, value);
  return "OK";
}

async function dedupeMessage(id) {
  const result = await kvSet(`follow:msg:${id}`, "1", { nx: true, ex: 600 });
  return result === "OK";
}

async function pushFollowEvent(event) {
  if (redisConfigured()) {
    await redis(["LPUSH", "follow-events", JSON.stringify(event)]);
    await redis(["LTRIM", "follow-events", "0", "49"]);
    return;
  }
  memoryEvents.unshift(event);
  if (memoryEvents.length > 50) memoryEvents.length = 50;
}

async function listFollowEvents() {
  if (redisConfigured()) {
    const rows = (await redis(["LRANGE", "follow-events", "0", "49"])) || [];
    return rows
      .map((row) => {
        try {
          return JSON.parse(row);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }
  return [...memoryEvents];
}

module.exports = { kvGet, kvSet, dedupeMessage, pushFollowEvent, listFollowEvents, redisConfigured };

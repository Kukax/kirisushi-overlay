/* ============================================================
   Overlay de stream — lógica
   - Chat de Twitch por IRC (anónimo, sin token ni backend).
   - Caritas que cambian con teclas 1-6 o comandos !cheer !wink...
   - Alertas de subs/bits/raids y chat que se atenúa sin actividad.
   ============================================================ */

(() => {
  "use strict";

  // Configuración efectiva: config.js < localStorage (panel) < #cfg= en la URL.
  const CUSTOM_KEY = "overlay-custom-config-v1";
  function mergeConfigInto(target, src) {
    if (!src || typeof src !== "object") return target;
    for (const [key, value] of Object.entries(src)) {
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        target[key] &&
        typeof target[key] === "object" &&
        !Array.isArray(target[key])
      ) {
        mergeConfigInto(target[key], value);
      } else if (value !== undefined) {
        target[key] = value;
      }
    }
    return target;
  }
  function loadStoredConfig() {
    try {
      const raw = localStorage.getItem(CUSTOM_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
  function loadHashConfig() {
    const match = /[#&]cfg=([^&]+)/.exec(location.hash || "");
    if (!match) return null;
    try {
      const bin = atob(decodeURIComponent(match[1]));
      const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }
  const CFG = mergeConfigInto(mergeConfigInto({}, window.OVERLAY_CONFIG || {}), loadStoredConfig());
  mergeConfigInto(CFG, loadHashConfig());
  const params = new URLSearchParams(location.search);
  const opt = (key, fallback) => {
    const value = params.get(key);
    return value === null || value === "" ? fallback : value;
  };
  const toList = (value) => {
    if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
    if (typeof value === "string") {
      return value
        .split(/[\n,]/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return [];
  };

  const FACES = ["cheer", "smug", "bored", "nervous", "wink", "angry"];

  const channel = String(opt("channel", CFG.channel || ""))
    .trim()
    .toLowerCase()
    .replace(/^#/, "");
  const displayName = opt("name", CFG.name || "tu nombre");
  const requestedFace = opt("face", CFG.defaultFace || "cheer");
  const defaultFace = FACES.includes(requestedFace) ? requestedFace : "cheer";
  const camWidth = Math.max(100, Number(opt("camw", CFG.camWidth || 690)) || 690);
  const camAspect = String(opt("cam", CFG.camAspect || "")).trim();
  const showTag = opt("tag", CFG.showPreviewTag === false ? "0" : "1") !== "0";
  const autoReturn = Math.max(0, Number(opt("autoreturn", CFG.autoReturn ?? 12000)) || 0);
  const maxMessages = Math.max(1, Math.trunc(Number(opt("max", CFG.maxMessages ?? 12))) || 12);
  const messageTTL = Math.max(0, Number(opt("ttl", CFG.messageTTL ?? 120000)) || 0);
  const idleHide = Math.max(0, Number(opt("idle", CFG.chatIdleHide ?? 20000)) || 0);
  const alertMinBits = Math.max(0, Math.trunc(Number(opt("alertbits", CFG.alertMinBits ?? 100)) || 0));
  const alertDuration = Math.max(1500, Number(opt("alertdur", CFG.alertDuration ?? 6000)) || 6000);
  const alertSoundOn = opt("alertsound", CFG.alertSound ? "1" : "0") !== "0";
  const alertSoundFile = String(opt("alertfile", CFG.alertSoundFile || "")).trim();
  const alertVolume = Math.min(1, Math.max(0, Number(opt("alertvol", CFG.alertVolume ?? 1)) || 0));
  const testAlertKind = opt("alertatest", "").toLowerCase();
  const avatarPath = String(opt("avatar", CFG.avatar || "")).trim();
  const facesDir = String(opt("faces", CFG.facesDir || "")).trim().replace(/\/+$/, "");
  const chatMascot = opt("mascot", CFG.chatMascot ? "1" : "0") !== "0";
  const forceDemo = opt("demo", CFG.demo ? "1" : "0") !== "0";
  const showBg = opt("bg", "0") !== "0";
  const demo = forceDemo || !channel;
  const ttsSubtitlesOn = CFG.ttsSubtitles === true;
  const ttsBlockedUsers = new Set(
    toList(CFG.ttsBlockedUsers).map((value) => value.toLowerCase().replace(/^@/, "")),
  );
  const ttsBlockedWords = toList(CFG.ttsBlockedWords).map((value) => value.toLowerCase());
  const highlightMentionsOn = CFG.highlightMentions !== false;
  const highlightWords = toList(CFG.highlightWords).map((value) => value.toLowerCase());
  const mentionTargets = highlightMentionsOn
    ? [...new Set([channel, String(displayName || "").trim().toLowerCase()].filter((v) => v && v !== "tu nombre"))]
    : [];
  const socialEnabled = CFG.socialEnabled !== false;
  const socialCommand =
    String(CFG.socialCommand || "!redes")
      .trim()
      .toLowerCase()
      .split(/\s+/)[0] || "!redes";
  const socialTitle = String(CFG.socialTitle || "redes").trim() || "redes";
  const socialLines = toList(CFG.socialLines);
  const socialDuration = Math.max(2000, Number(CFG.socialDuration ?? 8000) || 8000);
  const socialModOnly = CFG.socialModOnly !== false;
  const COMMANDS = {
    "!cheer": "cheer",
    "!smug": "smug",
    "!bored": "bored",
    "!nervous": "nervous",
    "!wink": "wink",
    "!angry": "angry",
    "!reset": defaultFace,
  };
  const faceMode = String(opt("facecmd", CFG.faceCommands || "mod")).toLowerCase();
  const faceCooldownMs = Math.max(0, Number(opt("facecd", CFG.faceCooldownSec ?? 15)) || 0) * 1000;
  let lastFaceAt = 0;
  const COLORS = ["#e9c46a", "#c9b6e8", "#f0a6a0", "#9bd8c0", "#e8b8d0", "#b8d4f0"];

  const $ = (id) => document.getElementById(id);
  const mascot = $("mascot");
  // En index/sin-cam la carita siempre está; en solo chat es opcional.
  if (mascot && document.body.classList.contains("layout-chatonly")) {
    mascot.hidden = !chatMascot;
  }
  const faceLayers = [$("face-a"), $("face-b")];
  const messagesEl = $("messages");
  const chatSub = $("chat-sub");
  const chatFoot = $("chat-foot-text");
  const previewTag = $("preview-tag");
  const chatEl = $("chat");
  const alertCard = $("alert-card");
  const alertFaceImg = $("alert-face-img");
  const alertKindEl = $("alert-kind");
  const alertTitleEl = $("alert-title");
  const alertSubEl = $("alert-sub");
  const alertMsgEl = $("alert-msg");
  const pollCardEl = $("poll-card");
  const pollQuestionEl = $("poll-question");
  const pollOptionsEl = $("poll-options");
  const pollFootEl = $("poll-foot");
  const pollTimerEl = $("poll-timer");
  const socialCardEl = $("social-card");
  const socialTitleEl = $("social-title");
  const socialLinesEl = $("social-lines");
  const monitorStatusEl = $("monitor-status");
  const monitorFollowsEl = $("monitor-follows-status");
  const eventLogListEl = $("event-log-list");

  // Chat inteligente: atenúa el panel si nadie escribe por un rato.
  let idleTimer = 0;
  function pokeChat() {
    if (!chatEl) return;
    chatEl.classList.remove("is-idle");
    clearTimeout(idleTimer);
    if (idleHide > 0) {
      idleTimer = setTimeout(() => chatEl.classList.add("is-idle"), idleHide);
    }
  }

  /* ---------------------------------------------------------
     Ajustes visuales
     --------------------------------------------------------- */
  function fitStage() {
    const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    document.documentElement.style.setProperty("--s", String(scale));
  }

  const camNameEl = $("cam-name");
  if (camNameEl) camNameEl.textContent = displayName;
  document.title = `Overlay — ${displayName}`;
  if (showBg) document.body.classList.add("show-bg");
  if (previewTag) previewTag.hidden = !demo || !showTag;
  fitStage();
  window.addEventListener("resize", fitStage);
  pokeChat();

  // Personalización desde config.js (colores/fuentes/rutas). Sin valores = estilo actual.
  const theme = CFG.theme || {};
  const themeColors = theme.colors || {};
  const colorVars = {
    ink: "--ink",
    cream: "--cream",
    lav: "--lav",
    lavDim: "--lav-dim",
    gold: "--gold",
    blush: "--blush",
    mint: "--mint",
    red: "--red",
    chatBg: "--chat-bg-a",
    chatBg2: "--chat-bg-b",
  };
  for (const [key, cssVar] of Object.entries(colorVars)) {
    const value = themeColors[key];
    if (typeof value === "string" && value.trim()) {
      document.documentElement.style.setProperty(cssVar, value.trim());
    }
  }
  // Geometría del chat (esquina/tamaño/fuente/opacidad) desde config.
  const chatCornerRaw = String(opt("chatpos", CFG.chatCorner || "bl")).toLowerCase();
  const chatCorner = ["tl", "tr", "bl", "br"].includes(chatCornerRaw) ? chatCornerRaw : "bl";
  if (chatEl && chatCorner !== "bl") chatEl.classList.add(`pos-${chatCorner}`);
  const chatNum = (param, key, def, min, max) => {
    const value = Number(opt(param, CFG[key] ?? def));
    return Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : def;
  };
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty("--chat-w", `${chatNum("chatw", "chatWidth", 430, 260, 760)}px`);
  rootStyle.setProperty("--chat-max-h", `${chatNum("chath", "chatMaxHeight", 660, 260, 900)}px`);
  rootStyle.setProperty("--chat-font", `${chatNum("chatfont", "chatFontSize", 20, 13, 32)}px`);
  const chatOpacity = chatNum("chatop", "chatOpacity", 92, 30, 100);
  rootStyle.setProperty("--chat-alpha-a", `${chatOpacity}%`);
  rootStyle.setProperty("--chat-alpha-b", `${Math.round((chatOpacity * 88) / 92)}%`);
  const chatMinimalOn = opt("chatmin", CFG.chatMinimal ? "1" : "0") !== "0";
  if (chatEl && chatMinimalOn) chatEl.classList.add("is-minimal");
  const emoteBoostOn = opt("emotboost", CFG.emoteBoost === false ? "0" : "1") !== "0";

  const themeFonts = theme.fonts || {};
  const displayFont = typeof themeFonts.display === "string" ? themeFonts.display.trim() : "";
  const bodyFont = typeof themeFonts.body === "string" ? themeFonts.body.trim() : "";
  if (displayFont) {
    document.documentElement.style.setProperty("--font-display", `"${displayFont}", "Nunito", system-ui, sans-serif`);
  }
  if (bodyFont) {
    document.documentElement.style.setProperty("--font-body", `"${bodyFont}", ui-rounded, "Segoe UI", system-ui, sans-serif`);
  }
  if (displayFont || bodyFont) {
    const families = [...new Set([displayFont, bodyFont].filter(Boolean))]
      .map((name) => `family=${name.replace(/\s+/g, "+")}:wght@600;700;800`)
      .join("&");
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
    document.head.appendChild(link);
  }
  const avatarEl = $("chat-avatar");
  if (avatarEl && avatarPath) avatarEl.src = avatarPath;

  // Tamaño del marco de cámara: cuadrado con el video. Por defecto 690x517 (4:3).
  // En la versión sin cámara (sin-cam.html) no hay marco y se saltea esto.
  const cam = $("cam");
  if (cam) {
    const aspect = camAspect.match(/^(\d+(?:\.\d+)?)\s*[x:]\s*(\d+(?:\.\d+)?)$/);
    const camHeight = aspect && Number(aspect[2]) > 0 && Number(aspect[1]) > 0
      ? Math.round((camWidth * Number(aspect[2])) / Number(aspect[1]))
      : Number(opt("camh", CFG.camHeight || 0)) || 517;
    cam.style.width = `${camWidth}px`;
    cam.style.height = `${camHeight}px`;
  }

  /* ---------------------------------------------------------
     Caritas
     --------------------------------------------------------- */
  const faceOverrides = CFG.faces && typeof CFG.faces === "object" ? CFG.faces : {};
  const faceUrl = (key) => faceOverrides[key] || `${facesDir || "assets/faces"}/${key}.png`;

  FACES.forEach((key) => {
    const img = new Image();
    img.src = faceUrl(key);
  });

  let currentFace = defaultFace;
  let frontLayer = 0;
  let paintToken = 0;
  let revertTimer = 0;

  function scheduleRevert() {
    clearTimeout(revertTimer);
    if (currentFace === defaultFace) return;
    if (!(autoReturn > 0)) return;
    revertTimer = setTimeout(() => paintFace(defaultFace), autoReturn);
  }

  function paintFace(key) {
    // En la versión solo chat no hay sticker de caritas.
    if (!mascot || !faceLayers[0] || !faceLayers[1]) return;
    if (!FACES.includes(key)) return;
    if (key === currentFace) return;

    const token = ++paintToken;
    const incoming = faceLayers[1 - frontLayer];
    const outgoing = faceLayers[frontLayer];

    incoming.onload = () => {
      if (token !== paintToken) return;
      incoming.classList.add("is-on");
      outgoing.classList.remove("is-on");
      frontLayer = 1 - frontLayer;
      currentFace = key;

      mascot.classList.remove("is-popping");
      void mascot.offsetWidth;
      mascot.classList.add("is-popping");

      scheduleRevert();
    };
    incoming.src = faceUrl(key);
  }

  if (faceLayers[0]) {
    faceLayers[0].src = faceUrl(currentFace);
  }

  window.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key >= "1" && event.key <= "6") {
      paintFace(FACES[Number(event.key) - 1]);
    } else if (event.key === "0") {
      paintFace(defaultFace);
    }
  });

  /* ---------------------------------------------------------
     Chat
     --------------------------------------------------------- */
  function colorFor(name) {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
    return COLORS[Math.abs(hash) % COLORS.length];
  }

  // Twitch manda colores propios; algunos (#000000, azul marino) no se leen
  // sobre el panel oscuro, así que los aclaramos o caemos en la paleta.
  function readableColor(color) {
    const match = /^#([0-9a-f]{6})$/i.exec(color || "");
    if (!match) return null;

    const value = parseInt(match[1], 16);
    let r = (value >> 16) & 255;
    let g = (value >> 8) & 255;
    let b = value & 255;
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

    if (luminance < 0.22) return null;
    if (luminance < 0.5) {
      const lift = (channel) => Math.round(channel + (255 - channel) * 0.55);
      r = lift(r);
      g = lift(g);
      b = lift(b);
    }

    const hex = (channel) => channel.toString(16).padStart(2, "0");
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  }

  const BADGES = {
    broadcaster: { label: "host", className: "is-host" },
    moderator: { label: "mod", className: "is-mod" },
    vip: { label: "vip", className: "is-vip" },
    subscriber: { label: "sub", className: "is-sub" },
    founder: { label: "sub", className: "is-sub" },
  };

  function pickBadge(rawBadges) {
    if (!rawBadges) return null;
    const names = rawBadges.split(",").map((part) => part.split("/")[0]);
    for (const name of Object.keys(BADGES)) {
      if (names.includes(name)) return BADGES[name];
    }
    return null;
  }

  function parseEmotes(raw) {
    if (!raw) return [];
    const ranges = [];
    for (const group of raw.split("/")) {
      const [id, list] = group.split(":");
      if (!id || !/^\d+$/.test(id) || !list) continue;
      for (const span of list.split(",")) {
        const [start, end] = span.split("-").map(Number);
        if (Number.isInteger(start) && Number.isInteger(end) && end >= start) {
          ranges.push({ id, start, end });
        }
      }
    }
    return ranges;
  }

  function renderText(target, text, emotes) {
    const ranges = parseEmotes(emotes);
    if (!ranges.length) {
      target.textContent = text;
      return;
    }

    // Los índices de Twitch pueden contar unidades UTF-16 o puntos de
    // código: se valida el recorte UTF-16 (el token no lleva espacios ni
    // surrogados sueltos) y, si no cierra, se recorta por puntos de código.
    const sorted = ranges.sort((a, b) => a.start - b.start);
    const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    const byUtf16 = sorted.every((range) => {
      if (range.end >= text.length) return false;
      const token = text.slice(range.start, range.end + 1);
      return token.length > 0 && !/\s/.test(token) && !loneSurrogate.test(token);
    });
    const units = byUtf16 ? text.split("") : Array.from(text);
    let cursor = 0;

    for (const range of sorted) {
      if (range.start < cursor || range.end >= units.length) continue;
      if (range.start > cursor) {
        target.appendChild(document.createTextNode(units.slice(cursor, range.start).join("")));
      }

      const img = document.createElement("img");
      img.className = "emote";
      img.src = `https://static-cdn.jtvnw.net/emoticons/v2/${range.id}/default/dark/2.0`;
      img.alt = units.slice(range.start, range.end + 1).join("");
      img.loading = "lazy";
      target.appendChild(img);

      cursor = range.end + 1;
    }

    if (cursor < units.length) {
      target.appendChild(document.createTextNode(units.slice(cursor).join("")));
    }
  }

  /* Emotes de terceros (BTTV / 7TV): llegan como texto en el IRC, así
     que se resuelven contra sus APIs públicas y se reemplazan por imagen.
     Orden de prioridad: globales BTTV, canal BTTV, sets 7TV (pisan). */
  const thirdPartyEmotes = new Map();
  let thirdPartyReady = false;
  const EMOTES_CACHE_KEY = "overlay-3p-emotes-v1";

  function loadEmoteCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(EMOTES_CACHE_KEY) || "null");
      if (raw && Date.now() - raw.at < 3600000 && raw.map && typeof raw.map === "object") {
        for (const [code, src] of Object.entries(raw.map)) thirdPartyEmotes.set(code, src);
        return true;
      }
    } catch {
      /* ignorar */
    }
    return false;
  }

  function saveEmoteCache() {
    try {
      localStorage.setItem(
        EMOTES_CACHE_KEY,
        JSON.stringify({ at: Date.now(), map: Object.fromEntries(thirdPartyEmotes) }),
      );
    } catch {
      /* lleno o no disponible */
    }
  }

  async function resolveChannelId() {
    const configured = String(CFG.channelId || "").trim();
    if (/^\d+$/.test(configured)) return configured;
    try {
      const res = await fetch(`https://decapi.me/twitch/id/${encodeURIComponent(channel)}`);
      if (!res.ok) return null;
      const text = (await res.text()).trim();
      return /^\d+$/.test(text) ? text : null;
    } catch {
      return null;
    }
  }

  async function loadThirdPartyEmotes() {
    if (loadEmoteCache()) thirdPartyReady = thirdPartyEmotes.size > 0;

    const loadGlobalBttv = (async () => {
      try {
        const res = await fetch("https://api.betterttv.net/3/cached/emotes/global");
        if (!res.ok) return;
        const list = await res.json();
        for (const emote of Array.isArray(list) ? list : []) {
          if (emote && emote.code && emote.id) {
            thirdPartyEmotes.set(emote.code, `https://cdn.betterttv.net/emote/${emote.id}/2x`);
          }
        }
      } catch {
        /* sin BTTV global esta vez */
      }
    })();

    const loadChannelSets = (async () => {
      const channelId = await resolveChannelId();
      if (!channelId) return;
      try {
        const res = await fetch(`https://api.betterttv.net/3/cached/users/twitch/${channelId}`);
        if (res.ok) {
          const data = await res.json();
          for (const key of ["channelEmotes", "sharedEmotes"]) {
            for (const emote of data[key] || []) {
              if (emote && emote.code && emote.id) {
                thirdPartyEmotes.set(emote.code, `https://cdn.betterttv.net/emote/${emote.id}/2x`);
              }
            }
          }
        }
      } catch {
        /* ignorar */
      }
      try {
        const res = await fetch(`https://7tv.io/v3/users/twitch/${channelId}`);
        if (res.ok) {
          const data = await res.json();
          const set = data.emote_set && Array.isArray(data.emote_set.emotes) ? data.emote_set.emotes : [];
          for (const entry of set) {
            if (entry && entry.name && entry.id) {
              thirdPartyEmotes.set(entry.name, `https://cdn.7tv.app/emote/${entry.id}/2x.webp`);
            }
          }
        }
      } catch {
        /* ignorar */
      }
    })();

    await Promise.allSettled([loadGlobalBttv, loadChannelSets]);
    thirdPartyReady = thirdPartyEmotes.size > 0;
    if (thirdPartyReady) {
      saveEmoteCache();
      // Los mensajes que llegaron antes de que terminara la carga se convierten ahora.
      if (messagesEl) {
        messagesEl.querySelectorAll(".text").forEach((el) => replaceThirdPartyEmotes(el));
      }
    }
  }

  function replaceThirdPartyEmotes(root) {
    if (!thirdPartyReady || !thirdPartyEmotes.size) return;
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const parts = node.nodeValue.split(/(\s+)/);
      if (!parts.some((part) => thirdPartyEmotes.has(part))) continue;
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        const src = thirdPartyEmotes.get(part);
        if (src) {
          const img = document.createElement("img");
          img.className = "emote";
          img.src = src;
          img.alt = part;
          img.loading = "lazy";
          frag.appendChild(img);
        } else if (part) {
          frag.appendChild(document.createTextNode(part));
        }
      }
      node.replaceWith(frag);
    }
  }

  loadThirdPartyEmotes();

  function matchesWord(text, word) {
    if (!word) return false;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
      return new RegExp(`(?:^|[^\\p{L}\\p{N}_])@?${escaped}(?:$|[^\\p{L}\\p{N}_])`, "iu").test(text);
    } catch {
      return text.includes(word);
    }
  }

  function addMessage({ name, text, color, badges, emotes, id, bits, firstMsg }) {
    if (!messagesEl) return; // versión solo alertas: no hay panel de chat
    const msg = document.createElement("div");
    msg.className = "msg";
    if (id) msg.dataset.msgId = id;

    const lowerText = String(text || "").toLowerCase();
    if (
      highlightWords.some((word) => matchesWord(lowerText, word)) ||
      mentionTargets.some((word) => matchesWord(lowerText, word))
    ) {
      msg.classList.add("is-highlight");
    }

    const badgeNames = (badges || "").split(",").map((part) => part.split("/")[0]);
    const bitsAmount = Math.max(0, Math.trunc(Number(bits)) || 0);
    if (bitsAmount > 0) {
      msg.classList.add("is-bits");
    } else if (badgeNames.includes("moderator") || badgeNames.includes("broadcaster")) {
      msg.classList.add("is-mod-msg");
    } else if (
      badgeNames.includes("subscriber") ||
      badgeNames.includes("founder") ||
      badgeNames.includes("vip")
    ) {
      msg.classList.add("is-sub-msg");
    }

    const badge = pickBadge(badges);
    if (badge) {
      const chip = document.createElement("span");
      chip.className = `badge ${badge.className}`;
      chip.textContent = badge.label;
      msg.appendChild(chip);
    }

    if (bitsAmount > 0) {
      const chip = document.createElement("span");
      chip.className = "badge is-bits";
      chip.textContent = `${bitsAmount} bits`;
      msg.appendChild(chip);
    }

    if (firstMsg) {
      const chip = document.createElement("span");
      chip.className = "badge is-first";
      chip.textContent = "nuevo";
      msg.appendChild(chip);
    }

    const who = document.createElement("span");
    who.className = "who";
    who.textContent = name;
    who.style.color = readableColor(color) || colorFor(name);
    msg.appendChild(who);

    const body = document.createElement("span");
    body.className = "text";
    renderText(body, text, emotes);
    replaceThirdPartyEmotes(body);
    if (emoteBoostOn && body.querySelector("img.emote") && body.textContent.trim() === "") {
      msg.classList.add("is-emote-only");
    }
    enqueueSpeech({ name, text: body.textContent, badges, bits: bitsAmount, id });
    msg.appendChild(body);

    messagesEl.appendChild(msg);

    while (messagesEl.children.length > maxMessages) {
      messagesEl.firstElementChild.remove();
    }

    if (messageTTL > 0) {
      setTimeout(() => msg.remove(), messageTTL);
    }

    pokeChat();
  }

  /* ---------------------------------------------------------
     Voz del chat (TTS con Piper en la CPU de la PC del OBS)
     Emisor único: las fuentes de OBS (lo oyen público y, monitoreando
     la fuente, la streamer). El monitor nunca habla. El audio lo
     genera el servidor local piper-server.py (POST a ttsUrl).
     Todo mensaje espera el delay de seguridad: si un mod lo borra
     en ese lapso (CLEARMSG) o limpia el chat, no llega a sonar.
     --------------------------------------------------------- */
  const TTS_BOTS = new Set(["nightbot", "streamelements", "streamlabs", "moobot", "wizebot"]);
  const ttsNum = (value, def, min, max) => {
    const n = Number(value ?? def);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
  };
  const ttsEnabled = CFG.ttsEnabled === true;
  const ttsUrl = String(CFG.ttsUrl || "http://127.0.0.1:5000/tts");
  const ttsDelayMs = ttsNum(CFG.ttsDelayMs, 3500, 0, 10000);
  const ttsMaxChars = Math.round(ttsNum(CFG.ttsMaxChars, 160, 40, 400));
  const ttsQueueMax = Math.round(ttsNum(CFG.ttsQueueMax, 5, 1, 10));
  const ttsMinBits = Math.max(0, Math.trunc(Number(CFG.ttsMinBits ?? 0)) || 0);
  const ttsPriorityBits = Math.max(0, Math.trunc(Number(CFG.ttsPriorityBits ?? 100)) || 0);
  const ttsVolume = ttsNum(CFG.ttsVolume, 1, 0, 1);
  const ttsRate = ttsNum(CFG.ttsRate, 1.05, 0.5, 2);
  const ttsReadUsername = CFG.ttsReadUsername === true;
  const ttsVoice = String(CFG.ttsVoice || "").trim();
  let ttsMuted = false;
  const ttsPending = [];
  const ttsReady = [];
  let ttsSpeaking = false;
  let ttsAudio = null;
  let ttsCurrentSkip = null;
  let ttsCurrentId = null;
  let ttsCaptionEl = null;
  let ttsCaptionTimer = 0;
  const TTS_OPTOUT_KEY = "overlay-tts-optout-v1";
  let ttsOptOut = new Set();
  try {
    const rawOptOut = JSON.parse(localStorage.getItem(TTS_OPTOUT_KEY) || "[]");
    if (Array.isArray(rawOptOut)) ttsOptOut = new Set(rawOptOut.map((value) => String(value).toLowerCase()));
  } catch {
    /* ignorar */
  }
  function saveTtsOptOut() {
    try {
      localStorage.setItem(TTS_OPTOUT_KEY, JSON.stringify([...ttsOptOut]));
    } catch {
      /* ignorar */
    }
  }

  function ensureTtsCaption() {
    if (ttsCaptionEl) return ttsCaptionEl;
    const host = $("stage") || document.body;
    const el = document.createElement("div");
    el.id = "tts-caption";
    el.className = "tts-caption";
    el.setAttribute("aria-live", "polite");
    host.appendChild(el);
    ttsCaptionEl = el;
    return el;
  }

  function showTtsCaption(text) {
    if (!ttsSubtitlesOn || document.body.classList.contains("layout-monitor")) return;
    const el = ensureTtsCaption();
    el.textContent = text;
    el.classList.add("is-show");
    clearTimeout(ttsCaptionTimer);
    ttsCaptionTimer = setTimeout(() => el.classList.remove("is-show"), Math.max(3000, text.length * 90));
  }

  function hideTtsCaption() {
    if (ttsCaptionEl) ttsCaptionEl.classList.remove("is-show");
  }

  function sanitizeSpeech(text) {
    let clean = String(text || "");
    clean = clean.replace(/https?:\/\/\S+/gi, "enlace").replace(/\bwww\.\S+/gi, "enlace");
    clean = clean.replace(/\p{Extended_Pictographic}/gu, "");
    clean = clean.replace(/[\uFE0F\u200D]/g, "");
    clean = clean.replace(/[^\p{L}\p{N}\s.,!?¿¡:;'"]/gu, " ");
    clean = clean
      .split(" ")
      .map((token) => {
        if (token.length > 18) {
          for (let n = 2; n <= 5; n++) {
            const unit = token.slice(0, n);
            if (unit && token.split(unit).join("") === "") return unit.repeat(3);
          }
        }
        return token;
      })
      .join(" ");
    clean = clean.replace(/\s+/g, " ").trim();
    if (clean.length > ttsMaxChars) {
      const cut = clean.lastIndexOf(" ", ttsMaxChars);
      clean = clean.slice(0, cut > 60 ? cut : ttsMaxChars).trim();
    }
    return clean;
  }

  function splitSpeechChunks(text) {
    const parts = text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) || [text];
    const chunks = [];
    for (const part of parts) {
      let rest = part.trim();
      while (rest) {
        if (rest.length <= 170) {
          chunks.push(rest);
          break;
        }
        let cut = rest.lastIndexOf(" ", 170);
        if (cut < 80) cut = 170;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
    }
    return chunks.filter(Boolean);
  }

  function trimSpeechQueue() {
    while (ttsPending.length + ttsReady.length > ttsQueueMax) {
      const idx = ttsPending.findIndex((item) => item.bits < ttsPriorityBits || ttsPriorityBits === 0);
      if (idx >= 0) {
        ttsPending.splice(idx, 1);
        continue;
      }
      if (ttsPending.length) {
        ttsPending.pop();
        continue;
      }
      break;
    }
  }

  function enqueueSpeech({ name, text, badges, bits, id }) {
    if (!ttsEnabled || ttsMuted || !messagesEl) return;
    if (document.body.classList.contains("layout-monitor")) return;
    if (/^\s*![\p{L}\p{N}_]/u.test(String(text || ""))) return;

    const lowerName = String(name || "").toLowerCase();
    if (TTS_BOTS.has(lowerName) || ttsBlockedUsers.has(lowerName) || ttsOptOut.has(lowerName)) return;

    const badgeList = (badges || "").split(",").map((part) => part.split("/")[0]);
    if (badgeList.includes("broadcaster")) return;
    const isStaff =
      badgeList.includes("moderator") || badgeList.includes("artist") || badgeList.includes("broadcaster");
    const amount = Math.max(0, Math.trunc(Number(bits)) || 0);
    if (ttsMinBits > 0 && amount < ttsMinBits && !isStaff) return;

    const rawLower = String(text || "").toLowerCase();
    if (ttsBlockedWords.some((word) => rawLower.includes(word))) return;

    const speakName = String(name || "alguien").replace(/[^\p{L}\p{N}_]/gu, " ").trim() || "alguien";
    const hasLink =
      /https?:\/\/\S+|\bwww\.\S+/i.test(String(text || "")) ||
      /\b[\p{L}\p{N}-]+\.(com|net|org|tv|gg|ly|io|me|cl|ar|mx|es|co|app|xyz|link|site|online|shop|store)\b(\/\S*)?/iu.test(
        String(text || ""),
      );

    // Mensaje con enlace: no se lee el contenido, solo se avisa quién lo mandó.
    let clean = hasLink
      ? `${speakName} envió un enlace`
      : sanitizeSpeech(text).replace(/^cheer\d+\s*/i, "");
    if (!clean) return;
    if (ttsReadUsername && !hasLink) {
      clean = `${String(name || "").replace(/[^\p{L}\p{N}_]/gu, " ")} dice: ${clean}`;
    }
    const chunks = splitSpeechChunks(clean);
    if (!chunks.length) return;

    const item = {
      id: id || `tts-${Date.now()}-${Math.random()}`,
      chunks,
      readyAt: Date.now() + ttsDelayMs,
      bits: amount,
    };
    if (amount >= ttsPriorityBits && ttsPriorityBits > 0) ttsPending.unshift(item);
    else ttsPending.push(item);
    trimSpeechQueue();
    processSpeechQueue();
  }

  function cancelPendingSpeech(id) {
    for (let i = ttsPending.length - 1; i >= 0; i--) {
      if (ttsPending[i].id === id) ttsPending.splice(i, 1);
    }
    for (let i = ttsReady.length - 1; i >= 0; i--) {
      if (ttsReady[i].id === id) ttsReady.splice(i, 1);
    }
  }

  function stopSpeech() {
    ttsPending.length = 0;
    ttsReady.length = 0;
    const skip = ttsCurrentSkip;
    ttsCurrentSkip = null;
    ttsCurrentId = null;
    if (skip) {
      skip();
    } else if (ttsAudio) {
      try {
        ttsAudio.pause();
        ttsAudio.currentTime = 0;
      } catch {
        /* ignorar */
      }
      ttsAudio = null;
    }
    ttsSpeaking = false;
    hideTtsCaption();
  }

  function skipCurrentSpeech() {
    if (ttsCurrentId) {
      for (let i = ttsReady.length - 1; i >= 0; i--) {
        if (ttsReady[i].id === ttsCurrentId) ttsReady.splice(i, 1);
      }
    }
    if (ttsCurrentSkip) ttsCurrentSkip();
  }

  async function speakChunk(item, done) {
    let finished = false;
    let url = "";
    let audio = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (ttsCurrentSkip === skip) {
        ttsCurrentSkip = null;
        ttsCurrentId = null;
      }
      if (ttsAudio === audio) ttsAudio = null;
      hideTtsCaption();
      done();
    };
    const skip = () => {
      if (finished) return;
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          /* ignorar */
        }
      }
      if (url) URL.revokeObjectURL(url);
      finish();
    };
    ttsCurrentSkip = skip;
    ttsCurrentId = item.id;
    showTtsCaption(item.text);
    try {
      const res = await fetch(ttsUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: item.text,
          voice: ttsVoice || undefined,
          length_scale: Number((1 / ttsRate).toFixed(3)),
        }),
      });
      if (!res.ok) throw new Error(`Piper HTTP ${res.status}`);
      if (finished) return;
      const blob = await res.blob();
      if (finished) return;
      url = URL.createObjectURL(blob);
      audio = new Audio(url);
      ttsAudio = audio;
      audio.volume = ttsVolume;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        url = "";
        finish();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        url = "";
        finish();
      };
      await audio.play();
    } catch {
      if (url) URL.revokeObjectURL(url);
      finish();
    }
  }

  function processSpeechQueue() {
    if (ttsSpeaking) return;
    const now = Date.now();
    while (ttsPending.length && ttsPending[0].readyAt <= now) {
      const item = ttsPending.shift();
      for (const text of item.chunks) ttsReady.push({ id: item.id, text });
    }
    const next = ttsReady.shift();
    if (!next) {
      if (ttsPending.length) {
        setTimeout(processSpeechQueue, Math.max(200, ttsPending[0].readyAt - Date.now()));
      }
      return;
    }
    ttsSpeaking = true;
    speakChunk(next, () => {
      ttsSpeaking = false;
      processSpeechQueue();
    });
  }

  /* Encuesta del chat: la abre un mod con !encuesta; el chat vota con el
     número de opción. Uso: !encuesta 30 ¿Pregunta? | Opción 1 | Opción 2 */
  let pollState = null;

  function renderPollBars() {
    if (!pollState) return;
    const total = pollState.options.reduce((acc, opt) => acc + opt.votes, 0);
    pollState.rows.forEach((row, i) => {
      const votes = pollState.options[i].votes;
      row.count.textContent = String(votes);
      row.bar.style.width = total ? `${Math.round((votes / total) * 100)}%` : "0%";
    });
  }

  function updatePollTimer() {
    if (!pollState || !pollTimerEl) return;
    const seconds = Math.max(0, Math.ceil((pollState.endsAt - Date.now()) / 1000));
    pollTimerEl.textContent = pollState.closed ? "cerrada" : `${seconds}s`;
  }

  function closePoll(manual, silent) {
    if (!pollState) return;
    clearInterval(pollState.timer);
    clearTimeout(pollState.hideTimer);
    const st = pollState;
    const total = st.options.reduce((acc, opt) => acc + opt.votes, 0);
    let resultText;
    if (total === 0) {
      resultText = "Sin votos";
    } else {
      const max = Math.max(...st.options.map((o) => o.votes));
      const winners = st.options.filter((o) => o.votes === max);
      resultText =
        winners.length === 1
          ? `Ganó: ${winners[0].text} · ${total} voto${total === 1 ? "" : "s"}`
          : `Empate · ${total} votos`;
    }
    if (pollFootEl) pollFootEl.textContent = resultText;
    st.closed = true;
    updatePollTimer();
    if (!silent) paintFace(defaultFace);
    st.hideTimer = setTimeout(() => {
      if (pollCardEl) pollCardEl.hidden = true;
      if (pollState === st) pollState = null;
    }, 8000);
  }

  function startPoll(question, options, durationSec) {
    if (!pollCardEl || !pollQuestionEl || !pollOptionsEl || !pollFootEl) return false;
    closePoll(true, true);
    pollState = {
      question,
      options: options.map((text) => ({ text, votes: 0 })),
      endsAt: Date.now() + durationSec * 1000,
      voted: new Set(),
      rows: [],
      closed: false,
      timer: 0,
      hideTimer: 0,
    };
    pollQuestionEl.textContent = question;
    pollFootEl.textContent = "Escribí el número de tu voto en el chat";
    pollOptionsEl.textContent = "";
    pollState.rows = pollState.options.map((opt, i) => {
      const wrap = document.createElement("div");
      wrap.className = "poll-option";
      const head = document.createElement("div");
      head.className = "poll-opt-head";
      const label = document.createElement("span");
      label.textContent = `${i + 1} · ${opt.text}`;
      const count = document.createElement("span");
      count.textContent = "0";
      head.append(label, count);
      const barWrap = document.createElement("div");
      barWrap.className = "poll-bar";
      const bar = document.createElement("i");
      barWrap.appendChild(bar);
      wrap.append(head, barWrap);
      pollOptionsEl.appendChild(wrap);
      return { bar, count };
    });
    pollCardEl.hidden = false;
    renderPollBars();
    updatePollTimer();
    pollState.timer = setInterval(() => {
      updatePollTimer();
      if (pollState && Date.now() >= pollState.endsAt) closePoll(false, false);
    }, 250);
    return true;
  }

  function startPollFromCommand(trimmed) {
    const firstSpace = trimmed.indexOf(" ");
    if (firstSpace < 0) return;
    const parts = trimmed
      .slice(firstSpace + 1)
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 3) return;
    let durationSec = 30;
    let question = parts[0];
    const dm = /^(\d{1,3})\s+(.+)$/.exec(parts[0]);
    if (dm) {
      durationSec = Math.min(300, Math.max(10, Number(dm[1]) || 30));
      question = dm[2];
    }
    const options = parts.slice(1, 5);
    if (!question || options.length < 2) return;
    startPoll(question, options, durationSec);
  }

  function handlePossibleVote(text, userKey) {
    if (!pollState || pollState.closed) return;
    const match = /^\s*([1-4])\s*$/.exec(text || "");
    if (!match) return;
    const index = Number(match[1]) - 1;
    if (index >= pollState.options.length) return;
    const key = String(userKey || "anon").toLowerCase();
    if (pollState.voted.has(key)) return;
    pollState.voted.add(key);
    pollState.options[index].votes += 1;
    renderPollBars();
  }

  let socialTimer = 0;
  let socialHideTimer = 0;
  function showSocialCard() {
    if (!socialCardEl || !socialTitleEl || !socialLinesEl) return false;
    const lines = socialLines.length
      ? socialLines
      : [channel ? `twitch.tv/${channel}` : "twitch.tv/tu_canal"];
    socialTitleEl.textContent = socialTitle;
    socialLinesEl.textContent = "";
    for (const line of lines) {
      const li = document.createElement("li");
      li.textContent = line;
      socialLinesEl.appendChild(li);
    }
    clearTimeout(socialTimer);
    clearTimeout(socialHideTimer);
    socialCardEl.hidden = false;
    socialCardEl.classList.remove("is-show");
    void socialCardEl.offsetWidth;
    socialCardEl.classList.add("is-show");
    socialTimer = setTimeout(() => {
      socialCardEl.classList.remove("is-show");
      socialHideTimer = setTimeout(() => {
        socialCardEl.hidden = true;
      }, 400);
    }, socialDuration);
    return true;
  }

  let lastSocialAt = 0;

  function handleCommand(text, tags, nick) {
    const trimmed = text.trim();
    const word = trimmed.split(/\s+/)[0].toLowerCase();
    const isMod = tags.mod === "1" || /(^|,)broadcaster\//.test(tags.badges || "");
    const senderKey = String(tags["display-name"] || tags.login || nick || "")
      .trim()
      .toLowerCase();

    if (word === "!ttsstop") {
      if (isMod) {
        ttsMuted = true;
        stopSpeech();
      }
      return;
    }
    if (word === "!ttsstart") {
      if (isMod) ttsMuted = false;
      return;
    }
    if (word === "!ttsskip") {
      if (isMod) skipCurrentSpeech();
      return;
    }
    if (word === "!tts") {
      const action = String(trimmed.split(/\s+/)[1] || "").toLowerCase();
      if ((action === "off" || action === "on") && senderKey) {
        if (action === "off") ttsOptOut.add(senderKey);
        else ttsOptOut.delete(senderKey);
        saveTtsOptOut();
      }
      return;
    }
    if (socialEnabled && word === socialCommand) {
      if (isMod) {
        showSocialCard();
        return;
      }
      if (socialModOnly) return;
      const now = Date.now();
      if (now - lastSocialAt < 30000) return;
      lastSocialAt = now;
      showSocialCard();
      return;
    }

    if (word === "!encuesta") {
      if (isMod) startPollFromCommand(trimmed);
      return;
    }
    if (word === "!cerrarencuesta") {
      if (isMod) closePoll(true, false);
      return;
    }

    let face = COMMANDS[word] || null;
    if (!face && word === "!face") {
      const key = String(trimmed.split(/\s+/)[1] || "").toLowerCase();
      if (FACES.includes(key)) face = key;
    }
    if (!face) return;

    if (isMod) {
      paintFace(face);
      return;
    }
    if (faceMode !== "all") return;
    const now = Date.now();
    if (now - lastFaceAt < faceCooldownMs) return;
    lastFaceAt = now;
    paintFace(face);
  }

  /* ---------------------------------------------------------
     Alertas (subs, bits, raids)
     Llegan por el mismo IRC: USERNOTICE para subs/raids y el tag
     "bits" en los PRIVMSG. Se muestran en cola, una a la vez.
     --------------------------------------------------------- */
  const alertQueue = [];
  let alertBusy = false;
  let audioCtx = null;
  let alertAudio = null;

  function playAlertSound() {
    if (!alertSoundOn) return;
    try {
      if (alertSoundFile) {
        alertAudio = alertAudio || new Audio(alertSoundFile);
        alertAudio.volume = alertVolume;
        alertAudio.currentTime = 0;
        void alertAudio.play().catch(() => {});
        return;
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === "suspended") void audioCtx.resume();
      const now = audioCtx.currentTime;
      [880, 1318].forEach((freq, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + i * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.08 * Math.max(alertVolume, 0.001), now + i * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.22);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + i * 0.09);
        osc.stop(now + i * 0.09 + 0.25);
      });
    } catch {
      /* el sonido es opcional: si el navegador lo bloquea, no pasa nada */
    }
  }

  /* Historial de eventos (solo lo muestra el monitor) */
  const EVENT_LOG_KEY = "overlay-event-log-v1";
  let eventLog = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(EVENT_LOG_KEY) || "[]");
    if (Array.isArray(parsed)) eventLog = parsed.slice(0, 30);
  } catch {
    /* ignorar */
  }

  function renderEventLog() {
    if (!eventLogListEl) return;
    eventLogListEl.textContent = "";
    if (!eventLog.length) {
      const li = document.createElement("li");
      li.className = "event-empty";
      li.textContent = "Sin eventos todavía — cuando haya un sub, bits o raid aparece acá.";
      eventLogListEl.appendChild(li);
      return;
    }
    for (const ev of eventLog.slice(0, 12)) {
      const li = document.createElement("li");
      const time = document.createElement("span");
      time.className = "event-time";
      time.textContent = new Date(ev.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const kind = document.createElement("span");
      kind.className = "event-kind";
      kind.textContent = ev.kind || "";
      const title = document.createElement("span");
      title.className = "event-title";
      title.textContent = ev.title || "";
      const sub = document.createElement("span");
      sub.className = "event-sub";
      sub.textContent = [ev.sub, ev.msg].filter(Boolean).join(" — ");
      li.append(time, kind, title, sub);
      eventLogListEl.appendChild(li);
    }
  }

  function logAlertEvent(alert) {
    if (!eventLogListEl || !alert) return;
    eventLog.unshift({
      at: Date.now(),
      kind: alert.kind || "",
      title: alert.title || "",
      sub: alert.sub || "",
      msg: alert.msg || "",
    });
    eventLog = eventLog.slice(0, 30);
    try {
      localStorage.setItem(EVENT_LOG_KEY, JSON.stringify(eventLog));
    } catch {
      /* ignorar */
    }
    renderEventLog();
  }

  renderEventLog();

  function queueAlert(alert) {
    if (!alertCard || !alert) return;
    alertQueue.push(alert);
    nextAlert();
  }

  const ANNOUNCE_COLORS = {
    PRIMARY: "#e8c07d",
    BLUE: "#7fb2e5",
    GREEN: "#8fd694",
    ORANGE: "#f0a35e",
    PURPLE: "#c9a0e8",
  };

  function nextAlert() {
    if (alertBusy || !alertQueue.length) return;
    alertBusy = true;

    const alert = alertQueue.shift();
    alertCard.classList.remove("is-announce");
    alertCard.style.removeProperty("--announce-accent");
    if (alert.announce) {
      alertCard.classList.add("is-announce");
      const tone = ANNOUNCE_COLORS[String(alert.color || "").toUpperCase()];
      if (tone) alertCard.style.setProperty("--announce-accent", tone);
    }
    alertFaceImg.src = faceUrl(alert.face);
    alertKindEl.textContent = alert.kind;
    alertTitleEl.textContent = alert.title;
    alertSubEl.textContent = alert.sub || "";
    alertSubEl.hidden = !alert.sub;
    alertMsgEl.textContent = alert.msg || "";
    alertMsgEl.hidden = !alert.msg;
    alertCard.classList.add("is-show");

    paintFace(alert.face);
    playAlertSound();
    logAlertEvent(alert);

    setTimeout(() => {
      alertCard.classList.remove("is-show");
      setTimeout(() => {
        alertBusy = false;
        nextAlert();
      }, 450);
    }, alertDuration);
  }

  function bitsAlert(name, amount, text) {
    return {
      kind: `${amount} bits`,
      title: name,
      sub: "¡gracias por los bits!",
      msg: (text || "").trim(),
      face: "smug",
    };
  }

  function noticeAlert(tags, text) {
    const name = tags["display-name"] || tags.login || "alguien";
    const msg = (text || "").trim();

    switch (tags["msg-id"]) {
      case "sub":
      case "primepaidupgrade":
        return { kind: "¡nuevo sub!", title: name, sub: "gracias por suscribirte", msg, face: "wink" };
      case "resub": {
        const months = tags["msg-param-cumulative-months"];
        return {
          kind: "¡resub!",
          title: name,
          sub: months ? `sub de ${months} meses` : "gracias por seguir",
          msg,
          face: "cheer",
        };
      }
      case "subgift": {
        const who =
          tags["msg-param-recipient-display-name"] || tags["msg-param-recipient-user-name"] || "alguien";
        return { kind: "¡sub regalado!", title: name, sub: `le regaló un sub a ${who}`, msg, face: "wink" };
      }
      case "giftpaidupgrade": {
        const who = tags["msg-param-sender-name"] || name;
        return { kind: "¡sub regalado!", title: who, sub: "regaló un sub", msg, face: "wink" };
      }
      case "raid": {
        const count = tags["msg-param-viewerCount"];
        return {
          kind: "¡raid!",
          title: name,
          sub: count ? `${count} espectadores` : "llegó con gente",
          msg,
          face: "cheer",
        };
      }
      case "announcement":
        return {
          kind: "anuncio",
          title: name,
          sub: "anuncio del canal",
          msg,
          face: "wink",
          announce: true,
          color: tags["msg-param-color"] || "",
        };
      default:
        return null;
    }
  }

  /* ---------------------------------------------------------
     Alertas de follows (EventSub webhook -> polling)
     Los follows no llegan por IRC. El endpoint (Vercel) guarda los
     eventos y acá los mostramos con la misma cola de alertas.
     La primera lectura marca todo como visto (sin alertar en ráfaga).
     --------------------------------------------------------- */
  const followEnabled = CFG.followAlerts !== false;
  const followEventsUrl = String(opt("followurl", CFG.followEventsUrl || "/api/follow-events"));
  const followPollMs = Math.max(2000, Number(opt("followpoll", CFG.followPollMs ?? 4000)) || 4000);
  const FOLLOW_SEEN_KEY = "overlay-follow-seen-v1";
  let followSeen = new Set();
  try {
    const seen = JSON.parse(localStorage.getItem(FOLLOW_SEEN_KEY) || "[]");
    if (Array.isArray(seen)) followSeen = new Set(seen);
  } catch {
    /* ignorar */
  }
  let followBaselineDone = false;
  let followFailures = 0;
  let followTimer = 0;

  function setFollowStatus(text) {
    if (monitorFollowsEl) monitorFollowsEl.textContent = text;
  }

  function noteFollowFailure() {
    followFailures += 1;
    if (followFailures >= 5 && followTimer) {
      clearInterval(followTimer);
      followTimer = 0;
      setFollowStatus("Follows: sin endpoint (ver setup)");
    }
  }

  async function pollFollows() {
    try {
      const res = await fetch(followEventsUrl, { cache: "no-store" });
      if (!res.ok) {
        noteFollowFailure();
        return;
      }
      followFailures = 0;
      const data = await res.json();
      const events = Array.isArray(data.events) ? data.events : [];
      for (const ev of [...events].reverse()) {
        const id = ev.id || `${ev.userLogin || ev.userName || "alguien"}@${ev.at || ""}`;
        if (followSeen.has(id)) continue;
        followSeen.add(id);
        if (followSeen.size > 120) followSeen = new Set([...followSeen].slice(-80));
        if (followBaselineDone) {
          const at = Date.parse(ev.at || "") || Date.now();
          if (Date.now() - at <= 120000) {
            queueAlert({
              kind: "¡nuevo follow!",
              title: ev.userName || ev.userLogin || "alguien",
              sub: "gracias por seguir el canal",
              msg: "",
              face: "wink",
            });
          }
        }
      }
      followBaselineDone = true;
      setFollowStatus("Follows: activado");
      try {
        localStorage.setItem(FOLLOW_SEEN_KEY, JSON.stringify([...followSeen]));
      } catch {
        /* ignorar */
      }
    } catch {
      /* sin endpoint todavía (local sin desplegar): reintenta hasta 5 veces */
      noteFollowFailure();
    }
  }

  if (followEnabled) {
    setFollowStatus("Follows: verificando…");
    pollFollows();
    followTimer = setInterval(pollFollows, followPollMs);
  }

  /* ---------------------------------------------------------
     Twitch IRC
     --------------------------------------------------------- */
  function unescapeTag(value) {
    return value.replace(/\\([s:r\\n])/g, (_, char) => ({
      s: " ",
      ":": ";",
      r: "\r",
      "\\": "\\",
      n: "\n",
    }[char]));
  }

  function parseTags(raw) {
    const tags = {};
    for (const chunk of raw.split(";")) {
      const idx = chunk.indexOf("=");
      if (idx < 0) continue;
      tags[chunk.slice(0, idx)] = unescapeTag(chunk.slice(idx + 1));
    }
    return tags;
  }

  let socket = null;
  let retryDelay = 2000;

  function setStatus(text) {
    if (chatSub) chatSub.textContent = text;
    if (monitorStatusEl) {
      monitorStatusEl.textContent =
        text === "en vivo" || text === "conectado"
          ? "● Chat conectado"
          : text === "reconectando…"
            ? "● Reconectando…"
            : `● ${text}`;
    }
  }

  function connect() {
    setStatus("conectando…");
    socket = new WebSocket("wss://irc-ws.chat.twitch.tv:443");

    socket.onopen = () => {
      retryDelay = 2000;
      socket.send("CAP REQ :twitch.tv/tags twitch.tv/commands");
      socket.send("PASS SCHMOOPIIE");
      socket.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      socket.send(`JOIN #${channel}`);
      setStatus("conectando…");
    };

    socket.onmessage = (event) => {
      for (const line of String(event.data).split("\r\n")) {
        if (line) handleLine(line);
      }
    };

    socket.onclose = () => {
      setStatus("reconectando…");
      setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay + 2000, 15000);
    };

    socket.onerror = () => {
      try {
        socket.close();
      } catch {
        /* ignorar */
      }
    };
  }

  function handleLine(line) {
    if (line.startsWith("PING")) {
      socket.send("PONG :tmi.twitch.tv");
      return;
    }

    if (!line.includes("PRIVMSG")) {
      if (line.includes(" 366 ")) setStatus("en vivo");
      if (line.includes(" 001 ")) setStatus("conectado");

      if (line.includes("CLEARCHAT")) {
        messagesEl?.replaceChildren();
        stopSpeech();
      } else if (line.includes("CLEARMSG")) {
        const target = /target-msg-id=([0-9a-f-]+)/i.exec(line);
        if (target) {
          messagesEl?.querySelector(`[data-msg-id="${target[1]}"]`)?.remove();
          cancelPendingSpeech(target[1]);
        }
      }

      if (line.includes("USERNOTICE")) {
        const notice = /^(?:@([^ ]+) )?:\S+ USERNOTICE #\S+(?: :([\s\S]*))?$/.exec(line);
        if (notice) {
          const alert = noticeAlert(notice[1] ? parseTags(notice[1]) : {}, notice[2] || "");
          if (alert) queueAlert(alert);
        }
      }
      return;
    }

    const match = /^(?:@([^ ]+) )?:([^!\s]+)!\S+ PRIVMSG #\S+ :([\s\S]*)$/.exec(line);
    if (!match) return;

    const tags = match[1] ? parseTags(match[1]) : {};
    const name = tags["display-name"] || match[2];
    const text = match[3];

    if (text.startsWith("!") && !demo) handleCommand(text, tags, name);

    addMessage({
      name,
      text,
      color: tags.color || undefined,
      badges: tags.badges,
      emotes: tags.emotes,
      id: tags.id,
      bits: tags.bits,
      firstMsg: tags["first-msg"] === "1",
    });

    const bitsAmount = Math.trunc(Number(tags.bits)) || 0;
    if (bitsAmount >= alertMinBits && alertMinBits > 0) {
      queueAlert(bitsAlert(name, bitsAmount, text));
    }

    handlePossibleVote(text, tags["user-id"] || tags.login || match[2]);
  }

  /* ---------------------------------------------------------
     Modo vista previa
     --------------------------------------------------------- */
  const DEMO_CHAT = [
    { name: "luli", text: "hola!! llegué justo 🥰", color: "#e9c46a" },
    { name: "vale", text: "amo el overlay nuevo", color: "#c9b6e8", badges: "subscriber/14" },
    { name: "vale", text: "FeelsGoodMan se viene este momento", color: "#c9b6e8" },
    { name: "nico", text: "buenas buenas", color: "#9bd8c0" },
    { name: "luli", text: "!wink", color: "#e9c46a" },
    { name: "nico", text: "😀😀 Kappa", emotes: "25:5-9", color: "#9bd8c0" },
    { name: "nico", text: "Kappa", emotes: "25:0-4", color: "#9bd8c0" },
    { name: "meli", text: "se escucha re bien hoy", color: "#f0a6a0" },
    { name: "juan", text: "primera vez por acá, me quedo 👀", color: "#b8d4f0", firstMsg: true },
    { name: "sofi", text: "el gato otra vez en la silla jsjs", color: "#e8b8d0" },
    { name: "tomi", text: "cuánto falta para el ranked?", color: "#e9c46a", badges: "subscriber/4" },
    { name: "male", text: "sos la mejor, en serio", color: "#c9b6e8" },
    { name: "fer", text: "ese marco te quedó re lindo", color: "#9bd8c0" },
    { name: "agus", text: "!cheer", color: "#f0a6a0", badges: "moderator/1" },
    { name: "luli", text: "jajaja no puede ser", color: "#e9c46a" },
    { name: "vale", text: "!wink", color: "#c9b6e8", badges: "moderator/1" },
    { name: "vale", text: "!encuesta 20 ¿Helado o torta? | Helado | Torta", color: "#c9b6e8", badges: "moderator/1" },
    { name: "luli", text: "hola @kirisushi25, se te extrañaba ♡", color: "#e9c46a" },
    { name: "vale", text: "!redes", color: "#c9b6e8", badges: "moderator/1" },
    { name: "luli", text: "1", color: "#e9c46a" },
    { name: "tomi", text: "2", color: "#e9c46a", badges: "subscriber/4" },
    { name: "male", text: "1", color: "#c9b6e8" },
    { name: "nico", text: "jajaja Kappa", emotes: "25:7-11", color: "#9bd8c0" },
    { name: "male", text: "Cheer100 ¡recién llego, qué lindo que está el canal!", bits: "100", color: "#c9b6e8", badges: "subscriber/2" },
    { name: "meli", text: "ya te seguí hace mil igual", color: "#f0a6a0", badges: "subscriber/9" },
  ];

  let demoIndex = 0;

  function demoTick() {
    const item = DEMO_CHAT[demoIndex % DEMO_CHAT.length];
    demoIndex += 1;

    addMessage(item);

    const demoBits = Math.trunc(Number(item.bits)) || 0;
    if (demoBits >= alertMinBits && alertMinBits > 0) {
      queueAlert(bitsAlert(item.name, demoBits, item.text));
    }

    if (item.text.startsWith("!")) {
      handleCommand(
        item.text,
        {
          mod: item.badges?.includes("moderator") ? "1" : "0",
          badges: item.badges || "",
        },
        item.name,
      );
    }

    handlePossibleVote(item.text, item.name);

    setTimeout(demoTick, 2600 + Math.random() * 1800);
  }

  /* ---------------------------------------------------------
     Arranque
     --------------------------------------------------------- */
  // Vista previa de alertas: ?alertatest=sub|resub|gift|raid|bits
  // Sirve para ubicar la tarjeta en OBS sin esperar un evento real.
  if (testAlertKind) {
    const announceSample = {
      kind: "anuncio",
      title: "NombreEjemplo",
      sub: "anuncio del canal",
      msg: "¡Hoy no hay stream, mañana volvemos con todo!",
      face: "wink",
      announce: true,
      color: "PURPLE",
    };
    const samples = {
      sub: { kind: "¡nuevo sub!", title: "NombreEjemplo", sub: "gracias por suscribirte", msg: "¡recién me suscribo, amo este canal!", face: "wink" },
      resub: { kind: "¡resub!", title: "NombreEjemplo", sub: "sub de 14 meses", msg: "14 meses acá, no me sacan", face: "cheer" },
      gift: { kind: "¡sub regalado!", title: "NombreEjemplo", sub: "le regaló un sub a Alguien", msg: "", face: "wink" },
      raid: { kind: "¡raid!", title: "NombreEjemplo", sub: "25 espectadores", msg: "", face: "cheer" },
      bits: bitsAlert("NombreEjemplo", 500, "Cheer500 ¡desde el celu te mando esto!"),
      follow: { kind: "¡nuevo follow!", title: "NombreEjemplo", sub: "gracias por seguir el canal", msg: "", face: "wink" },
      announce: announceSample,
      anuncio: announceSample,
    };
    if (testAlertKind === "redes" || testAlertKind === "social") {
      setTimeout(() => showSocialCard(), 800);
    } else if (samples[testAlertKind]) {
      setTimeout(() => queueAlert(samples[testAlertKind]), 800);
    }
  }

  if (demo) {
    setStatus(channel ? "vista previa" : "vista previa · falta el canal");
    if (chatFoot) chatFoot.textContent = channel ? `twitch.tv/${channel}` : "configurá el canal en config.js";
    setTimeout(demoTick, 700);
  } else {
    setStatus("conectando…");
    if (chatFoot) chatFoot.textContent = `twitch.tv/${channel}`;
    connect();
  }

})();

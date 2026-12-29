/* ============================================================
   Panel de configuración del overlay
   Edita el mismo estado que consume overlay.js (config.js +
   config.local.js + localStorage + #cfg= en la URL). Sin backend:
   se distribuye con enlace para OBS, JSON o config.local.js descargable.
   ============================================================ */

(() => {
  "use strict";

  const CUSTOM_KEY = "overlay-custom-config-v1";
  const FACES = ["cheer", "smug", "bored", "nervous", "wink", "angry"];
  const DEFAULT_COLORS = {
    ink: "#1b1310",
    cream: "#f6ead9",
    lav: "#cbb8dd",
    lavDim: "#9c8bb0",
    gold: "#e8c07d",
    blush: "#eda6a0",
    mint: "#9adcc0",
    red: "#e4635b",
    chatBg: "#1e1512",
    chatBg2: "#110c0a",
  };
  const PRESETS = {
    actual: { colors: { ...DEFAULT_COLORS }, fonts: { display: "Baloo 2", body: "Nunito" } },
    dulce: {
      colors: { ink: "#241a2e", cream: "#fbf3ff", lav: "#d9c2f0", lavDim: "#a98cc7", gold: "#f2cf8f", blush: "#f3b8d8", mint: "#a8e6cf", red: "#ef7d9b", chatBg: "#2a1e38", chatBg2: "#1c1428" },
      fonts: { display: "Fredoka", body: "Quicksand" },
    },
    bosque: {
      colors: { ink: "#101c16", cream: "#eef7e8", lav: "#a9cbb5", lavDim: "#6f9a80", gold: "#e3c878", blush: "#e8a6a0", mint: "#8fe3b0", red: "#e4635b", chatBg: "#16241c", chatBg2: "#0f1a13" },
      fonts: { display: "Comfortaa", body: "Nunito" },
    },
    rosa: {
      colors: { ink: "#2b141d", cream: "#fff0f3", lav: "#f5c6d6", lavDim: "#cf8aa5", gold: "#f6d08a", blush: "#ff9eb5", mint: "#a5e8d5", red: "#f25f7e", chatBg: "#331a24", chatBg2: "#221118" },
      fonts: { display: "Caveat", body: "Quicksand" },
    },
  };
  const FONT_OPTIONS = ["Baloo 2", "Nunito", "Fredoka", "Quicksand", "Comfortaa", "Poppins", "Rubik", "Patrick Hand", "Caveat", "M PLUS Rounded 1c"];
  const FIELD_DEFAULTS = {
    channel: "",
    channelId: "",
    name: "",
    camWidth: 690,
    camHeight: 517,
    defaultFace: "cheer",
    maxMessages: 12,
    chatIdleHide: 20000,
    chatCorner: "bl",
    chatWidth: 430,
    chatMaxHeight: 660,
    chatFontSize: 20,
    chatOpacity: 92,
    faceCommands: "mod",
    faceCooldownSec: 15,
    chatMascot: false,
    alertMinBits: 100,
    ttsEnabled: false,
    ttsUrl: "http://127.0.0.1:5000/tts",
    ttsDelayMs: 3500,
    ttsMaxChars: 160,
    ttsQueueMax: 5,
    ttsMinBits: 0,
    ttsPriorityBits: 100,
    ttsRate: 1.05,
    ttsVolume: 1,
    ttsReadUsername: false,
    alertDuration: 6000,
    facesDir: "",
    ttsVoice: "",
    ttsSubtitles: false,
    ttsBlockedUsers: [],
    ttsBlockedWords: [],
    highlightMentions: true,
    highlightWords: [],
    socialEnabled: true,
    socialCommand: "!redes",
    socialTitle: "redes",
    socialLines: [],
    socialDuration: 8000,
    socialModOnly: true,
  };

  const $ = (id) => document.getElementById(id);
  const clone = (obj) => JSON.parse(JSON.stringify(obj || {}));
  const toLines = (value) => {
    if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
    if (typeof value === "string") {
      return value
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return [];
  };

  function mergeInto(target, src) {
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
        mergeInto(target[key], value);
      } else if (value !== undefined) {
        target[key] = value;
      }
    }
    return target;
  }

  function getPath(obj, path) {
    return path.split(".").reduce((acc, key) => (acc && typeof acc === "object" ? acc[key] : undefined), obj);
  }

  function setPath(obj, path, value) {
    const keys = path.split(".");
    let cursor = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!cursor[keys[i]] || typeof cursor[keys[i]] !== "object") cursor[keys[i]] = {};
      cursor = cursor[keys[i]];
    }
    cursor[keys[keys.length - 1]] = value;
  }

  function loadStored() {
    try {
      const raw = localStorage.getItem(CUSTOM_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  const fileCfg = clone(window.OVERLAY_CONFIG || {});
  const storedCfg = loadStored();
  let state = mergeInto(mergeInto({}, fileCfg), storedCfg);
  if (!state.theme || typeof state.theme !== "object") state.theme = {};
  if (!state.theme.colors) state.theme.colors = {};
  if (!state.theme.fonts) state.theme.fonts = {};

  const loadedFonts = new Set();
  function loadGoogleFont(name) {
    if (!name || loadedFonts.has(name)) return;
    loadedFonts.add(name);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${name.replace(/\s+/g, "+")}:wght@400;600;700;800&display=swap`;
    document.head.appendChild(link);
  }

  let toastTimer = 0;
  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-show"), 2800);
  }

  /* ---------------- Versión / actualización disponible ---------------- */
  const APP_VERSION = String(window.OVERLAY_VERSION || "0.0.0");
  const VERSION_URL = "https://raw.githubusercontent.com/Kukax/kirisushi-overlay/main/version.js";

  function parseVersion(text) {
    const match = /OVERLAY_VERSION\s*=\s*["']([^"']+)["']/.exec(String(text || ""));
    return match ? match[1].trim() : "";
  }

  function compareVersions(a, b) {
    const pa = String(a || "")
      .replace(/^v/i, "")
      .split(/[.\-+]/)
      .map((n) => Number.parseInt(n, 10) || 0);
    const pb = String(b || "")
      .replace(/^v/i, "")
      .split(/[.\-+]/)
      .map((n) => Number.parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const diff = (pa[i] || 0) - (pb[i] || 0);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    }
    return 0;
  }

  let updateChecking = false;
  async function checkForUpdate(manual) {
    if (updateChecking) return;
    updateChecking = true;
    const status = $("update-status");
    const btn = $("btn-check-update");
    if (manual && status) {
      status.className = "update-status";
      status.textContent = "Buscando actualización…";
    }
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const remote = parseVersion(await res.text());
      if (!remote) throw new Error("versión remota inválida");
      if (compareVersions(remote, APP_VERSION) > 0) {
        if (status) {
          status.className = "update-status is-new";
          status.textContent = `Hay versión nueva v${remote} (tenés v${APP_VERSION}) — ejecutá actualizar.bat`;
        }
        if (manual) toast(`Nueva versión disponible: v${remote}`);
      } else {
        if (status) {
          status.className = "update-status is-ok";
          status.textContent = `Estás al día (v${APP_VERSION})`;
        }
        if (manual) toast("Ya tenés la última versión");
      }
    } catch {
      if (status) {
        status.className = "update-status";
        status.textContent = manual
          ? "No se pudo comprobar (¿sin internet?)"
          : "No se pudo comprobar si hay actualización";
      }
      if (manual) toast("No se pudo comprobar la actualización");
    } finally {
      updateChecking = false;
      if (btn) btn.disabled = false;
    }
  }

  function encodeConfig(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return encodeURIComponent(btoa(bin));
  }

  /* ---------------- Vista previa ---------------- */
  let currentFile = "index.html";
  let testOnce = false;
  let previewTimer = 0;
  let previewAlertKind = "sub";

  function previewUrl(file, test) {
    const kind = previewAlertKind || "sub";
    let extra =
      file === "solo-alertas.html"
        ? `alertatest=${kind}&alertdur=20000`
        : file === "monitor.html"
          ? `demo=1&alertatest=${kind}&alertdur=20000`
          : "demo=1&bg=1&tag=0";
    if (test && !extra.includes("alertatest")) extra += `&alertatest=${kind}&alertdur=20000`;
    // &pv= fuerza recarga del iframe en cada edición (el hash solo a veces no recarga)
    return `${file}?${extra}&pv=${Date.now()}#cfg=${encodeConfig(state)}`;
  }

  function updatePreview() {
    $("preview").src = previewUrl(currentFile, testOnce);
    testOnce = false;
  }

  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(updatePreview, 450);
    scheduleFileSave();
  }

  document.querySelectorAll(".pv-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pv-tab").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      currentFile = btn.dataset.file;
      updatePreview();
    });
  });
  $("btn-preview-reload").addEventListener("click", updatePreview);
  $("btn-preview-alert").addEventListener("click", () => {
    testOnce = true;
    updatePreview();
  });
  const previewAlertSelect = $("preview-alert-kind");
  if (previewAlertSelect) {
    previewAlertKind = previewAlertSelect.value || "sub";
    previewAlertSelect.addEventListener("change", () => {
      previewAlertKind = previewAlertSelect.value || "sub";
      if (currentFile === "solo-alertas.html" || currentFile === "monitor.html") updatePreview();
    });
  }

  /* ---------------- Campos enlazados ---------------- */
  function fieldValue(el) {
    const path = el.dataset.bind;
    let value = getPath(state, path);
    if (value === undefined) {
      value = path.startsWith("theme.colors.") ? DEFAULT_COLORS[path.split(".").pop()] : FIELD_DEFAULTS[path];
    }
    const scale = Number(el.dataset.scale || 1);
    if (scale !== 1 && typeof value === "number") value = value / scale;
    return value ?? "";
  }

  function syncHexLabels() {
    document.querySelectorAll("[data-hex]").forEach((el) => {
      const path = el.dataset.hex;
      el.textContent = getPath(state, path) || DEFAULT_COLORS[path.split(".").pop()] || "";
    });
  }

  function renderFields() {
    document.querySelectorAll("[data-bind]").forEach((el) => {
      el.value = fieldValue(el);
    });
    const followToggle = $("f-followalerts");
    if (followToggle) followToggle.checked = state.followAlerts !== false;
    const ttsToggle = $("f-ttsenabled");
    if (ttsToggle) ttsToggle.checked = state.ttsEnabled === true;
    const ttsUserToggle = $("f-ttsusername");
    if (ttsUserToggle) ttsUserToggle.checked = state.ttsReadUsername === true;
    const ttsVol = $("f-ttsvolume");
    if (ttsVol) {
      const volPct = Math.round(Number(state.ttsVolume ?? 1) * 100);
      ttsVol.value = Number.isFinite(volPct) ? volPct : 100;
      const out = $("ttsvolume-out");
      if (out) out.textContent = `${ttsVol.value}%`;
    }
    const opOut = $("chatopacity-out");
    if (opOut) opOut.textContent = `${Math.round(Number(state.chatOpacity ?? 92))}%`;
    const minToggle = $("f-chatminimal");
    if (minToggle) minToggle.checked = state.chatMinimal === true;
    const boostToggle = $("f-emoteboost");
    if (boostToggle) boostToggle.checked = state.emoteBoost !== false;
    const mascotToggle = $("f-chatmascot");
    if (mascotToggle) mascotToggle.checked = state.chatMascot === true;
    const ttsSubToggle = $("f-ttssubtitles");
    if (ttsSubToggle) ttsSubToggle.checked = state.ttsSubtitles === true;
    const ttsBlockedUsersEl = $("f-ttsblockedusers");
    if (ttsBlockedUsersEl) ttsBlockedUsersEl.value = toLines(state.ttsBlockedUsers).join("\n");
    const ttsBlockedWordsEl = $("f-ttsblockedwords");
    if (ttsBlockedWordsEl) ttsBlockedWordsEl.value = toLines(state.ttsBlockedWords).join("\n");
    const highlightMentionsToggle = $("f-highlightmentions");
    if (highlightMentionsToggle) highlightMentionsToggle.checked = state.highlightMentions !== false;
    const highlightWordsEl = $("f-highlightwords");
    if (highlightWordsEl) highlightWordsEl.value = toLines(state.highlightWords).join("\n");
    const socialLinesEl = $("f-sociallines");
    if (socialLinesEl) socialLinesEl.value = toLines(state.socialLines).join("\n");
    const socialModToggle = $("f-socialmodonly");
    if (socialModToggle) socialModToggle.checked = state.socialModOnly !== false;
    const socialEnabledToggle = $("f-socialenabled");
    if (socialEnabledToggle) socialEnabledToggle.checked = state.socialEnabled !== false;
    syncHexLabels();
  }

  document.querySelectorAll("[data-bind]").forEach((el) => {
    const apply = () => {
      const path = el.dataset.bind;
      let value = el.value;
      if (el.dataset.type === "number") {
        const parsed = Number.parseFloat(value);
        value = Number.isFinite(parsed) ? parsed * Number(el.dataset.scale || 1) : 0;
      }
      setPath(state, path, value);
      syncHexLabels();
      if (path === "chatOpacity") {
        const out = $("chatopacity-out");
        if (out) out.textContent = `${Math.round(value)}%`;
      }
      if (path === "facesDir") renderFacesThumbs();
      schedulePreview();
    };
    el.addEventListener("input", apply);
    el.addEventListener("change", apply);
  });

  /* ---------------- Temas predefinidos ---------------- */
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = PRESETS[btn.dataset.preset];
      if (!preset) return;
      state.theme.colors = { ...preset.colors };
      state.theme.fonts = { ...preset.fonts };
      renderFields();
      renderFonts();
      schedulePreview();
      toast("Tema aplicado — mirá la vista previa");
    });
  });

  /* ---------------- Fuentes ---------------- */
  function fillFontSelect(sel) {
    sel.innerHTML =
      FONT_OPTIONS.map((name) => `<option value="${name}">${name}</option>`).join("") +
      `<option value="__custom">Personalizada…</option>`;
  }

  function renderFonts() {
    const fonts = state.theme.fonts || {};
    const pairs = [
      ["display", $("font-display-sel"), $("font-display-custom")],
      ["body", $("font-body-sel"), $("font-body-custom")],
    ];
    for (const [kind, sel, custom] of pairs) {
      const current = fonts[kind] || (kind === "display" ? "Baloo 2" : "Nunito");
      loadGoogleFont(current);
      if (FONT_OPTIONS.includes(current)) {
        sel.value = current;
        custom.value = "";
      } else {
        sel.value = "__custom";
        custom.value = current;
      }
    }
    $("font-preview").style.fontFamily = `"${fonts.display || "Baloo 2"}", system-ui, sans-serif`;
  }

  function applyFont(kind) {
    const sel = kind === "display" ? $("font-display-sel") : $("font-body-sel");
    const custom = kind === "display" ? $("font-display-custom") : $("font-body-custom");
    const name = custom.value.trim() || (sel.value !== "__custom" ? sel.value : "");
    if (name) {
      setPath(state, `theme.fonts.${kind}`, name);
      loadGoogleFont(name);
    }
    if (kind === "display") {
      $("font-preview").style.fontFamily = `"${name || "Baloo 2"}", system-ui, sans-serif`;
    }
    schedulePreview();
  }

  fillFontSelect($("font-display-sel"));
  fillFontSelect($("font-body-sel"));
  for (const kind of ["display", "body"]) {
    const sel = kind === "display" ? $("font-display-sel") : $("font-body-sel");
    const custom = kind === "display" ? $("font-display-custom") : $("font-body-custom");
    sel.addEventListener("change", () => {
      if (sel.value !== "__custom") custom.value = sel.value;
      else custom.focus();
      applyFont(kind);
    });
    custom.addEventListener("input", () => applyFont(kind));
  }

  /* ---------------- Imágenes ---------------- */
  function readFileAsDataUrl(file, onDone, label) {
    if (!file) return;
    if (file.size > 900000) {
      toast(`${label}: archivo grande — el enlace para OBS puede quedar muy largo`);
    }
    const reader = new FileReader();
    reader.onload = () => onDone(String(reader.result));
    reader.readAsDataURL(file);
  }

  function renderAvatar() {
    const current = state.avatar || "assets/avatar.png";
    $("avatar-preview").src = current;
    $("avatar-status").textContent = state.avatar
      ? state.avatar.startsWith("data:")
        ? "Imagen subida (viaja en la configuración exportada)"
        : `Actual: ${state.avatar}`
      : "Actual: assets/avatar.png";
  }

  $("f-avatar").addEventListener("change", (event) => {
    readFileAsDataUrl(event.target.files[0], (dataUrl) => {
      state.avatar = dataUrl;
      renderAvatar();
      schedulePreview();
      toast("Avatar actualizado");
    }, "Avatar");
    event.target.value = "";
  });
  $("avatar-clear").addEventListener("click", () => {
    state.avatar = "";
    renderAvatar();
    schedulePreview();
  });

  function buildFacesSlots() {
    const grid = $("faces-grid");
    grid.innerHTML = FACES.map(
      (key) => `
        <figure>
          <img id="face-thumb-${key}" src="assets/faces/${key}.png" alt="" />
          <figcaption>${key}</figcaption>
          <label class="btn small" for="face-file-${key}">Cambiar…</label>
          <input type="file" id="face-file-${key}" accept="image/*" data-face="${key}" hidden />
        </figure>`,
    ).join("");

    grid.querySelectorAll("input[type=file]").forEach((input) => {
      input.addEventListener("change", (event) => {
        const key = event.target.dataset.face;
        readFileAsDataUrl(event.target.files[0], (dataUrl) => {
          if (!state.faces || typeof state.faces !== "object") state.faces = {};
          state.faces[key] = dataUrl;
          renderFacesThumbs();
          schedulePreview();
          toast(`Carita ${key} actualizada`);
        }, `Carita ${key}`);
        event.target.value = "";
      });
    });
  }

  function renderFacesThumbs() {
    for (const key of FACES) {
      const img = $(`face-thumb-${key}`);
      if (!img) continue;
      img.src =
        (state.faces && state.faces[key]) || `${state.facesDir || "assets/faces"}/${key}.png`;
    }
  }

  /* ---------------- Sonido de alertas ---------------- */
  let panelAudio = null;

  function soundMode() {
    if (!state.alertSound) return "off";
    const file = state.alertSoundFile || "";
    if (file.startsWith("data:")) return "upload";
    if (file) return "path";
    return "beep";
  }

  $("f-ttsenabled").addEventListener("change", (event) => {
    state.ttsEnabled = event.target.checked;
    schedulePreview();
  });
  $("f-ttsusername").addEventListener("change", (event) => {
    state.ttsReadUsername = event.target.checked;
    schedulePreview();
  });
  $("f-ttssubtitles").addEventListener("change", (event) => {
    state.ttsSubtitles = event.target.checked;
    schedulePreview();
  });
  for (const [id, key] of [
    ["f-ttsblockedusers", "ttsBlockedUsers"],
    ["f-ttsblockedwords", "ttsBlockedWords"],
    ["f-highlightwords", "highlightWords"],
    ["f-sociallines", "socialLines"],
  ]) {
    $(id).addEventListener("input", (event) => {
      state[key] = toLines(event.target.value);
      schedulePreview();
    });
  }
  for (const [id, key] of [
    ["f-highlightmentions", "highlightMentions"],
    ["f-socialmodonly", "socialModOnly"],
    ["f-socialenabled", "socialEnabled"],
  ]) {
    $(id).addEventListener("change", (event) => {
      state[key] = event.target.checked;
      schedulePreview();
    });
  }
  $("f-ttsvolume").addEventListener("input", (event) => {
    state.ttsVolume = Number(event.target.value) / 100;
    $("ttsvolume-out").textContent = `${event.target.value}%`;
  });
  function ttsHealthUrl() {
    try {
      const url = new URL(state.ttsUrl || "http://127.0.0.1:5000/tts");
      if (/\/tts\/?$/.test(url.pathname)) {
        url.pathname = url.pathname.replace(/\/tts\/?$/, "/health");
      } else if (!url.pathname || url.pathname === "/") {
        url.pathname = "/health";
      }
      return url.toString();
    } catch {
      return "http://127.0.0.1:5000/health";
    }
  }

  async function checkPiperStatus(manual) {
    const statusEl = $("piper-status");
    if (!statusEl) return;
    statusEl.textContent = "Comprobando Piper…";
    try {
      const res = await fetch(ttsHealthUrl(), { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const voice = data.voice || "?";
      const wanted = String(state.ttsVoice || "").trim();
      let text = `Piper conectado · voz por defecto: ${voice}`;
      if (wanted && wanted !== voice) {
        text += data.per_request_voice
          ? ` · el overlay usa ${wanted} (se carga sola la primera vez)`
          : ` · elegiste ${wanted}: actualizá el overlay y reiniciá iniciar-piper.bat`;
      }
      statusEl.textContent = text;
    } catch {
      statusEl.textContent = "Piper no responde en la PC (¿está abierto iniciar-piper.bat?)";
      if (manual) toast("No se pudo conectar con Piper");
    }
  }

  $("btn-tts-test").addEventListener("click", async () => {
    try {
      const res = await fetch(state.ttsUrl || "http://127.0.0.1:5000/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Probando la voz del chat",
          voice: String(state.ttsVoice || "").trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const usedVoice = res.headers.get("X-Piper-Voice");
      if (usedVoice) toast(`Sonando: ${usedVoice}`);
      const audio = new Audio(URL.createObjectURL(await res.blob()));
      audio.volume = Number(state.ttsVolume ?? 1) || 0;
      await audio.play();
      checkPiperStatus(false);
    } catch {
      toast("No responde Piper en la PC (¿iniciado con iniciar-piper.bat?)");
    }
  });
  $("btn-piper-check").addEventListener("click", () => checkPiperStatus(true));

  $("f-followalerts").addEventListener("change", (event) => {
    state.followAlerts = event.target.checked;
    schedulePreview();
  });

  for (const [id, key] of [
    ["f-chatminimal", "chatMinimal"],
    ["f-emoteboost", "emoteBoost"],
    ["f-chatmascot", "chatMascot"],
  ]) {
    $(id).addEventListener("change", (event) => {
      state[key] = event.target.checked;
      schedulePreview();
    });
  }

  function renderSound() {
    const mode = soundMode();
    $("sound-mode").value = mode;
    $("sound-upload-row").hidden = mode !== "upload";
    $("sound-path-row").hidden = mode !== "path";
    if (mode === "path") $("f-soundpath").value = state.alertSoundFile || "";
    if (mode === "upload") {
      const kb = Math.max(1, Math.round((state.alertSoundFile || "").length / 1024));
      $("sound-status").textContent = `Archivo subido (${kb} KB aprox.)`;
    } else {
      $("sound-status").textContent = "Ninguno todavía";
    }
    const volume = Math.round((Number(state.alertVolume ?? 1) || 0) * 100);
    $("f-volume").value = volume;
    $("volume-out").textContent = `${volume}%`;
  }

  $("sound-mode").addEventListener("change", (event) => {
    const mode = event.target.value;
    if (mode === "off") {
      state.alertSound = false;
    } else if (mode === "beep") {
      state.alertSound = true;
      state.alertSoundFile = "";
    } else if (mode === "path") {
      state.alertSound = true;
      if (!state.alertSoundFile || state.alertSoundFile.startsWith("data:")) {
        state.alertSoundFile = "assets/sounds/alerta.mp3";
      }
    } else {
      state.alertSound = true;
    }
    renderSound();
    schedulePreview();
  });

  $("f-soundpath").addEventListener("input", (event) => {
    state.alertSound = true;
    state.alertSoundFile = event.target.value.trim();
    schedulePreview();
  });

  $("f-sound").addEventListener("change", (event) => {
    readFileAsDataUrl(event.target.files[0], (dataUrl) => {
      state.alertSound = true;
      state.alertSoundFile = dataUrl;
      renderSound();
      schedulePreview();
      toast("Sonido actualizado");
    }, "Sonido");
    event.target.value = "";
  });

  $("f-volume").addEventListener("input", (event) => {
    state.alertVolume = Number(event.target.value) / 100;
    $("volume-out").textContent = `${event.target.value}%`;
  });

  $("btn-sound-test").addEventListener("click", () => {
    const mode = soundMode();
    if (mode === "off") {
      toast("Primero activá un sonido arriba");
      return;
    }
    try {
      if (mode === "beep") {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) throw new Error("sin WebAudio");
        const ctx = new Ctx();
        const now = ctx.currentTime;
        const vol = Math.max(Number(state.alertVolume ?? 1) || 0, 0.001);
        [880, 1318].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, now + i * 0.09);
          gain.gain.exponentialRampToValueAtTime(0.08 * vol, now + i * 0.09 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.09);
          osc.stop(now + i * 0.09 + 0.25);
        });
        return;
      }
      panelAudio = panelAudio || new Audio();
      panelAudio.src = state.alertSoundFile;
      panelAudio.volume = Number(state.alertVolume ?? 1) || 0;
      panelAudio.currentTime = 0;
      panelAudio.play().catch(() => toast("El navegador bloqueó el audio — probá tocar la pantalla primero"));
    } catch {
      toast("No se pudo reproducir el sonido acá");
    }
  });

  /* ---------------- Guardar / exportar / importar ---------------- */
  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function updateSavedNote() {
    $("saved-note").textContent = storedCfg
      ? "Tenés cambios guardados en este navegador. Para llevarlos al stream: copiá un enlace de arriba o descargá config.local.js y ponelo en la carpeta overlay."
      : "";
  }

  $("btn-save").addEventListener("click", () => {
    try {
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(state));
      toast("Guardado en este navegador");
    } catch {
      toast("No se pudo guardar (¿muchas imágenes? exportá el JSON)");
    }
    updateSavedNote();
  });

  $("btn-reset").addEventListener("click", () => {
    try {
      localStorage.removeItem(CUSTOM_KEY);
    } catch {
      /* ignorar */
    }
    state = clone(fileCfg);
    if (!state.theme) state.theme = {};
    renderFields();
    renderFonts();
    renderAvatar();
    renderFacesThumbs();
    renderSound();
    updatePreview();
    updateSavedNote();
    toast("Valores restablecidos");
  });

  function buildLocalConfigText() {
    const defaults = window.OVERLAY_DEFAULTS || {};
    const changed = diffConfig(state, defaults) || {};
    const header =
      "/* Tus ajustes personales del overlay — generado desde configurar.html.\n" +
      "   Este archivo NO se reemplaza al actualizar (actualizar.bat lo conserva).\n" +
      "   Se carga después de config.js y pisa solo lo que está acá. */\n";
    return `${header}Object.assign((window.OVERLAY_CONFIG = window.OVERLAY_CONFIG || {}), ${JSON.stringify(changed, null, 2)});\n`;
  }

  // Guarda solo lo que difiere de los valores por defecto, para que las
  // opciones nuevas y los defaults actualizados lleguen con cada update.
  function diffConfig(value, base) {
    if (Array.isArray(value)) {
      return JSON.stringify(value) === JSON.stringify(base) ? undefined : value;
    }
    if (value && typeof value === "object") {
      const out = {};
      let any = false;
      for (const [key, item] of Object.entries(value)) {
        const diff = diffConfig(item, base && typeof base === "object" ? base[key] : undefined);
        if (diff !== undefined) {
          out[key] = diff;
          any = true;
        }
      }
      return any ? out : undefined;
    }
    return value === base ? undefined : value;
  }

  $("btn-download-js").addEventListener("click", () => {
    download("config.local.js", buildLocalConfigText(), "text/javascript");
    toast("config.local.js descargado — reemplazalo en la carpeta overlay de la PC");
  });

  $("btn-download-json").addEventListener("click", () => {
    download("overlay-config.json", `${JSON.stringify(state, null, 2)}\n`, "application/json");
    toast("JSON descargado — importalo en el panel desde cualquier dispositivo");
  });

  $("import-file").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object") throw new Error("JSON inválido");
      state = mergeInto(mergeInto({}, fileCfg), parsed);
      if (!state.theme) state.theme = {};
      renderFields();
      renderFonts();
      renderAvatar();
      renderFacesThumbs();
      renderSound();
      updatePreview();
      toast("Configuración importada");
    } catch {
      toast("No se pudo importar ese archivo");
    }
  });

  const localPathInput = $("local-path");
  try {
    localPathInput.value = localStorage.getItem("overlay-local-path") || "";
  } catch {
    /* ignorar */
  }
  localPathInput.addEventListener("input", () => {
    try {
      localStorage.setItem("overlay-local-path", localPathInput.value.trim());
    } catch {
      /* ignorar */
    }
  });

  document.querySelectorAll(".copy-link").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const localPath = localPathInput.value.trim().replace(/[\\/]+$/, "").replace(/^file:\/+/, "");
      let text;
      if (localPath) {
        const base = localPath.replace(/\\/g, "/").replace(/^\/+/, "");
        text = `${encodeURI(`file:///${base}/${btn.dataset.file}`)}#cfg=${encodeConfig(state)}`;
      } else {
        const url = new URL(btn.dataset.file, location.href.split("#")[0]);
        url.hash = `cfg=${encodeConfig(state)}`;
        text = url.href;
      }
      try {
        await navigator.clipboard.writeText(text);
        toast("Enlace copiado — pegalo en la fuente de navegador de OBS");
      } catch {
        window.prompt("Copiá el enlace para OBS:", text);
      }
    });
  });

  /* ---------------- Archivo local vinculado (PC, Chrome/Edge) ----------------
     showOpenFilePicker + IndexedDB: el panel escribe overlay/config.local.js
     directo en el disco (nunca config.js, que son los defaults que se
     actualizan). En otros navegadores/celular no existe la API y queda
     el flujo de descargar el archivo y reemplazarlo a mano. */
  const supportsFsAccess = "showOpenFilePicker" in window;
  let linkedHandle = null;

  function idbOpen() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("overlay-config-panel", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("handles");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSaveHandle(handle) {
    const db = await idbOpen();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("handles", "readwrite");
      tx.objectStore("handles").put(handle, "configJs");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbLoadHandle() {
    const db = await idbOpen();
    return new Promise((resolve, reject) => {
      const req = db.transaction("handles", "readonly").objectStore("handles").get("configJs");
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  function parseConfigText(text) {
    // config.local.js usa Object.assign(..., { ... }); config.js usa = { ... };
    const assign = text.match(/Object\.assign\s*\([\s\S]*?,\s*(\{[\s\S]*\})\s*\)\s*;?\s*$/);
    let body = assign ? assign[1] : null;
    if (!body) {
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      if (start < 0 || end <= start) return null;
      body = text.slice(start, end + 1);
    }
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }

  async function ensureWritePermission(handle) {
    const opts = { mode: "readwrite" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    return (await handle.requestPermission(opts)) === "granted";
  }

  function setLinkStatus(message) {
    const el = $("link-status");
    if (el) el.textContent = message;
  }

  function isLegacyHandle(handle) {
    return !!handle && /^config\.js$/i.test(handle.name || "");
  }

  function showLinkedUI() {
    $("autosave-row").hidden = !linkedHandle;
    $("btn-save-file").disabled = !linkedHandle;
    $("btn-link-file").textContent = linkedHandle
      ? `Revincular config.local.js (${linkedHandle.name})…`
      : "Vincular config.local.js de esta PC…";
    setLinkStatus(
      linkedHandle
        ? isLegacyHandle(linkedHandle)
          ? `Vinculaste ${linkedHandle.name} (valores por defecto). Revinculá config.local.js para que tus ajustes no se pierdan al actualizar.`
          : `Archivo vinculado: ${linkedHandle.name} — «Guardar en config.local.js» escribe directo en la PC.`
        : "",
    );
  }

  async function readLinkedIntoState() {
    if (!linkedHandle) return;
    try {
      const text = await (await linkedHandle.getFile()).text();
      const parsed = parseConfigText(text);
      if (parsed) {
        state = mergeInto(mergeInto({}, fileCfg), parsed);
        if (!state.theme) state.theme = {};
        renderFields();
        renderFonts();
        renderAvatar();
        renderFacesThumbs();
        renderSound();
      }
    } catch {
      /* sin permiso todavía: se lee al revincular */
    }
  }

  let autosaveTimer = 0;

  function scheduleFileSave() {
    if (!linkedHandle) return;
    const toggle = $("autosave-toggle");
    if (!toggle || !toggle.checked) return;
    setLinkStatus("Cambios sin guardar… (se guarda solo en ~1 s)");
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => saveToLinkedFile(true), 900);
  }

  async function saveToLinkedFile(fromAutosave) {
    if (!linkedHandle) {
      if (!fromAutosave) toast("Primero vinculá config.local.js");
      return false;
    }
    if (isLegacyHandle(linkedHandle)) {
      setLinkStatus(
        "Vinculaste config.js (valores por defecto). Revinculá config.local.js para guardar tus ajustes sin que se pierdan al actualizar.",
      );
      if (!fromAutosave) toast("Ese es config.js: vinculá config.local.js");
      return false;
    }
    try {
      if (!(await ensureWritePermission(linkedHandle))) throw new Error("sin permiso");
      const writable = await linkedHandle.createWritable();
      await writable.write(buildLocalConfigText());
      await writable.close();
      try {
        localStorage.setItem(CUSTOM_KEY, JSON.stringify(state));
      } catch {
        /* ignorar */
      }
      const time = new Date().toLocaleTimeString();
      setLinkStatus(`Guardado ${time} — en OBS apagá/prendé el ojo de la fuente para verlo.`);
      if (!fromAutosave) toast("config.local.js actualizado en la PC — en OBS apagá/prendé el ojo de la fuente");
      return true;
    } catch {
      setLinkStatus("No se pudo guardar automático (¿permiso pendiente?): tocalo de nuevo o usá Guardar en config.local.js.");
      if (!fromAutosave) toast("No se pudo escribir el archivo (¿permiso denegado?)");
      return false;
    }
  }

  if (supportsFsAccess) {
    $("btn-link-file").hidden = false;
    $("btn-save-file").hidden = false;
    showLinkedUI();

    $("btn-link-file").addEventListener("click", async () => {
      try {
        const picks = await window.showOpenFilePicker({
          multiple: false,
          types: [{ description: "Configuración del overlay", accept: { "text/javascript": [".js"] } }],
        });
        linkedHandle = picks[0];
        await idbSaveHandle(linkedHandle);
        await ensureWritePermission(linkedHandle);
        await readLinkedIntoState();
        showLinkedUI();
        updatePreview();
        toast("config.local.js vinculado — ya podés guardar directo en el archivo");
      } catch {
        /* canceló el selector */
      }
    });

    $("btn-save-file").addEventListener("click", () => saveToLinkedFile(false));

    idbLoadHandle()
      .then(async (handle) => {
        if (!handle) return;
        linkedHandle = handle;
        showLinkedUI();
        if (
          typeof handle.queryPermission === "function" &&
          (await handle.queryPermission({ mode: "readwrite" })) === "granted"
        ) {
          await readLinkedIntoState();
          updatePreview();
        } else {
          setLinkStatus(`Estaba vinculado: ${handle.name} — tocalo de nuevo para reconectar y leerlo.`);
        }
      })
      .catch(() => {});
  }

  /* ---------------- Arranque ---------------- */
  buildFacesSlots();
  renderFields();
  renderFonts();
  renderAvatar();
  renderFacesThumbs();
  renderSound();
  updateSavedNote();
  updatePreview();
  const versionBadge = $("version-badge");
  if (versionBadge) versionBadge.textContent = `v${APP_VERSION}`;
  $("btn-check-update").addEventListener("click", () => checkForUpdate(true));
  checkForUpdate(false);
  setTimeout(() => checkPiperStatus(false), 300);
})();

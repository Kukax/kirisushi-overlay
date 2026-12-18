/* ============================================================
   Valores POR DEFECTO del overlay (este archivo se actualiza).
   Tus ajustes personales van en config.local.js: se carga después
   y pisa solo lo que tengas ahí. El panel escribe ese archivo.

   Cualquier opción se puede pisar por URL, por ejemplo:
   index.html?channel=su_canal&name=SOFI&bg=1&demo=1
   ============================================================ */

window.OVERLAY_CONFIG = {
  // Canal de Twitch, sin @ ni la URL completa. Ej: "sofiplays".
  // Si lo dejás vacío, el overlay entra en modo vista previa con
  // mensajes de ejemplo para que puedas probarlo.
  channel: "Kirisushi25",
  channelId: "",       // ID numérico de Twitch (opcional): para emotes BTTV/7TV del canal. Vacío = se resuelve solo.

  // Nombre que aparece en la plaquita de la cámara.
  name: "Kirisushi25",

  // Tamaño del marco de la cámara, en píxeles sobre el lienzo de 1920x1080.
  // Tiene que coincidir con el tamaño al que ponés la cámara en OBS.
  // Si tu cámara es 16:9, descomentá camAspect y olvidate de la altura.
  camWidth: 690,
  camHeight: 517,
  // camAspect: "16:9",

  // Carita que se muestra por defecto: cheer | smug | bored | nervous | wink | angry
  defaultFace: "cheer",

  // Cuánto tarda en volver a la carita default después de un comando (ms).
  autoReturn: 12000,

  // Cuántos mensajes se ven a la vez en el chat.
  maxMessages: 12,

  // Cuánto vive cada mensaje en pantalla (ms). 0 = no se borran solos.
  messageTTL: 120000,

  // Alertas en pantalla para subs, resubs, gift-subs, bits y raids.
  // Estos eventos llegan por el mismo chat de Twitch (IRC), sin token.
  alertMinBits: 100,    // bits mínimos para que salte alerta. 0 = sin alertas de bits
  alertDuration: 6000,  // cuánto se muestra cada alerta (ms)
  alertSound: false,    // sonidito al mostrar una alerta (puede fallar en OBS)
  alertSoundFile: "",   // ej. "assets/sounds/alerta.mp3": suena ese archivo en vez del beep
  alertVolume: 1,       // volumen del sonido de alerta (0 a 1)

  // Voz del chat (TTS con Piper en la CPU de la PC del OBS; ver piper-server.py).
  // Solo suena en las fuentes de OBS: lo escucha el público y ella monitoreando la fuente.
  ttsEnabled: false,
  ttsUrl: "http://127.0.0.1:5000/tts",
  ttsDelayMs: 3500,     // espera de seguridad (permite cancelar si borran el mensaje)
  ttsMaxChars: 160,
  ttsQueueMax: 5,
  ttsMinBits: 0,        // 0 = todos; >0 = solo bits desde ese monto (staff igual pasa)
  ttsPriorityBits: 100, // desde acá el mensaje salta al frente de la cola
  ttsRate: 1.05,
  ttsVolume: 1,
  ttsReadUsername: false,
  ttsVoice: "",         // voz de Piper (ej. "es_ES-davefx-medium"); vacío = la del servidor
  ttsSubtitles: false,  // muestra en pantalla lo que se está leyendo
  ttsBlockedUsers: [],  // usuarios que nunca se leen (ej. ["nightbot"])
  ttsBlockedWords: [],  // si el mensaje contiene una, no se lee

  // Alertas de follows vía EventSub (webhook en Vercel -> polling).
  // Setup completo en EVENTSUB-SETUP.md. Sin endpoint desplegado, no pasa nada.
  followAlerts: true,
  followEventsUrl: "",   // vacío = /api/follow-events del mismo dominio.
                          // Si el overlay es archivo local, poné la URL completa de Vercel.
  followPollMs: 4000,

  // Chat inteligente: si nadie escribe por este tiempo (ms), el panel
  // se atenúa y vuelve al aparecer el próximo mensaje. 0 = nunca se atenúa.
  chatIdleHide: 20000,

  // Chat: esquina (bl/br/tl/tr), ancho, alto máx, fuente y opacidad del fondo.
  chatCorner: "bl",
  chatWidth: 430,
  chatMaxHeight: 660,
  chatFontSize: 20,
  chatOpacity: 92,     // % de opacidad del fondo (el degradé reparte 92/88)
  chatMinimal: false,  // ocultar encabezado/pie del chat (solo mensajes)
  emoteBoost: true,    // mensajes de puros emotes, más grandes
  faceCommands: "mod", // caritas por comando: "mod" (solo mods/streamer) o "all" (todo el chat)
  faceCooldownSec: 15, // cooldown entre caritas cuando faceCommands es "all"
  chatMascot: false,   // mostrar la carita también en solo-chat.html (útil para probar comandos)

  // Menciones y anuncios: resalta mensajes con estas palabras o que
  // mencionen al canal. Los anuncios de mods (/announce) salen como tarjeta.
  highlightMentions: true,
  highlightWords: [],   // ej. ["buenas", "hola"]

  // Comando !redes: muestra una tarjeta temporal con redes/horario.
  socialEnabled: true,
  socialCommand: "!redes",
  socialTitle: "redes de Kirisushi25",
  socialLines: ["twitch.tv/Kirisushi25"],
  socialDuration: 8000, // ms que queda visible la tarjeta
  socialModOnly: true,  // solo mods/streamer pueden dispararlo

  // Personalización sin tocar código (la futura pantalla de edición
  // va a escribir estos mismos valores). Vacío = estilo actual.
  theme: {
    // colors: { ink: "#1b1310", cream: "#f6ead9", lav: "#cbb8dd", lavDim: "#9c8bb0", gold: "#e8c07d", blush: "#eda6a0", mint: "#9adcc0", red: "#e4635b", chatBg: "#1e1512", chatBg2: "#110c0a" },
    // fonts: { display: "Baloo 2", body: "Nunito" },   // familias de Google Fonts
  },
  avatar: "",    // ej. "assets/mi-avatar.png" (vacío = assets/avatar.png)
  facesDir: "",  // ej. "assets/mis-caras" (vacío = assets/faces; archivos: cheer.png, wink.png...)

  // true = fuerza el chat de ejemplo aunque haya canal configurado.
  demo: false,

  // Muestra el cartelito "vista previa" cuando el chat es de ejemplo.
  showPreviewTag: true,
};

// Copia inmutable de los valores por defecto: el panel la usa para
// guardar en config.local.js solo lo que cambiaste.
window.OVERLAY_DEFAULTS = JSON.parse(JSON.stringify(window.OVERLAY_CONFIG));

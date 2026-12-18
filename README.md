# Overlay de stream ♡

Overlay para OBS con chat de Twitch y un marco de cámara con las caritas de la
personita. Es una carpeta aparte, sin dependencias ni build: se abre como
fuente de navegador en OBS y listo.

Hay cuatro versiones que comparten la misma configuración y el mismo chat:
`index.html` (con el espacio para la webcam), `sin-cam.html`
(a pantalla completa, sin webcam), `solo-chat.html` (únicamente el chat) y
`solo-alertas.html` (únicamente la tarjeta de alertas). Las caritas están en
las dos primeras. Las alertas vienen integradas en `index.html` y
`sin-cam.html`; en `solo-chat.html` no aparecen, porque están pensadas para
usar `solo-chat` y `solo-alertas` como dos fuentes separadas y ubicar cada
una donde quieras. Y `monitor.html`, que no es una fuente de OBS sino la
vista de la streamer para una segunda pantalla.

![Vista previa del overlay](preview.png)

```
overlay/
├─ index.html          ← versión con webcam, lo que carga OBS
├─ sin-cam.html        ← versión sin webcam (pantalla completa)
├─ solo-chat.html      ← solo el chat en vivo, nada más
├─ solo-alertas.html   ← solo la tarjeta de alertas
├─ monitor.html        ← vista para la streamer (no va en OBS)
├─ configurar.html     ← panel visual para editar todo (no va en OBS)
├─ api/                ← funciones Vercel: webhook de follows + lectura
│  ├─ follow-webhook.js
│  ├─ follow-events.js
│  └─ _lib/            ← store (Redis) + tokens/suscripción Twitch
├─ vercel.json         ← cron diario de la suscripción EventSub
├─ overlay.css         ← estilos y colores
├─ overlay.js          ← chat de Twitch + cambio de caritas
├─ config.js           ← valores por defecto (se actualiza con el overlay)
├─ config.local.js     ← TUS ajustes personales (nunca se pisa)
├─ actualizar.bat      ← doble click: baja la última versión sin perder lo tuyo
├─ assets/
│  ├─ avatar.png
│  ├─ faces/*.png      ← cheer, smug, bored, nervous, wink, angry
│  └─ source-sheet.jpg ← hoja original (para regenerar)
└─ tools/make-faces.py ← recorta las caritas de la hoja
```

## Probar antes de configurar

Abrí `overlay/index.html` en el navegador. Si todavía no hay canal cargado,
entra en **modo vista previa** con mensajes de ejemplo.

Para verlo con un fondo de mentira y sin el cartel de vista previa:

```
overlay/index.html?bg=1&demo=1&tag=0
```

## Configurarlo

Editá `overlay/config.local.js` (tus ajustes personales), o usá el panel
`configurar.html`, que escribe ahí. Ese archivo se carga **después** de
`config.js` y pisa solo lo que tenga adentro; `config.js` son los valores por
defecto que se actualizan con el overlay.

```js
Object.assign((window.OVERLAY_CONFIG = window.OVERLAY_CONFIG || {}), {
  channel: "su_canal",   // sin @ y sin la URL
  name: "SU NOMBRE",
  camWidth: 690,         // mismo ancho que la cámara en OBS
  camHeight: 517,        // 4:3 ≈ 690x517 · 16:9 ≈ 690x388
});
```

Colores, fuentes, avatar y caritas se pueden cambiar sin tocar código,
con el panel visual en **`configurar.html`** o a mano: ver
**[PERSONALIZAR.md](PERSONALIZAR.md)**.

Si la cámara es 16:9, es más fácil dejar `camAspect: "16:9"` y olvidarse de la
altura.

## Actualizar el overlay (sin perder tus ajustes)

Doble click a **`actualizar.bat`** en la PC del OBS. El script:

1. Baja la última versión desde GitHub (`Kukax/kirisushi-overlay`).
2. Reemplaza **solo el código**: HTML, CSS, JS, panel, docs y scripts.
3. **Nunca toca** `config.local.js` (tus ajustes: canal, colores, voz, avatar
   subido, caritas y sonido subidos desde el panel).
4. **Conserva** `assets/piper` (Piper, su runtime, voces y muestras) y también
   el avatar, las caritas y los sonidos que hayas reemplazado a mano en
   `assets/`.
5. Las opciones nuevas de `config.js` quedan disponibles solas; lo que hayas
   personalizado sigue ganando.

La primera vez que lo ejecutes, si tu `config.js` tenía ajustes personales
(la forma anterior de configurar), los pasa solos a `config.local.js` y deja
una copia de respaldo en `assets/backup/`. En OBS, después de actualizar,
apagá y prendé el ojo de la fuente (o refrescala).

El panel `configurar.html` muestra la versión instalada y la compara con
GitHub: si hay una versión nueva, avisa con «ejecutá actualizar.bat» (también
hay un botón **Buscar actualización**).

No hace falta Git ni instalar nada: usa PowerShell (ya viene con Windows) e
internet. Si preferís trabajar con Git, podés clonar el repo público, pero
entonces acordate de conservar tu `config.local.js` en cada `git pull`.

## Ponerlo en OBS

1. En la escena: **Fuentes → + → Navegador**.
2. Archivo local → `overlay/index.html`.
   - También podés servir la carpeta y usar `http://localhost:8080`.
3. Ancho **1920**, alto **1080**.
4. Tildá *Apagar la fuente cuando no esté visible* y
   *Actualizar el navegador cuando la escena se active*.
5. Orden de fuentes: juego abajo, cámara en el medio, overlay arriba.
6. Ubicá la cámara justo detrás del marco: el centro del marco es transparente.
   Con la configuración por defecto, la cámara va a `x = 1174`, `y = 507`,
   `690x517` dentro de un lienzo de 1920x1080 (o sea, 56 px de margen derecho y
   abajo).

El fondo del overlay es transparente: no hace falta chroma key.

## Versión sin webcam

Para los streams a pantalla completa (sin cámara), usá `sin-cam.html` como
fuente de navegador en vez de `index.html`. Todo lo demás es igual: misma
configuración (`config.js` + `config.local.js`), mismo chat y mismas caritas
(`!cheer`, `!wink`, teclas 1-6...).
Simplemente no hay marco de cámara, así que el juego se ve entero por debajo.

![Vista previa del overlay sin webcam](preview-sin-cam.png)

- El chat sigue abajo a la izquierda.
- La personita con las caritas va suelta abajo a la derecha.
- El nombre del canal (el de `name` en `config.local.js`) va en una pastillita
  arriba a la derecha, con el puntito de "en vivo".

En OBS: orden de fuentes juego → overlay, y no agregues ninguna fuente de
cámara. `camWidth` / `camHeight` no aplican a esta versión.

## Versión solo chat

`solo-chat.html` es lo más minimalista de todo: únicamente la cajita del chat
en vivo abajo a la izquierda, sobre el juego a pantalla completa. Sin marco
de cámara, sin personita, sin nombre y sin decoraciones.

![Vista previa del overlay solo chat](preview-solo-chat.png)

El chat es el mismo de las otras versiones (colores, badges, emotes) y lee el
canal de tu `config.local.js`. Por defecto no hay carita, así que los comandos
`!cheer` / `!wink` no cambian nada visible. Si querés probarlos (o usarlos),
activá **"Mostrar la carita también en solo chat"** en el panel (o
`chatMascot: true` en `config.local.js`, o `?mascot=1` en la URL): aparece la
personita abajo a la derecha y los comandos y teclas funcionan igual que en
las otras versiones. Esta versión no muestra alertas: para eso está
`solo-alertas.html`, como fuente separada.

En OBS: **Fuentes → + → Navegador** → `overlay/solo-chat.html`, 1920x1080,
arriba del juego. Igual que las otras, el fondo es transparente.

## Versión solo alertas

`solo-alertas.html` muestra únicamente la tarjeta de alertas (subs, bits,
raids), sin chat y sin lienzo fijo: la fuente del navegador tiene su propio
tamaño y la tarjeta ocupa su esquina superior izquierda, para que la ubiques
donde quieras en OBS (moverla, escalarla con la transformación de la fuente).

![Vista previa del overlay solo alertas](preview-solo-alertas.png)

- En OBS: **Fuentes → + → Navegador** → `overlay/solo-alertas.html`, tamaño
  sugerido **720x220**. El fondo es transparente: fuera de los segundos que
  dura una alerta, la fuente no se ve.
- Pensada para combinarse con `solo-chat.html` como dos fuentes separadas:
  el chat en una esquina y las alertas en otra.
- **No la combines en la misma escena con `index.html` o `sin-cam.html`**,
  porque esas ya traen las alertas integradas y se verían dos veces.
- Mismas reglas que en las otras versiones: `alertMinBits`, `alertDuration`
  y el sonido (`alertSound` / `alertSoundFile`) se configuran en
  `config.local.js`.

## Vista de la streamer (`monitor.html`)

No es una fuente de OBS: es una página para abrir en el navegador en la
segunda pantalla (o una ventana siempre visible junto al juego) para que la
streamer vea el chat y las alertas mientras juega a pantalla completa.
El overlay del programa no le sirve para eso: queda detrás del juego.

![Vista de la streamer con una alerta de sub](preview-monitor.png)

- El chat ocupa toda la ventana y **nunca se atenúa**, aunque nadie escriba.
- Las alertas aparecen grandes arriba, **parpadeando** (pulso dorado), para
  que se noten sin mirar la pantalla directamente.
- Lee el mismo canal de `config.local.js` y muestra los mismos destacados.
  Para probarla con mensajes de ejemplo: `monitor.html?demo=1`.
- **Desde el celular**: el teléfono no puede abrir el archivo local de la
  PC. Serví la carpeta por la red local con `overlay/abrir-en-movil.bat`
  (doble click en la PC; si Windows pregunta por el firewall, aceptar en
  red privada). Muestra la URL `http://<IP-de-la-PC>:8080/monitor.html`
  para abrir en el navegador del teléfono, **con la misma Wi-Fi** y con la
  ventana del servidor abierta en la PC. Ojo: si se apaga la pantalla o se
  cambia de app, el navegador del teléfono puede congelar la conexión;
  mantenerla desbloqueada y cargando. Alternativa sin red local: subir la
  carpeta `overlay/` a cualquier hosting estático (Vercel, Netlify, GitHub
  Pages) y abrir esa URL — no hay secretos: el canal es público y el chat
  es anónimo. En la misma PC, abrir el archivo alcanza.
- **Como app en el celular (PWA)**: `monitor.html` es instalable. En
  Android, Chrome ofrece instalarla (menú ⋮ → *Instalar app*); en iPhone,
  *Compartir → Agregar a inicio*. Queda un ícono en la pantalla de inicio y
  abre a pantalla completa, sin barra del navegador. La página además pide
  **Wake Lock**: mantiene la pantalla despierta mientras la vista está
  abierta, y lo re-pide al volver de segundo plano. Limitaciones reales:
  si el teléfono se bloquea manualmente o se cambia de app, el navegador
  puede congelar la conexión igual (al volver, reconecta sola y puede
  haber perdido mensajes de ese momento), y la pantalla siempre encendida
  gasta batería. El service worker usa network-first, así que no sirve
  copias viejas: las fuentes de OBS comparten hosting sin riesgo de caché.

Alternativas sin esto: el proyector de la vista previa de OBS en el segundo
monitor (click derecho en la vista previa → proyector de ventana), la app de
Twitch en el teléfono, y el sonido de alerta cuando lo tengan (en OBS:
**Propiedades de audio avanzadas → Monitorear y salida** en la fuente del
navegador, para escucharla por los auriculares sin dejar de enviarla al
stream).

## Cambiar la carita

Aplica a `index.html` y `sin-cam.html` (y a `solo-chat.html` si activaste
`chatMascot`). La carita cambia sola y vuelve a la de siempre a los 12 segundos.

- **Teclas** con la ventana enfocada: `1` cheer, `2` smug, `3` bored,
  `4` nervous, `5` wink, `6` angry, `0` vuelve a la default.
- **Comandos en el chat** (solo ella y los mods):
  `!cheer` `!smug` `!bored` `!nervous` `!wink` `!angry` `!reset`
  o `!face wink`.

## Alertas de subs, bits y raids

En `index.html` y `sin-cam.html` la tarjeta viene integrada (arriba al
centro); en `solo-alertas.html` es una fuente separada que ubicás donde
quieras. `solo-chat.html` no muestra alertas. Estos eventos llegan por el
mismo IRC que ya usa el chat, así que no hace falta token ni cuenta nueva:

| Evento | Tarjeta | Carita |
| --- | --- | --- |
| Nuevo sub / sub con Prime | "¡nuevo sub!" + nombre | `wink` |
| Resub | "¡resub!" + meses acumulados | `cheer` |
| Sub regalado | quién regaló y a quién | `wink` |
| Bits (cheer) desde `alertMinBits` | monto + nombre + mensaje | `smug` |
| Raid | "¡raid!" + nombre + espectadores | `cheer` |
| Anuncio de mod (`/announce`) | "anuncio" + quién lo publicó + mensaje (color del anuncio) | `wink` |

![Vista previa de una alerta de bits y los destacados del chat](preview-alertas.png)

- Si llegan varias a la vez, se muestran en cola, una cada `alertDuration`
  ms (6 s por defecto). En las versiones con personita, el sticker también
  cambia a la carita de la alerta y vuelve solo a los 12 s.
- Un cheer de bits por debajo del mínimo igual se resalta en dorado en el
  chat, pero no dispara tarjeta.
- `alertSound: true` en `config.local.js` agrega un sonidito (WebAudio). En OBS a
  veces el navegador lo bloquea; si no suena, no pasa nada más.
- Para usar un sonido propio, dejá el archivo en `overlay/assets/sounds/`
  (ej. `alerta.mp3`) y poné `alertSoundFile: "assets/sounds/alerta.mp3"`.
- **Los follows** llegan por EventSub (webhook en Vercel → polling desde
  los overlays), no por el chat. El código ya está (`api/follow-*`); la
  activación con la cuenta del canal es paso a paso en
  **[EVENTSUB-SETUP.md](EVENTSUB-SETUP.md)**. Sin esa activación, no hay
  alertas de follows y el resto del overlay funciona igual.

Para ver una sin esperar un evento real (útil para ubicar la tarjeta de
`solo-alertas.html` en OBS), agregá `?alertatest=sub` (o `resub`, `gift`,
`raid`, `bits`, `follow`, `announce`, `redes`) a la URL de la fuente. Dispara
una sola vez al cargar. En el panel también podés elegir el tipo de alerta
en el selector al lado de **Probar alerta**.

En `config.local.js`: `alertMinBits` (100 por defecto; `0` apaga las alertas de
bits), `alertDuration`, `alertSound`.

## Chat inteligente

- **Auto-ocultado**: si nadie escribe por `chatIdleHide` ms (20 s por
  defecto), el panel se atenúa a opacidad 0.16 y vuelve con el próximo
  mensaje. `0` lo desactiva. Ojo: al arrancar el stream, si nadie escribió
  todavía, el panel también se va a ver atenuado a los 20 s.
- **Posición y tamaño** (desde el panel, tarjeta Chat): esquina (bl/br/tl/tr),
  ancho, alto máximo, tamaño de fuente y opacidad del fondo del chat
  (`chatCorner`, `chatWidth`, `chatMaxHeight`, `chatFontSize`, `chatOpacity`).
- **Encuesta del chat**: un mod escribe `!encuesta 30 ¿Pregunta? | Sí | No`
  y el chat vota con números; la tarjeta muestra el conteo y el resultado.
  `!cerrarencuesta` la cierra antes. Las caritas por comando se pueden
  abrir a todo el chat (`faceCommands: "all"`, con `faceCooldownSec`).
- **Destacados** en los mensajes, sin tocar nada:
  - dorado + chapita `100 bits` → mensajes con bits;
  - borde verde menta → mods y la propia streamer;
  - borde lavanda → subs/fundadores/VIP;
  - chapita `nuevo` → primer mensaje de alguien en el canal;
  - dorado suave → mensajes que mencionan al canal (`@canal` o el nombre) o
    contienen alguna palabra de `highlightWords`. Se puede apagar con
    `highlightMentions: false`.
- **Comando `!redes`**: un mod (o cualquiera si ponés `socialModOnly: false`)
  escribe `!redes` en el chat y aparece una tarjeta temporal con el título
  (`socialTitle`) y las líneas (`socialLines`, una por línea) configuradas en
  el panel, durante `socialDuration` ms. El comando se puede cambiar con
  `socialCommand` y apagar con `socialEnabled: false`.
- **Anuncios**: los `/announce` de mods de Twitch llegan como alerta destacada
  con el color que eligió el mod.

## Voz del chat (Piper local, gratis)

Con `ttsEnabled: true` en `config.local.js` (o el toggle del panel), la fuente de
OBS **lee el chat en voz alta** con Piper corriendo en la CPU de la misma
PC: lanzá `iniciar-piper.bat` y dejalo abierto durante el stream. Piper
necesita Python 3.12: si la PC ya lo tiene, el `.bat` crea un venv; si no,
lo descarga embebido en `assets/piper/runtime` (auto-bootstrap, primera vez
con internet) e instala `piper-tts` ahí. La voz `es_ES-davefx-medium` se
descarga sola la primera vez.
El público lo escucha en el stream y ella si pone **Monitorear y salida**
en la fuente; el monitor no habla nunca (un solo emisor, sin duplicados).

Para comparar voces: ejecutá `probar-voces.bat` (descarga y genera una muestra
por voz en `assets/piper/samples/`) y abrí `probar-voces.html`. Están todas las
voces en español de Piper: `es_ES-davefx-medium`, `es_ES-sharvard-medium`,
`es_ES-carlfm-x_low`, `es_ES-mls_9972-low`, `es_ES-mls_10246-low`,
`es_MX-ald-medium`, `es_MX-ald-x_low`, `es_MX-claude-high`,
`es_AR-daniela-high` y dos voces de la comunidad: `es_ES-alba-medium`
(femenina, España, Apache-2.0) y `es_MX-cortana-high` (México, alta; modelo
comunitario con licencia no indicada, no es la voz oficial de Microsoft).
La primera vez descarga ~700 MB; las voces quedan guardadas en
`assets/piper/`. En el panel
`configurar.html` podés escribir la voz elegida en **Voz de Piper**
(`ttsVoice` en `config.local.js`; vacío usa `es_ES-davefx-medium`): guardá en
`config.local.js` y reiniciá `iniciar-piper.bat` para que la tome. El panel
también muestra el estado de Piper y la voz que tiene cargada (`GET /health`).
Si preferís pasarla a mano, `iniciar-piper.bat --voice NOMBRE` pisa la config.

Seguridad y control: delay de ~3,5 s cancelable si un mod borra el mensaje
(`CLEARMSG`/`CLEARCHAT`), cola acotada, tope de caracteres, sin comandos
ni links ni emotes. En el panel podés cargar usuarios que no se leen
(`ttsBlockedUsers`) y palabras que bloquean el mensaje (`ttsBlockedWords`),
además de activar subtítulos en pantalla (`ttsSubtitles`).
Comandos de staff: `!ttsstop` / `!ttsstart` para frenar/reactivar al instante
y `!ttsskip` para saltar lo que se está leyendo. Cualquiera puede pedir que
no lo lean con `!tts off` y volver con `!tts on` (se recuerda en ese navegador).
La URL del servidor es `ttsUrl` en `config.local.js` (por defecto
`http://127.0.0.1:5000/tts`, solo esa PC).

## Opciones por URL

| Parámetro | Ejemplo | Qué hace |
| --- | --- | --- |
| `channel` | `?channel=sofiplays` | Canal de Twitch |
| `name` | `?name=SOFI` | Nombre de la plaquita |
| `face` | `?face=wink` | Carita inicial |
| `mascot` | `?mascot=1` | Muestra la carita en `solo-chat.html` |
| `demo` | `?demo=1` / `?demo=0` | Fuerza o apaga el chat de ejemplo |
| `bg` | `?bg=1` | Fondo de prueba (en OBS dejalo apagado) |
| `tag` | `?tag=0` | Oculta el cartel "vista previa" |
| `cam` | `?cam=16:9` | Proporción del marco |
| `camw` / `camh` | `?camw=800&camh=600` | Tamaño exacto del marco |
| `autoreturn` | `?autoreturn=8000` | Ms para volver a la carita default |
| `max` / `ttl` | `?max=8&ttl=60000` | Mensajes visibles / duración |
| `idle` | `?idle=0` | Ms sin mensajes para atenuar el chat (0 = nunca) |
| `alertbits` | `?alertbits=500` | Bits mínimos para alertar (0 = sin alertas de bits) |
| `alertdur` | `?alertdur=8000` | Duración de cada alerta en ms |
| `alertsound` | `?alertsound=1` | Sonidito en las alertas |
| `alertatest` | `?alertatest=sub` | Dispara una alerta de ejemplo al cargar (`sub`, `resub`, `gift`, `raid`, `bits`, `follow`, `announce`, `redes`) |
| `avatar` / `faces` | `?avatar=assets/x.png&faces=assets/caras` | Pisan las rutas configuradas para probar imágenes |
| `chatpos` | `?chatpos=tr` | Esquina del chat (`bl`, `br`, `tl`, `tr`) |
| `chatw` / `chath` / `chatfont` / `chatop` | `?chatw=520&chatop=60` | Ancho, alto máx., fuente y opacidad del fondo del chat |

## Cambiar los dibujos

Cuando tengas los PNG sueltos y transparentes, reemplazá los archivos de
`assets/faces/` manteniendo los nombres (`cheer.png`, `wink.png`, etc.). La
tarjeta recorta tipo `object-fit: cover`, así que cualquier tamaño sirve.

Para volver a recortar desde la hoja:

```powershell
python overlay/tools/make-faces.py overlay/assets/source-sheet.jpg
```

Necesita Python con Pillow (`pip install pillow`). Los recuadros están arriba
del script por si querés ajustarlos.

## Colores y medidas

Todo lo visual está en `overlay/overlay.css`, arriba de todo:

```css
:root {
  --ink: #1b1310;     /* marrón casi negro */
  --cream: #f6ead9;   /* crema de los marcos */
  --lav: #cbb8dd;     /* lavanda de las estrellas */
  ...
}
```

El chat mide 430 px de ancho y crece hasta 660 px de alto. El marco, el sticker
y la plaquita se acomodan solos si cambiás `camWidth` / `camHeight`.

## Cosas para tener en cuenta

- El chat se lee de forma anónima (no hace falta token ni cuenta). Es solo
  lectura: desde el overlay no se puede escribir.
- Emotes de Twitch (globales y del canal), BTTV (globales y del canal) y
  7TV del canal se ven como imagen, incluidos los animados. Los de FFZ
  todavía aparecen como texto.
- Necesita internet para las tipografías y los emotes; si falla, usa fuentes
  del sistema.
- Sí incluye alertas de subs/bits/raids y chat inteligente (ver arriba).
  Todavía no incluye metas ni pantallas de "empiezo en un rato". Se pueden
  agregar como otra fuente o como otra escena.

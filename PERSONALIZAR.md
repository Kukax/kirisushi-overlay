# Personalizar el overlay ♡

Todo lo visual se puede cambiar sin tocar la lógica. Arquitectura actual:
**OBS abre los archivos locales de la PC** (el stream no depende de
internet) y **Vercel solo sirve el monitor** para otro dispositivo.
`config.js` trae los valores **por defecto** (se actualiza con el overlay);
tus ajustes personales van en **`config.local.js`**, que se carga después
y solo pisa lo que tengas ahí. Ese archivo se conserva al ejecutar
`actualizar.bat` (ver [README.md](README.md#actualizar-el-overlay-sin-perder-tus-ajustes)).
Para que el monitor de Vercel coincida, subí también tu `config.local.js`
al repo/deploy.

## Colores y fuentes — `overlay/config.local.js`

```js
Object.assign((window.OVERLAY_CONFIG = window.OVERLAY_CONFIG || {}), {
  theme: {
    colors: { ink: "#1b1310", cream: "#f6ead9", lav: "#cbb8dd", lavDim: "#9c8bb0", gold: "#e8c07d", blush: "#eda6a0", mint: "#9adcc0", red: "#e4635b", chatBg: "#1e1512", chatBg2: "#110c0a" },
    fonts: { display: "Baloo 2", body: "Nunito" },
  },
});
```

- Dejá solo las claves que quieras cambiar; el resto queda como está y las
  opciones nuevas de `config.js` llegan solas con cada actualización.
- `chatBg` / `chatBg2`: fondo de la ventana de chat (degradé arriba/abajo;
  en el panel son los pickers "Fondo chat (arriba/abajo)").
- `fonts`: nombres de familias de Google Fonts (con pesos 600/700/800). La
  fuente de títulos es `display` (chat, plaquita, alertas) y la de texto es
  `body`. Se cargan solas desde Google Fonts.
- Los colores también viven como variables en `overlay/overlay.css` (`:root`),
  por si querés tocar sombras/espaciados más finos. Lo de `config.local.js`
  gana sobre el CSS porque se aplica en runtime.

## Imágenes — reemplazar archivos

| Qué | Archivo | Recomendado |
| --- | --- | --- |
| Foto del chat | `assets/avatar.png` | Cuadrada, 256px o más |
| Caritas (6) | `assets/faces/{cheer,smug,bored,nervous,wink,angry}.png` | Vertical 520x650, cualquier PNG sirve (`object-fit: cover`) |
| Ícono de la app/monitor | `assets/icons/*` | Se regeneran desde el avatar: 192, 512, maskable 512, apple-touch 180 |
| Sonido de alerta | `assets/sounds/alerta.mp3` | MP3 corto; activar con `alertSoundFile` en `config.local.js` |

- Para usar **otras carpetas/nombres** sin renombrar: `avatar: "assets/mi-avatar.png"` y
  `facesDir: "assets/mis-caras"` en `config.local.js` (los archivos de caras deben
  llamarse `cheer.png`, `wink.png`, etc.).
- Para recortar caritas nuevas desde una hoja nueva:
  `python overlay/tools/make-faces.py ruta/a/la-hoja.jpg` (ajustar los
  recuadros `FACES`/`AVATAR_BOX` en el script).

## Nombre y canal

`channel` y `name` en `config.local.js` (la plaquita, la píldora, el pie del
chat y el título de la pestaña salen de ahí).

## Panel visual (`configurar.html`)

Abrí `configurar.html` (en Vercel: `/configurar.html`) para editar todo con
formularios, sin tocar archivos: canal/nombre, marco, carita inicial,
colores (con temas predefinidos), fuentes, avatar y caritas subidas,
alertas (bits mínimos, duración, sonido de alerta y volumen, con botón
para escucharlo y selector para probar cualquier alerta: sub, resub, gift,
raid, bits, follow, anuncio o `!redes`), chat (esquina, ancho, alto, fuente,
opacidad de fondo, atenuación, chat minimal, emotes grandes, encuesta y
caritas para todos), menciones/anuncios/`!redes`, y voz del chat con Piper
local en la PC del OBS (voz, subtítulos, usuarios y palabras bloqueadas,
estado de Piper). También muestra la versión instalada y avisa si hay una
nueva en GitHub. La vista previa muestra las 5 vistas (con cámara,
sin cámara, solo chat, solo alertas, monitor) y se actualiza sola al editar.

Cómo llega lo editado al overlay del stream (sin backend):

1. **`config.local.js` en la PC (principal):** en Chrome/Edge de la PC, el
   panel puede escribir el archivo directo: *Vincular config.local.js* una
   sola vez (File System Access API) y después *Guardar en config.local.js*
   tras cada cambio — o dejar tildado *Guardado automático*, que escribe el
   archivo ~1 s después del último cambio (igual hay que refrescar la fuente
   en OBS para verlo). Sin esa API (otro navegador o el celular):
   *Descargar config.local.js* → reemplazar el de la carpeta `overlay` local.
   En OBS, apagar y prender el ojo de la fuente (o refrescarla). La fuente
   sigue siendo el archivo local, no hace falta tocar su URL. `config.js`
   (valores por defecto) se reemplaza al ejecutar `actualizar.bat`; lo tuyo
   vive en `config.local.js` y no se pisa. Ese mismo `config.local.js` subido
   al repo hace que Vercel (el monitor del teléfono) quede con los mismos
   cambios al redeployar.
2. **Enlace `file://` con `#cfg=` (rápido, sin bajar archivos):** si en el
   panel completás "Ruta local en la PC del OBS", los botones copian URLs
   `file:///...#cfg=...` con la configuración incrustada. Pegala en
   *Propiedades → URL* de la fuente de navegador. Cada cambio nuevo exige
   copiar de nuevo. (Sin ruta local, los botones copian el enlace HTTPS de
   Vercel, que también sirve como fuente, pero ese no es el esquema actual.)
3. **Guardar en este navegador:** guarda en el `localStorage` de ese
   navegador/perfil. Solo afecta a overlays abiertos **en el mismo
   navegador** (ej. el monitor en la misma PC o el mismo teléfono). OBS
   tiene su propio perfil y otro dispositivo el suyo: ninguno de los dos
   ve el `localStorage` del otro.
4. **Exportar/Importar JSON:** para mover los ajustes entre dispositivos.

Las imágenes y el sonido subidos viajan dentro de la configuración
exportada/enlazada; si son grandes, el enlace se hace largo. Para el
hosting permanente conviene reemplazar los archivos en `assets/` y poner
las rutas (`avatar`, `facesDir`, `alertSoundFile`).

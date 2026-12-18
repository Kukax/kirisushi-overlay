# Alertas de follows vía EventSub — setup paso a paso

Los follows no llegan por el chat de Twitch, así que van por **EventSub**
(el sistema oficial de eventos): Twitch manda un webhook firmado a una
función en Vercel, la función guarda el evento en Redis (Upstash) y los
overlays lo muestran haciendo polling cada ~4 segundos.

```
seguir el canal ──▶ Twitch ──POST firmado──▶ /api/follow-webhook (Vercel)
                                                  │
                                                  ▼
                                       Upstash Redis (últimos 50)
                                                  │
              OBS local / monitor Vercel ──polling──▶ /api/follow-events
```

El código ya está en esta carpeta (`api/follow-webhook.js`,
`api/follow-events.js`, `api/_lib/`, `vercel.json` con cron diario).
Lo que sigue es la activación, una sola vez.

---

## Paso 1 — Crear la app en Twitch (ella, en su navegador)

1. Entrar a <https://dev.twitch.tv/console/apps> con la cuenta del canal.
2. **Register Your Application**:
   - Name: algo único, ej. `Kirisushi Monitor Follows`
   - OAuth Redirect URL: `http://localhost:8765/callback` (exacto)
   - Category: *Application Integration*
3. Crear y copiar el **Client ID** y el **Client Secret**.
   ⚠️ El secret es secreto de verdad: va solo a las variables de entorno de
   Vercel (Paso 5). No se pega en chats, repos ni capturas.

## Paso 2 — Autorización y refresh token (una sola vez, ella aprueba)

1. Abrir esta URL en el navegador (reemplazar `TU_CLIENT_ID`):

   ```
   https://id.twitch.tv/oauth2/authorize?response_type=code&client_id=TU_CLIENT_ID&redirect_uri=http://localhost:8765/callback&scope=moderator:read:followers&force_verify=true
   ```

2. Inicia sesión con la cuenta del canal y aprueba. El navegador redirige a
   `http://localhost:8765/callback?code=XXXX` — esa página no carga (es
   normal): copiar el valor de `code=` de la barra de direcciones.
   El código vence en minutos, así que el paso siguiente va enseguida.
3. En una terminal de la PC (PowerShell), intercambiar el código:

   ```powershell
   curl.exe -X POST https://id.twitch.tv/oauth2/token `
     -H "Content-Type: application/x-www-form-urlencoded" `
     -d "client_id=TU_CLIENT_ID" `
     -d "client_secret=TU_CLIENT_SECRET" `
     -d "code=EL_CODIGO_DEL_PASO_ANTERIOR" `
     -d "grant_type=authorization_code" `
     -d "redirect_uri=http://localhost:8765/callback"
   ```

4. La respuesta trae `access_token` (dura ~4 h, se descarta) y
   `refresh_token` (**ese es el tesoro**: va a las env vars de Vercel).
   Con el refresh, el servidor renueva el access solo para siempre (hasta
   que ella revoque el acceso desde Twitch).

## Paso 3 — ID numérico del canal

Con el access token del paso anterior (mientras dure):

```powershell
curl.exe -H "Client-Id: TU_CLIENT_ID" -H "Authorization: Bearer TU_ACCESS_TOKEN" `
  "https://api.twitch.tv/helix/users?login=kirisushi25"
```

`data[0].id` es el **BROADCASTER_ID** (y también el **MODERATOR_ID**: ella
es su propia moderadora para este permiso). Es un número público, no es
secreto.

## Paso 4 — Upstash Redis (gratis)

1. Crear cuenta en <https://upstash.com> y una base Redis (tier free).
2. En la base creada → **REST API**: copiar la URL y el token.
   Son secretos: van a Vercel, no al repo.

## Paso 5 — Variables de entorno en Vercel

Proyecto Vercel (el de la carpeta `overlay`) → Settings → Environment
Variables (Production). Generar los dos secretos localmente (no pegarlos
en ningún chat):

| Variable | Valor | Secreta |
| --- | --- | --- |
| `TWITCH_CLIENT_ID` | del Paso 1 | no |
| `TWITCH_CLIENT_SECRET` | del Paso 1 | ✅ |
| `TWITCH_REFRESH_TOKEN` | del Paso 2 (bootstrap inicial) | ✅ |
| `BROADCASTER_ID` | del Paso 3 | no |
| `MODERATOR_ID` | el mismo del Paso 3 | no |
| `EVENTSUB_SECRET` | inventado, 32+ caracteres | ✅ |
| `UPSTASH_REDIS_REST_URL` | del Paso 4 | ✅ |
| `UPSTASH_REDIS_REST_TOKEN` | del Paso 4 | ✅ |
| `CRON_SECRET` | inventado, 32+ caracteres | ✅ |

El servidor guarda los tokens rotados en Redis (`twitch:*`); después del
primer refresh, el de Redis manda sobre el de la variable.

## Paso 6 — Deploy y activar la suscripción

1. Deployar la carpeta `overlay` (con `api/` y `vercel.json` incluidos).
   Si las variables se cargaron después, redeployar.
2. Desde una terminal, activar/verificar la suscripción:

   ```powershell
   curl.exe -H "Authorization: Bearer TU_CRON_SECRET" `
     "https://TU-PROYECTO.vercel.app/api/follow-events?ensure=1"
   ```

   Respuesta esperada: `{ "ok": true, "result": { "created": true, ... } }`
   (o `"exists": true` si ya estaba). Twitch manda el challenge al instante
   y la función lo responde: la suscripción queda `enabled`.
3. El cron de Vercel (`vercel.json`, diario 06:00 UTC) repite este chequeo
   y mantiene la suscripción viva.

## Paso 7 — Overlay local y monitor

- **OBS (archivos locales)**: en el `overlay/config.local.js` de la PC:
  `followAlerts: true` y
  `followEventsUrl: "https://TU-PROYECTO.vercel.app/api/follow-events"`.
  Apagar/prender el ojo de la fuente. (En el panel `configurar.html` estos
  dos campos están en la tarjeta de alertas.)
- **Monitor en Vercel**: con `followEventsUrl` vacío usa la ruta relativa
  del mismo dominio — anda sin tocar nada.
- Las primeras lecturas marcan lo existente como "visto": no salta una
  ráfaga de follows viejos al abrir el stream.

## Paso 8 — Probar

Una cuenta amiga (o una secundaria) sigue el canal — si ya lo seguía, que
deje de seguir y vuelva a seguir. La alerta de follow debería aparecer en
~4 s en OBS y en el monitor. Si no aparece: logs de la función
`follow-webhook` en Vercel muestran si llegó algo.

## Problemas frecuentes

| Síntoma | Causa probable | Arreglo |
| --- | --- | --- |
| Suscripción queda `webhook_callback_verification_pending` | El endpoint no responde el challenge | Revisar logs; `EVENTSUB_SECRET` debe coincidir con el de la suscripción |
| `401 Invalid signature` | Secreto distinto entre Vercel y la suscripción creada | Borrar la suscripción en el dashboard de EventSub y volver a activar (Paso 6) con el secreto correcto |
| `invalid_grant` al refrescar | Refresh token revocado/expirado | Repetir Paso 2 y actualizar `TWITCH_REFRESH_TOKEN`; borrar las claves `twitch:*` en Upstash |
| No llegan follows | Suscripción revocada (endpoint caído mucho tiempo) | Re-ejecutar el Paso 6 |
| Alertas viejas al abrir | Semilla ya se marca sola; si se repite, borrar `overlay-follow-seen-v1` del navegador | — |

## Seguridad

- Nunca commitear `.env` ni pegar secretos en el repo, chats o capturas.
- Si un secreto se filtra: rotarlo en Twitch (nuevo client secret) o en
  Vercel y redeployar.
- El endpoint de lectura (`/api/follow-events`) es público a propósito
  (solo lectura, últimos 50 follows: nombres de usuario que ya son
  públicos en el canal).

# Sonidos de alertas

Cuando tengas el sonido de la alerta, dejá el archivo acá adentro, por ejemplo:

```
overlay/assets/sounds/alerta.mp3
```

Y en `overlay/config.local.js` activá:

```js
alertSound: true,
alertSoundFile: "assets/sounds/alerta.mp3",
```

- Formato recomendado: **MP3** (el más compatible con OBS). También andan OGG/WAV.
- Si `alertSoundFile` queda vacío, suena el beep sintético actual (WebAudio).
- Si el nombre del archivo es otro, se cambia la ruta en `config.local.js` y nada más.

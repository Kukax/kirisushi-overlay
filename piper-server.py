"""Servidor local de Piper TTS para el overlay de stream.

Carga la voz una sola vez en memoria y sintetiza cada frase en WAV.
Lo reproduce la fuente de navegador de OBS (misma PC), así que basta
con escucharlo en 127.0.0.1:5000.

Instalación (una vez, en la PC del OBS):
    pip install piper-tts

Uso:
    python piper-server.py [--voice es_ES-davefx-medium] [--model RUTA]
                           [--host 127.0.0.1] [--port 5000]

Si no se pasa --voice, lee ttsVoice de config.local.js (o, si está vacío,
de config.js) y, si tampoco hay, usa es_ES-davefx-medium. Así la voz que
elegís en el panel configurar.html se aplica al reiniciar iniciar-piper.bat.

Si el modelo no está, se descarga solo desde HuggingFace (rhasspy/piper-voices)
a assets/piper/. Voces en español: es_ES-davefx-medium (default),
es_ES-sharvard-medium, es_ES-carlfm-x_low, es_ES-mls_9972-low,
es_ES-mls_10246-low, es_MX-ald-medium, es_MX-ald-x_low, es_MX-claude-high
y es_AR-daniela-high. Además, de la comunidad: es_ES-alba-medium (femenina)
y es_MX-cortana-high. Para escucharlas todas: probar-voces.bat.

Endpoints:
    POST /tts    {"text": "...", "length_scale": 1.0, "noise_scale": 0.667, "noise_w": 0.8}
                 -> audio/wav
    GET  /health -> {"ok": true, "voice": "...", "sample_rate": 22050}
"""

import argparse
import io
import json
import os
import re
import threading
import urllib.request
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_VOICE = "es_ES-davefx-medium"

# Voces comunitarias de Piper que no viven en rhasspy/piper-voices.
# Se guardan localmente con el nombre de voz elegido, igual que las oficiales.
VOICE_SOURCES = {
    "es_ES-alba-medium": {
        "onnx": "https://huggingface.co/Dancenteno/voz-alba-piper/resolve/main/es_ES-alba-mejor_mos-medium.onnx",
        "json": "https://huggingface.co/Dancenteno/voz-alba-piper/resolve/main/es_ES-alba-mejor_mos-medium.onnx.json",
    },
    "es_MX-cortana-high": {
        "onnx": "https://huggingface.co/fox3000foxy/piper-voices-collection/resolve/main/HirCoir--Piper-TTS-Spanish/es_MX-cortana-19669-epoch-high.onnx.onnx",
        "json": "https://huggingface.co/fox3000foxy/piper-voices-collection/resolve/main/HirCoir--Piper-TTS-Spanish/es_MX-cortana-19669-epoch-high.onnx.onnx.json",
    },
}


def default_model_path(voice_name):
    folder = os.path.join(BASE_DIR, "assets", "piper")
    os.makedirs(folder, exist_ok=True)
    return os.path.join(folder, f"{voice_name}.onnx")


def read_config_voice():
    """Lee ttsVoice de config.local.js y, si no está, de config.js.
    No ejecuta JavaScript: solo busca la propiedad en el texto."""
    for name in ("config.local.js", "config.js"):
        path = os.path.join(BASE_DIR, name)
        try:
            with open(path, "r", encoding="utf-8-sig") as handle:
                text = handle.read()
        except OSError:
            continue
        for match in re.finditer(r'\bttsVoice\s*:\s*["\']([^"\']+)["\']', text):
            value = match.group(1).strip()
            if value:
                return value
    return ""


def ensure_model(model_path, voice_name):
    if os.path.exists(model_path) and os.path.exists(model_path + ".json"):
        return
    sources = VOICE_SOURCES.get(voice_name)
    if sources:
        files = ((".onnx", model_path, sources["onnx"]), (".onnx.json", model_path + ".json", sources["json"]))
    else:
        match = re.match(r"^([a-z]{2})_([A-Z]{2})-([a-z0-9_]+)-([a-z0-9_]+)$", voice_name)
        if not match:
            raise SystemExit(
                f"Nombre de voz inválido: {voice_name!r}. "
                "Formato esperado: es_ES-davefx-medium (idioma_REGION-orador-calidad), "
                "o pasá --model con la ruta a tu .onnx."
            )
        lang, region, speaker, quality = match.groups()
        base = (
            "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
            f"{lang}/{lang}_{region}/{speaker}/{quality}/{voice_name}"
        )
        files = ((".onnx", model_path, base + ".onnx"), (".onnx.json", model_path + ".json", base + ".onnx.json"))
    for suffix, dest, url in files:
        if os.path.exists(dest):
            continue
        print(f"Descargando voz ({suffix}) desde {url} ...", flush=True)
        urllib.request.urlretrieve(url, dest)
    print(f"Voz lista: {model_path}", flush=True)


class PiperEngine:
    def __init__(self, model_path):
        try:
            from piper_tts import PiperVoice, SynthesisConfig
        except ImportError:
            from piper import PiperVoice, SynthesisConfig  # versiones viejas

        self.SynthesisConfig = SynthesisConfig
        self.voice = PiperVoice.load(model_path)
        self.lock = threading.Lock()
        self.sample_rate = getattr(self.voice.config, "sample_rate", 22050)

    def synthesize(self, text, length_scale=1.0, noise_scale=0.667, noise_w=0.8):
        buf = io.BytesIO()
        with self.lock, wave.open(buf, "wb") as wav:
            try:
                cfg = self.SynthesisConfig(
                    length_scale=float(length_scale),
                    noise_scale=float(noise_scale),
                    noise_w=float(noise_w),
                )
                self.voice.synthesize_wav(text, wav, syn_config=cfg)
            except TypeError:
                self.voice.synthesize_wav(text, wav)
        return buf.getvalue()


class Handler(BaseHTTPRequestHandler):
    engine = None
    voice_name = DEFAULT_VOICE

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/health", "/"):
            self._json(
                200,
                {
                    "ok": True,
                    "voice": self.voice_name,
                    "sample_rate": getattr(self.engine, "sample_rate", None),
                },
            )
            return
        self._json(404, {"error": "not found"})

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in ("/tts", "/"):
            self._json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception as exc:
            self._json(400, {"error": f"JSON inválido: {exc}"})
            return

        text = str(payload.get("text") or "").strip()[:1000]
        if not text:
            self._json(400, {"error": "falta text"})
            return

        def clamp(value, default, low, high):
            try:
                return min(high, max(low, float(value)))
            except (TypeError, ValueError):
                return default

        try:
            wav_bytes = self.engine.synthesize(
                text,
                length_scale=clamp(payload.get("length_scale"), 1.0, 0.5, 2.0),
                noise_scale=clamp(payload.get("noise_scale"), 0.667, 0.0, 2.0),
                noise_w=clamp(payload.get("noise_w"), 0.8, 0.0, 2.0),
            )
        except Exception as exc:
            self._json(500, {"error": f"error de síntesis: {exc}"})
            return

        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav_bytes)))
        self.end_headers()
        self.wfile.write(wav_bytes)


def main():
    parser = argparse.ArgumentParser(description="Servidor local de Piper TTS para el overlay")
    parser.add_argument(
        "--voice",
        default=None,
        help="voz a usar (si se omite, lee ttsVoice de config.local.js / config.js)",
    )
    parser.add_argument("--model", default=None, help="ruta a un .onnx (saltea la descarga)")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5000)
    args = parser.parse_args()

    voice = args.voice or read_config_voice() or DEFAULT_VOICE
    model_path = args.model or default_model_path(voice)
    ensure_model(model_path, voice)

    try:
        engine = PiperEngine(model_path)
    except ImportError:
        raise SystemExit(
            "No está instalado piper-tts. Instalalo una vez con:\n"
            "    pip install piper-tts"
        )

    Handler.engine = engine
    Handler.voice_name = voice
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"Piper TTS listo en http://{args.host}:{args.port}/tts (voz: {voice})", flush=True)
    print("Dejá esta ventana abierta mientras streamea. Ctrl+C para detener.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")


if __name__ == "__main__":
    main()

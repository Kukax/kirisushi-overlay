"""Genera muestras de audio de voces de Piper para compararlas.

Para cada voz: descarga el modelo si falta (a assets/piper/), lo carga,
sintetiza la frase de prueba y guarda assets/piper/samples/<voz>.wav.
Después se escuchan todas en probar-voces.html.

Uso:
    python generar-muestras-voces.py [voz1 voz2 ...]
    python generar-muestras-voces.py --models-dir OTRA_CARPETA

Requiere: pip install piper-tts
"""

import argparse
import gc
import os
import re
import urllib.request
import wave

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_VOICES = [
    "es_ES-davefx-medium",       # España, media
    "es_ES-sharvard-medium",     # España, media (2 hablantes)
    "es_ES-carlfm-x_low",        # España, rápida/baja
    "es_ES-mls_9972-low",        # España, baja
    "es_ES-mls_10246-low",       # España, baja
    "es_MX-ald-medium",          # México, media
    "es_MX-ald-x_low",           # México, rápida/baja
    "es_MX-claude-high",         # México, alta (más pesada)
    "es_AR-daniela-high",        # Argentina, alta (más pesada)
]
SAMPLE_TEXT = "Hola, soy Kirisushi25. Este es el chat de mi canal."


def ensure_model(models_dir, voice_name):
    model_path = os.path.join(models_dir, f"{voice_name}.onnx")
    if os.path.exists(model_path) and os.path.exists(model_path + ".json"):
        return model_path
    match = re.match(r"^([a-z]{2})_([A-Z]{2})-([a-z0-9_]+)-([a-z0-9_]+)$", voice_name)
    if not match:
        raise SystemExit(f"Nombre de voz inválido: {voice_name!r} (formato: es_ES-davefx-medium)")
    lang, region, speaker, quality = match.groups()
    base = (
        "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
        f"{lang}/{lang}_{region}/{speaker}/{quality}/{voice_name}"
    )
    os.makedirs(models_dir, exist_ok=True)
    for suffix, dest in ((".onnx", model_path), (".onnx.json", model_path + ".json")):
        if not os.path.exists(dest):
            print(f"Descargando {voice_name}{suffix} ...", flush=True)
            urllib.request.urlretrieve(base + suffix, dest)
    return model_path


def load_piper():
    try:
        from piper_tts import PiperVoice
    except ImportError:
        from piper import PiperVoice

    return PiperVoice


def main():
    parser = argparse.ArgumentParser(description="Genera muestras de voces de Piper")
    parser.add_argument("voices", nargs="*", default=DEFAULT_VOICES, help="voces a probar")
    parser.add_argument("--models-dir", default=os.path.join(BASE_DIR, "assets", "piper"))
    parser.add_argument("--out-dir", default=os.path.join(BASE_DIR, "assets", "piper", "samples"))
    parser.add_argument("--text", default=SAMPLE_TEXT)
    args = parser.parse_args()

    try:
        PiperVoice = load_piper()
    except ImportError:
        raise SystemExit("Falta piper-tts. Instalalo una vez con:\n    pip install piper-tts")

    os.makedirs(args.out_dir, exist_ok=True)
    for voice_name in args.voices:
        model_path = ensure_model(args.models_dir, voice_name)
        out_path = os.path.join(args.out_dir, f"{voice_name}.wav")
        print(f"Sintetizando {voice_name} ...", flush=True)
        voice = PiperVoice.load(model_path)
        with wave.open(out_path, "wb") as wav:
            voice.synthesize_wav(args.text, wav)
        del voice
        gc.collect()
        with wave.open(out_path) as wav:
            seconds = wav.getnframes() / wav.getframerate()
        print(f"  OK -> {out_path} ({seconds:.1f} s)")

    print("Listo. Abrí probar-voces.html para escucharlas.")


if __name__ == "__main__":
    main()

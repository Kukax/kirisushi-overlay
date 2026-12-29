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
    "es_ES-alba-medium",         # España, femenina (comunidad, Apache-2.0)
    "es_MX-cortana-high",        # México, alta (comunidad)
]

# Voces comunitarias que no viven en rhasspy/piper-voices.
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
SAMPLE_TEXT = "Hola, soy Kirisushi25. Este es el chat de mi canal."


def ensure_model(models_dir, voice_name):
    model_path = os.path.join(models_dir, f"{voice_name}.onnx")
    if os.path.exists(model_path) and os.path.exists(model_path + ".json"):
        return model_path
    sources = VOICE_SOURCES.get(voice_name)
    if sources:
        files = ((".onnx", model_path, sources["onnx"]), (".onnx.json", model_path + ".json", sources["json"]))
    else:
        match = re.match(r"^([a-z]{2})_([A-Z]{2})-([a-z0-9_]+)-([a-z0-9_]+)$", voice_name)
        if not match:
            raise SystemExit(f"Nombre de voz inválido: {voice_name!r} (formato: es_ES-davefx-medium)")
        lang, region, speaker, quality = match.groups()
        base = (
            "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
            f"{lang}/{lang}_{region}/{speaker}/{quality}/{voice_name}"
        )
        files = ((".onnx", model_path, base + ".onnx"), (".onnx.json", model_path + ".json", base + ".onnx.json"))
    os.makedirs(models_dir, exist_ok=True)
    for suffix, dest, url in files:
        if not os.path.exists(dest):
            print(f"Descargando {voice_name}{suffix} ...", flush=True)
            # Se baja a .part y se renombra al final: si se corta, no queda
            # un archivo a medias que después parezca válido.
            part = dest + ".part"
            try:
                urllib.request.urlretrieve(url, part)
                os.replace(part, dest)
            finally:
                if os.path.exists(part):
                    os.remove(part)
    return model_path


def remove_model(model_path):
    for path in (model_path, model_path + ".json"):
        try:
            os.remove(path)
        except OSError:
            pass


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
    ok, failed = [], []
    for voice_name in args.voices:
        out_path = os.path.join(args.out_dir, f"{voice_name}.wav")
        done = False
        for attempt in (1, 2):
            model_path = os.path.join(args.models_dir, f"{voice_name}.onnx")
            try:
                model_path = ensure_model(args.models_dir, voice_name)
                print(f"Sintetizando {voice_name} ...", flush=True)
                voice = PiperVoice.load(model_path)
                with wave.open(out_path, "wb") as wav:
                    voice.synthesize_wav(args.text, wav)
                del voice
                gc.collect()
                with wave.open(out_path) as wav:
                    seconds = wav.getnframes() / wav.getframerate()
                print(f"  OK -> {out_path} ({seconds:.1f} s)")
                done = True
                break
            except SystemExit:
                raise
            except Exception as exc:  # una voz rota no corta las demás
                print(f"  Falló {voice_name} (intento {attempt}): {exc}", flush=True)
                # Modelo posiblemente corrupto: se borra y se baja de nuevo una vez.
                remove_model(model_path)
                gc.collect()
        (ok if done else failed).append(voice_name)

    print()
    print(f"Muestras listas: {len(ok)} de {len(args.voices)}.")
    if failed:
        print("No se pudieron generar: " + ", ".join(failed))
        print("(Revisá internet y volvé a ejecutar probar-voces.bat: solo descarga las que faltan.)")
    if not ok:
        raise SystemExit(1)
    print("Abrí probar-voces.html para escucharlas.")


if __name__ == "__main__":
    main()

"""Deploy the PrepNest speech service on Modal (CPU only, Starter plan).

    modal run modal_app.py::prepare_models   # once: download Whisper small, convert BanglaASR (about 5-10 min)
    modal deploy modal_app.py                 # prints the URL: https://<workspace>--prepnest-stt.modal.run

speech-service/deploy_modal.ipynb runs both from Colab. Models and the TTS cache live in the Modal Volume
"prepnest-speech", so the service image stays small (no torch) and a cold start only loads files.

Settings (Modal docs, checked Dec 13 2026: modal.com/docs/guide/resources, /webhook-timeouts, /volumes):
  cpu=(2.0, 2.0)   2 physical cores (4 vCPU threads), request = limit so the cost per second is fixed
  memory 4096 MiB  both int8 models take about 1 GB
  scaledown 300 s  a container stays up 5 minutes after the last request, then scales to zero
  max 2 containers caps the cost if many people answer at once
Web requests over 150 s get a 303 redirect to a result URL; the backend's httpx client follows it.
"""
import modal

APP_NAME = "prepnest-stt"
DATA = "/data"
volume = modal.Volume.from_name("prepnest-speech", create_if_missing=True)
# Optional bearer token for /transcribe. The deploy notebook creates this secret (STT_TOKEN may be empty).
secret = modal.Secret.from_name("prepnest-stt")

service_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("fastapi>=0.115", "python-multipart>=0.0.9", "faster-whisper>=1.0", "numpy", "edge-tts>=7.0")
    .env({
        "EN_MODEL": f"{DATA}/models/whisper-small",
        "BN_MODEL_DIR": f"{DATA}/models/banglaasr-ct2",
        "TTS_CACHE_DIR": f"{DATA}/tts-cache",
        "CPU_THREADS": "4",
    })
    .add_local_python_source("server", "stt", "tts")
)

convert_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch", index_url="https://download.pytorch.org/whl/cpu")
    .pip_install("transformers>=4.44,<5", "ctranslate2>=4.4", "faster-whisper>=1.0")
    .add_local_python_source("convert_bn")
)

app = modal.App(APP_NAME)


@app.function(image=convert_image, volumes={DATA: volume}, cpu=2.0, memory=8192, timeout=1800)
def prepare_models(force: bool = False) -> dict:
    """Put both models in the Volume. Safe to run again: existing models are kept unless force=True."""
    import os

    import convert_bn
    from faster_whisper import download_model

    en_dir, bn_dir = f"{DATA}/models/whisper-small", f"{DATA}/models/banglaasr-ct2"
    if force or not os.path.exists(f"{en_dir}/model.bin"):
        download_model("small", output_dir=en_dir)
    if force or not os.path.exists(f"{bn_dir}/model.bin"):
        convert_bn.main(bn_dir)
    volume.commit()
    sizes = {d: sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) // 2**20 for d in (en_dir, bn_dir)}
    print("models ready (MiB):", sizes)
    return sizes


@app.function(
    image=service_image,
    volumes={DATA: volume},
    secrets=[secret],
    cpu=(2.0, 2.0),
    memory=4096,
    scaledown_window=300,
    max_containers=2,
    timeout=600,
)
@modal.concurrent(max_inputs=8)  # TTS and /health are served while a transcription runs
@modal.asgi_app(label=APP_NAME)
def web():
    import os
    import time

    import server
    import stt

    os.makedirs(os.environ["TTS_CACHE_DIR"], exist_ok=True)
    started = time.time()
    stt.get_en_model()
    stt.get_bn_model()
    server._loaded.update(en=True, bn=True)
    print(f"[speech] models loaded in {time.time() - started:.1f}s", flush=True)
    return server.app

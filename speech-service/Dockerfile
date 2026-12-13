# PrepNest speech service. Built and run by Hugging Face Spaces (Docker SDK, free CPU Basic: 2 vCPU, 16 GB).

# ---- stage 1: convert BanglaASR to CTranslate2 (torch + transformers stay in this stage only)
FROM python:3.11-slim AS convert
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir "transformers>=4.44,<5" "ctranslate2>=4.4"
COPY convert_bn.py .
RUN python convert_bn.py /models/banglaasr-ct2

# ---- stage 2: the service
FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

# Spaces run the container as user 1000.
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH HF_HOME=/home/user/.cache/huggingface \
    BN_MODEL_DIR=/home/user/models/banglaasr-ct2 TTS_CACHE_DIR=/home/user/tts-cache PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt
COPY --from=convert --chown=user /models/banglaasr-ct2 /home/user/models/banglaasr-ct2

# Download the English model at build time too, so a cold start loads from disk.
COPY --chown=user stt.py .
RUN python -c "import stt; stt.get_en_model(); stt.get_bn_model(); print('models ready')"

COPY --chown=user . .
EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]

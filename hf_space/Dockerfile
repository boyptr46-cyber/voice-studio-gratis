FROM python:3.11-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    SEED_VC_DIR=/app/seed-vc \
    HF_HOME=/tmp/hf_cache \
    PORT=7860

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg git curl build-essential \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Clone Seed-VC
RUN git clone --depth 1 https://github.com/Plachtaa/seed-vc.git /app/seed-vc

# Install PyTorch CPU + Seed-VC & FastAPI dependencies
RUN pip install --no-cache-dir torch torchaudio --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir \
      munch pyyaml einops descript-audio-codec librosa soundfile scipy pydub \
      huggingface-hub transformers accelerate hydra-core python-dotenv \
      fastapi uvicorn python-multipart edge-tts gTTS

COPY worker.py /app/worker.py

EXPOSE 7860

CMD ["uvicorn", "worker:app", "--host", "0.0.0.0", "--port", "7860"]

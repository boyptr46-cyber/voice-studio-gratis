"""
AI Voice Cloning Worker (100% Gratis / Open-Source, Python 3.12 & Bahasa Indonesia Ready)
Menggunakan Edge-TTS / gTTS (Bahasa Indonesia fasih) + ffmpeg + Coqui FreeVC24 (mengubah warna suara menjadi suara Anda).
"""
import os
import subprocess
import tempfile
import edge_tts
from gtts import gTTS
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import FileResponse, JSONResponse
import torch
from TTS.api import TTS

app = FastAPI(title="Free AI Voice Worker (Indonesian + FreeVC24)")

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
vc_model = None


def get_vc():
    global vc_model
    if vc_model is None:
        vc_model = TTS("voice_conversion_models/multilingual/vctk/freevc24").to(DEVICE)
    return vc_model


def to_clean_wav(src_path: str, dst_path: str):
    subprocess.run(
        ["ffmpeg", "-y", "-i", src_path, "-ar", "24000", "-ac", "1", dst_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


@app.get("/health")
def health():
    return {"status": "ok", "device": DEVICE, "model": "freevc24+gtts"}


@app.post("/narrate")
async def narrate(
    text: str = Form(...),
    language: str = Form("id"),
    speaker_wav: UploadFile = File(...),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".audio") as ref_raw:
        ref_raw.write(await speaker_wav.read())
        ref_raw_path = ref_raw.name

    ref_wav_path = tempfile.mktemp(suffix=".wav")
    src_mp3 = tempfile.mktemp(suffix=".mp3")
    src_wav = tempfile.mktemp(suffix=".wav")
    out_path = tempfile.mktemp(suffix=".wav")

    try:
        # Pastikan rekaman mic Android (webm/ogg/wav) diubah ke WAV 24kHz mono yang bersih
        to_clean_wav(ref_raw_path, ref_wav_path)

        # 1. Buat ucapan Bahasa Indonesia yang fasih (Edge-TTS, fallback ke gTTS jika IP Colab diblokir)
        try:
            voice = "id-ID-ArdiNeural" if language == "id" else "en-US-AndrewNeural"
            communicate = edge_tts.Communicate(text.strip(), voice)
            await communicate.save(src_mp3)
        except Exception:
            tts_g = gTTS(text=text.strip(), lang=language if language else "id")
            tts_g.save(src_mp3)

        to_clean_wav(src_mp3, src_wav)

        # 2. Konversi warna suara ke suara rekaman pengguna (FreeVC24)
        model = get_vc()
        model.voice_conversion_to_file(
            source_wav=src_wav,
            target_wav=ref_wav_path,
            file_path=out_path,
        )
        return FileResponse(out_path, media_type="audio/wav", filename="ai_narration.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_raw_path, ref_wav_path, src_mp3, src_wav):
            if os.path.exists(p):
                os.remove(p)


@app.post("/cover")
async def cover(
    song: UploadFile = File(...),
    speaker_wav: UploadFile = File(...),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".audio") as ref_raw:
        ref_raw.write(await speaker_wav.read())
        ref_raw_path = ref_raw.name

    with tempfile.NamedTemporaryFile(delete=False, suffix=".audio") as song_raw:
        song_raw.write(await song.read())
        song_raw_path = song_raw.name

    ref_wav_path = tempfile.mktemp(suffix=".wav")
    song_wav_path = tempfile.mktemp(suffix=".wav")
    out_path = tempfile.mktemp(suffix=".wav")

    try:
        to_clean_wav(ref_raw_path, ref_wav_path)
        to_clean_wav(song_raw_path, song_wav_path)

        model = get_vc()
        model.voice_conversion_to_file(
            source_wav=song_wav_path,
            target_wav=ref_wav_path,
            file_path=out_path,
        )
        return FileResponse(out_path, media_type="audio/wav", filename="ai_cover.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_raw_path, song_raw_path, ref_wav_path, song_wav_path):
            if os.path.exists(p):
                os.remove(p)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

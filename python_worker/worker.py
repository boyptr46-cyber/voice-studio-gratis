"""
AI Voice Cloning Worker (100% Gratis / Open-Source, Python 3.12 & Bahasa Indonesia Ready)
Menggunakan Edge-TTS (Bahasa Indonesia fasih) + Coqui FreeVC24 (mengubah warna suara menjadi suara Anda).
"""
import os
import tempfile
import edge_tts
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


@app.get("/health")
def health():
    return {"status": "ok", "device": DEVICE, "model": "freevc24+edge-tts"}


@app.post("/narrate")
async def narrate(
    text: str = Form(...),
    language: str = Form("id"),
    speaker_wav: UploadFile = File(...),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as ref_tmp:
        ref_tmp.write(await speaker_wav.read())
        ref_path = ref_tmp.name

    src_mp3 = tempfile.mktemp(suffix=".mp3")
    out_path = tempfile.mktemp(suffix=".wav")
    try:
        # 1. Buat ucapan Bahasa Indonesia yang fasih dengan Edge-TTS
        voice = "id-ID-ArdiNeural" if language == "id" else "en-US-AndrewNeural"
        communicate = edge_tts.Communicate(text.strip(), voice)
        await communicate.save(src_mp3)

        # 2. Konversi warna suara ke suara rekaman pengguna (FreeVC24)
        model = get_vc()
        model.voice_conversion_to_file(
            source_wav=src_mp3,
            target_wav=ref_path,
            file_path=out_path,
        )
        return FileResponse(out_path, media_type="audio/wav", filename="ai_narration.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_path, src_mp3):
            if os.path.exists(p):
                os.remove(p)


@app.post("/cover")
async def cover(
    song: UploadFile = File(...),
    speaker_wav: UploadFile = File(...),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as ref_tmp:
        ref_tmp.write(await speaker_wav.read())
        ref_path = ref_tmp.name

    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as song_tmp:
        song_tmp.write(await song.read())
        song_path = song_tmp.name

    out_path = tempfile.mktemp(suffix=".wav")
    try:
        model = get_vc()
        model.voice_conversion_to_file(
            source_wav=song_path,
            target_wav=ref_path,
            file_path=out_path,
        )
        return FileResponse(out_path, media_type="audio/wav", filename="ai_cover.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_path, song_path):
            if os.path.exists(p):
                os.remove(p)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

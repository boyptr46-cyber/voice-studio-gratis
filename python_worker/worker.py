"""
AI Voice Cloning Worker (100% Gratis / Open-Source)
Jalankan di PC ber-GPU atau Google Colab gratis, lalu hubungkan ke Node.js via AI_WORKER_URL.
"""
import os
import tempfile
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import FileResponse, JSONResponse
import torch
from TTS.api import TTS

app = FastAPI(title="Free AI Voice Worker (XTTS-v2)")

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
tts_model = None


def get_tts():
    global tts_model
    if tts_model is None:
        tts_model = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(DEVICE)
    return tts_model


@app.get("/health")
def health():
    return {"status": "ok", "device": DEVICE, "model": "xtts_v2"}


@app.post("/narrate")
async def narrate(
    text: str = Form(...),
    language: str = Form("id"),
    speaker_wav: UploadFile = File(...),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as ref_tmp:
        ref_tmp.write(await speaker_wav.read())
        ref_path = ref_tmp.name

    out_path = tempfile.mktemp(suffix=".wav")
    try:
        model = get_tts()
        model.tts_to_file(
            text=text,
            speaker_wav=ref_path,
            language=language,
            file_path=out_path,
        )
        return FileResponse(out_path, media_type="audio/wav", filename="ai_narration.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        if os.path.exists(ref_path):
            os.remove(ref_path)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

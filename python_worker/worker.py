"""
AI Voice Cloning Worker (100% Gratis / Open-Source — Seed-VC + Edge-TTS/gTTS)
Menggunakan Seed-VC untuk konversi suara zero-shot berakurasi tinggi (speech & singing).
"""
import glob
import os
import shutil
import subprocess
import tempfile
import edge_tts
from gtts import gTTS
from fastapi import FastAPI, File, Form, UploadFile
from fastapi.responses import FileResponse, JSONResponse
import torch

app = FastAPI(title="Free AI Voice Worker (Seed-VC + Indonesian TTS)")

DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
SEED_VC_DIR = os.environ.get("SEED_VC_DIR", "/content/seed-vc")


def patch_seed_vc_compat():
    bigvgan_path = os.path.join(SEED_VC_DIR, "modules", "bigvgan", "bigvgan.py")
    if not os.path.exists(bigvgan_path):
        return
    with open(bigvgan_path, "r", encoding="utf-8") as f:
        src = f.read()
    patched = src.replace("proxies: Optional[Dict],", "proxies: Optional[Dict] = None,")
    patched = patched.replace("resume_download: bool,", "resume_download: bool = False,")
    patched = patched.replace("proxies=proxies,\n", "")
    patched = patched.replace("resume_download=resume_download,\n", "")
    if patched != src:
        with open(bigvgan_path, "w", encoding="utf-8") as f:
            f.write(patched)


patch_seed_vc_compat()


def to_clean_wav(src_path: str, dst_path: str):
    subprocess.run(
        ["ffmpeg", "-y", "-i", src_path, "-ar", "24000", "-ac", "1", dst_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def run_seed_vc(
    source_wav: str,
    target_wav: str,
    out_dir: str,
    singing: bool = False,
    length_adjust: float = 1.0,
    semi_tone_shift: int = 0,
) -> str:
    fp16_flag = "True" if DEVICE == "cuda" else "False"
    cmd = [
        "python3",
        os.path.join(SEED_VC_DIR, "inference.py"),
        "--source", source_wav,
        "--target", target_wav,
        "--output", out_dir,
        "--diffusion-steps", "25" if not singing else "35",
        "--length-adjust", f"{length_adjust:.2f}",
        "--inference-cfg-rate", "0.7",
        "--f0-condition", "True" if singing else "False",
        "--auto-f0-adjust", "False" if singing else "True",
        "--semi-tone-shift", str(semi_tone_shift),
        "--fp16", fp16_flag,
    ]
    res = subprocess.run(cmd, cwd=SEED_VC_DIR, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr[-800:] or res.stdout[-800:] or "Seed-VC gagal dijalankan")

    wavs = glob.glob(os.path.join(out_dir, "*.wav"))
    if not wavs:
        raise RuntimeError("Output WAV dari Seed-VC tidak ditemukan.")
    return wavs[0]


@app.get("/health")
def health():
    return {
        "status": "ok",
        "device": DEVICE,
        "model": "seed-vc",
        "seedVcReady": os.path.exists(os.path.join(SEED_VC_DIR, "inference.py")),
    }


@app.post("/narrate")
async def narrate(
    text: str = Form(...),
    language: str = Form("id"),
    rate: float = Form(1.0),
    pitch: float = Form(1.0),
    speaker_wav: UploadFile = File(...),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".audio") as ref_raw:
        ref_raw.write(await speaker_wav.read())
        ref_raw_path = ref_raw.name

    ref_wav_path = tempfile.mktemp(suffix=".wav")
    src_mp3 = tempfile.mktemp(suffix=".mp3")
    src_wav = tempfile.mktemp(suffix=".wav")
    out_dir = tempfile.mkdtemp(prefix="seedvc_out_")

    try:
        to_clean_wav(ref_raw_path, ref_wav_path)

        # 1. Buat ucapan Bahasa Indonesia yang fasih (Edge-TTS, fallback ke gTTS)
        try:
            voice = "id-ID-ArdiNeural" if language == "id" else "en-US-AndrewNeural"
            communicate = edge_tts.Communicate(text.strip(), voice)
            await communicate.save(src_mp3)
        except Exception:
            tts_g = gTTS(text=text.strip(), lang=language if language else "id")
            tts_g.save(src_mp3)

        to_clean_wav(src_mp3, src_wav)

        # 2. Konversi warna & karakter suara menggunakan Seed-VC
        safe_rate = max(0.6, min(1.5, float(rate)))
        length_adjust = round(1.0 / safe_rate, 2)
        semi_tone_shift = int(round((float(pitch) - 1.0) * 10))
        out_wav = run_seed_vc(
            src_wav,
            ref_wav_path,
            out_dir,
            singing=False,
            length_adjust=length_adjust,
            semi_tone_shift=semi_tone_shift,
        )
        final_copy = tempfile.mktemp(suffix=".wav")
        shutil.copyfile(out_wav, final_copy)
        return FileResponse(final_copy, media_type="audio/wav", filename="ai_narration_seedvc.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_raw_path, ref_wav_path, src_mp3, src_wav):
            if os.path.exists(p):
                os.remove(p)
        shutil.rmtree(out_dir, ignore_errors=True)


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
    out_dir = tempfile.mkdtemp(prefix="seedvc_cover_")

    try:
        to_clean_wav(ref_raw_path, ref_wav_path)
        to_clean_wav(song_raw_path, song_wav_path)

        out_wav = run_seed_vc(song_wav_path, ref_wav_path, out_dir, singing=True)
        final_copy = tempfile.mktemp(suffix=".wav")
        shutil.copyfile(out_wav, final_copy)
        return FileResponse(final_copy, media_type="audio/wav", filename="ai_cover_seedvc.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_raw_path, song_raw_path, ref_wav_path, song_wav_path):
            if os.path.exists(p):
                os.remove(p)
        shutil.rmtree(out_dir, ignore_errors=True)


@app.post("/sts")
async def sts(
    audio: UploadFile = File(...),
    speaker_wav: UploadFile = File(...),
    pitch: float = Form(1.0),
):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".audio") as ref_raw:
        ref_raw.write(await speaker_wav.read())
        ref_raw_path = ref_raw.name

    with tempfile.NamedTemporaryFile(delete=False, suffix=".audio") as src_raw:
        src_raw.write(await audio.read())
        src_raw_path = src_raw.name

    ref_wav_path = tempfile.mktemp(suffix=".wav")
    src_wav_path = tempfile.mktemp(suffix=".wav")
    out_dir = tempfile.mkdtemp(prefix="seedvc_sts_")

    try:
        to_clean_wav(ref_raw_path, ref_wav_path)
        to_clean_wav(src_raw_path, src_wav_path)

        semi_tone_shift = int(round((float(pitch) - 1.0) * 10))
        out_wav = run_seed_vc(
            src_wav_path,
            ref_wav_path,
            out_dir,
            singing=False,
            length_adjust=1.0,
            semi_tone_shift=semi_tone_shift,
        )
        final_copy = tempfile.mktemp(suffix=".wav")
        shutil.copyfile(out_wav, final_copy)
        return FileResponse(final_copy, media_type="audio/wav", filename="ai_sts_seedvc.wav")
    except Exception as exc:
        return JSONResponse(status_code=500, content={"error": str(exc)})
    finally:
        for p in (ref_raw_path, src_raw_path, ref_wav_path, src_wav_path):
            if os.path.exists(p):
                os.remove(p)
        shutil.rmtree(out_dir, ignore_errors=True)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

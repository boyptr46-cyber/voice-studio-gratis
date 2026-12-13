---
title: Clone Voice by Tenzu Worker
emoji: 🎙️
colorFrom: blue
colorTo: purple
sdk: docker
app_port: 7860
---

# 🎙️ Clone Voice by Tenzu — Permanent AI Worker (Hugging Face Spaces)

Folder ini digunakan agar AI Worker (**Seed-VC**) berjalan **permanen & gratis** di Hugging Face Spaces tanpa perlu membuka Google Colab lagi.

## Cara Pasang (Sekali Saja — Gratis)
1. Daftar/login gratis di **[huggingface.co](https://huggingface.co)**.
2. Klik **New Space** (`huggingface.co/new-space`):
   - **Space name:** `tenzu-voice-worker`
   - **SDK:** pilih **Docker** (template **Blank**)
   - **Hardware:** pilih **CPU basic (Free)**
   - **Visibility:** **Public**
3. Di dalam Space yang baru dibuat, buka tab **Files → Add file → Upload files**, lalu unggah 2 file dari folder `hf_space/` di repo GitHub Anda:
   - `Dockerfile`
   - `worker.py`
4. Tunggu ~3–5 menit hingga status Space berubah menjadi **Running** (hijau).
5. Salin **Direct URL** Space Anda (formatnya: `https://<username>-tenzu-voice-worker.hf.space`).
6. Buka dashboard **Render.com** → layanan `voice-studio-gratis` → menu **Environment** → tambahkan:
   - **Key:** `AI_WORKER_URL`
   - **Value:** `https://<username>-tenzu-voice-worker.hf.space`
   - Klik **Save, rebuild, and deploy**.

Selesai! Aplikasi **Clone Voice by Tenzu** di HP Anda akan selalu otomatis **`Worker ✅`** tanpa perlu buka Google Colab lagi.

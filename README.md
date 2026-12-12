# Voice & Music Studio (Versi Gratis — Node.js)

Studio buatan berbasis **Node.js (Express)** + **Web Audio API** yang bisa langsung digunakan **100% gratis** tanpa API berbayar.

## Fitur Utama
1. **Rekam & Profil Suara** — Rekam langsung dari mikrofon, unggah audio, atau buat sampel demo. Sistem menganalisis estimasi pitch (Hz) dan karakter vokal lalu menyimpannya di server Node.js.
2. **Pembaca Narasi (TTS)** — Membacakan teks narasi secara gratis di browser (dengan penyesuaian pitch dari profil suara), serta siap terhubung ke **AI Voice Cloning Worker (XTTS-v2)** gratis.
3. **Studio Musik & Mixer** — Menggabungkan vokal rekaman dengan **Beat Generator bawaan gratis** (Lo-Fi, Pop, Synthwave) atau file musik MP3/WAV, lengkap dengan kontrol volume, pitch, studio reverb, dan **Export ke WAV**.

## Cara Menjalankan
```bash
npm install
npm start
```
Lalu buka `http://localhost:3456` di browser.

## Opsional: Mengaktifkan AI Voice Cloning Asli (Gratis via XTTS-v2)
Jika Anda memiliki PC dengan GPU NVIDIA atau menggunakan **Google Colab gratis**:
1. Install dependensi di `python_worker/requirements.txt`.
2. Jalankan `python python_worker/worker.py` (berjalan di port `8000`).
3. Salin `.env.example` menjadi `.env` dan isi `AI_WORKER_URL=http://127.0.0.1:8000` (atau URL ngrok/cloudflared dari Colab).
4. Restart server Node.js.

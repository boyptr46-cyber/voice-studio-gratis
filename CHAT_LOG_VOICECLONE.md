# Chat Log — Clone Voice by Tenzu (`voice-studio-gratis`)

- **Repositori GitHub:** https://github.com/boyptr46-cyber/voice-studio-gratis (`main`)
- **Folder Google Drive Terkait:** https://drive.google.com/drive/folders/1wKxWV2YC8h2xpQhBR81A8L3X4jr6ZWWT?usp=drive_link
- **Aturan Otomatis:** Setiap perubahan fitur/perbaikan pada proyek ini otomatis dicatat ke `CHAT_LOG_VOICECLONE.md` dan langsung di-push ke `origin main`.

---

## Ringkasan Progres & Fitur Utama (12 – 17 Desember 2026)

### 1. Arsitektur & Penyimpanan Permanen
- **Server Lokal (Node.js / Express):** Berjalan di `http://localhost:3456` (Android via **Termux** + **Termux:Boot** di `~/.termux/boot/start-tenzu.sh`, serta Windows PC via **`RUN.bat`**).
- **Penyimpanan Data Aman di Luar Git:** Semua profil suara, hasil export, preview, API key, dan pengaturan disimpan di `~/.tenzu-voice-data` (Windows: `%USERPROFILE%\.tenzu-voice-data`), sehingga aman saat `git pull` atau clone ulang.
- **Branding & Tema:** Header **"Selamat Datang di Clone Voice by Tenzu"** dengan indikator live `Server ✅/❌`, `Fish ✅`, `Worker ✅/❌`, `Drive ✅/❌`, serta 5 tema tersimpan (`Midnight`, `Cyber`, `Sunset`, `Emerald`, `Light`).
- **Render.com & HF Spaces:** Dihentikan karena pengguna menjalankan aplikasi secara pribadi lokal di Termux HP Android dan PC Windows.

### 2. Tab & Fitur Aplikasi
1. **🎙️ Tab 1 — Rekam Suara (`profiles`)**
   - Rekam langsung dari mic (dengan waveform live), upload audio, deteksi estimasi pitch (Hz), serta tombol `📋 Paste` & `🗑️ Bersihkan` pada naskah bacaan.
2. **📖 Tab 2 — Pembaca Narasi (`narrator`)**
   - Mendukung naskah panjang hingga puluhan ribu kata (*auto-chunking* otomatis).
   - **Bahasa Naskah Otomatis (`ID / English US`):** Fungsi `detectFishLanguage` di `server.js` otomatis mendeteksi Bahasa Indonesia (`id`) atau English (`en`) — bisa juga pilih manual (`🌐 Otomatis`, `🇮🇩 ID`, `🇺🇸 EN`).
   - **1-Klik Bagi Otomatis ke Multi-Adegan (`✂️ Bagi Otomatis ke Multi-Adegan`):** Memecah naskah panjang rapi per paragraf/kalimat (~320 kata/bagian) langsung ke Tab 3 Multi-Adegan.
   - **Alur Preview → Fix & Simpan:** Mendengarkan hasil sebelum disimpan ke daftar export.
   - **Tampilan Bersih:** Dropdown `Suara Neural Gratis` & `Suara Sistem HP/PC (Browser)` dilipat ke dalam menu `⚙️ Opsi Suara Gratis / Browser` agar tidak membingungkan saat memakai Fish Audio.
3. **🎬 Tab 3 — Multi-Adegan (`scenes`)**
   - Tiap adegan menghasilkan file audio terpisah tanpa memotong manual.
   - **Pengaturan Global + `🔄 Update All Adegan`:** Ubah **Mesin Suara** (`Fish Audio`, `Colab AI`, `Neural Gratis Otomatis`, `Ardi ID`, `Gadis ID`, `Guy US`, `Jenny US`) & **Profil Suara** untuk semua adegan sekaligus tanpa klik satu per satu.
   - **Sinkronisasi Google Drive:** Ambil `scenes.json` dari Drive, **Auto-Upload**, dan tombol **`☁️ Upload Semua ke Drive`**.
4. **🎭 Tab 4 — Speech-to-Speech / Voice Changer Multi-Adegan (`sts`)**
   - 3 mode: **🐟 Fish Audio STS** (bypass ASR berbayar bila teks tersedia dari Drive `scenes.json` + auto-fallback `s2.1-pro-free`), **🤖 AI Voice Conversion (Colab Seed-VC `/sts`)**, dan **🎛️ Efek Lokal Gratis** (Web Audio DSP instan di HP: Berat, Tinggi, Radio, Horor, Robot, Chipmunk, Custom).
   - **Pengaturan Global + `🔄 Update All Adegan` + `☁️ Upload Semua ke Drive`**, upload banyak file audio/video sekaligus, atau ambil media langsung dari Google Drive.
5. **🎵 Tab 5 — Studio Musik (`music`)**
   - Beat synthesizer bawaan (Lo-Fi, Pop, Synthwave) / upload instrumental + mixer vokal + export WAV + AI Cover via Colab Worker.

### 3. Integrasi Mesin AI & Google Drive Sync
- **Fish Audio API (`s3-pro-free` Rp 0 + fallback `s2.1-pro-free`):**
  - Membuat model suara clone otomatis via `POST https://api.fish.audio/model` dan menyimpan `fishVoiceId` di `profiles.json`.
  - API key disimpan lokal di `~/.tenzu-voice-data/settings.json` (tidak pernah di-commit ke GitHub).
- **Google Colab Worker (`python_worker/Colab_Voice_Worker.ipynb` & `worker.py`):**
  - Menggunakan **Seed-VC** dengan auto-patch kompatibilitas `BigVGAN` (`huggingface_hub >= 1.0`) serta tombol hijau 1-tap `http://localhost:3456/?worker=...` untuk auto-connect ke Termux tanpa copy-paste URL.
- **Google Drive Sync (`google_apps_script/DriveSyncBridge.gs`):**
  - Mendukung **Folder Judul + Sub-Folder bertingkat hingga 3 level** (contoh: `video / Video YouTube / How 1 Ship Carries 24,000 Containers`, sekaligus `Episode 2`, `Episode 3`, `Episode 4`).
  - Dropdown sub-folder di Tab 3 & Tab 4 muncul otomatis saat folder yang dipilih memiliki sub-folder.

### 4. Launcher PC Windows & Tombol Update GitHub Langsung di Aplikasi
- **`RUN.bat` & `UPDATE.bat`:**
  - Klik 2x `RUN.bat` di Windows PC otomatis cek Node.js, clone jika belum ada, **auto-sync & self-update dari GitHub**, `npm install`, menyalakan server, dan langsung membuka `http://localhost:3456` di browser.
- **Tombol `🔄 Update GitHub` Langsung di Header Aplikasi (17 Des 2026):**
  - Endpoint `GET /api/system/version` & `POST /api/system/update` di `server.js` (otomatis `git fetch origin main` + `git reset --hard origin/main` + `npm install` bila `package.json` berubah).
  - Tombol **`🔄 Update GitHub`** di header kanan atas (`index.html` & `app.js`): 1 klik langsung tarik update terbaru dari GitHub dan reload tampilan tanpa buka terminal/Termux (aman karena semua data suara & pengaturan ada di `~/.tenzu-voice-data`).

---

## Riwayat Commit Terbaru
- `17 Des 2026` — `Add 1-click Update GitHub button in app header (/api/system/update)`
- `da022f2` — `docs: add CHAT_LOG_VOICECLONE.md with full Clone Voice by Tenzu summary`
- `ca61463` — `docs: add CHAT_LOG.md summary for Episode 4 and Fish Audio automation`
- `798f21b` — `Add global Mesin Suara / Profil Suara, Update All Adegan, and Upload Semua ke Drive in Tab 3 & Tab 4`
- `9854df4` — `Add Auto/ID/EN language support for Fish Audio, cleaner Tab 2 UI, and 1-click auto-split to Multi-Adegan`
- `aaf78c5` — `Support nested Google Drive folders (judul & sub-folder) in DriveSyncBridge and UI`
- `590f146` — `Fix Tab 3 Buat Semua Adegan button conflicting with Tab 4 .scene-card elements`
- `ebfd8a8` — `Fix RUN.bat and UPDATE.bat auto-update using git fetch + reset --hard origin/main`
- `5fc47b7` — `Bypass paid Fish ASR when transcript text is loaded from Drive scenes.json and add s2.1-pro-free fallback`
- `da675c1` — `Upgrade Tab 4 Voice Changer to Multi-Adegan and add Google Drive Sync`
- `547a799` — `Add automatic GitHub sync and self-update on every RUN.bat launch`
- `ec23ed0` — `Add Tab 4 Speech-to-Speech / Voice Changer (Local DSP, Fish Audio STS, and Colab Seed-VC STS)`

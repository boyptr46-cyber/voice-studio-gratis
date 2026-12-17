# CHAT_LOG_YOUTUBE.md — Log Produksi & Otomatisasi Channel YouTube (`The Supply Line`)

> **Auto-Sync Target:**
> - **GitHub Repo:** `boyptr46-cyber/voice-studio-gratis` (`origin main`)
> - **Google Drive Log Folder:** `LOG SCRIPT ANTIGRAFITY` (`https://drive.google.com/drive/folders/1wKxWV2YC8h2xpQhBR81A8L3X4jr6ZWWT`)
> - **Aturan:** Setiap ada perubahan/produksi video baru, file `CHAT_LOG_YOUTUBE.md` ini otomatis diperbarui, di-push ke `origin main`, dan di-update ke folder Google Drive `LOG SCRIPT ANTIGRAFITY`.

---

## 1. Profil Channel & Strategi Monetisasi
* **Nama Channel:** `The Supply Line`
* **Handle:** `@thesupplylinedoc`
* **Channel ID:** `UCJOdXtmphqgVcvQmPgJCPNg`
* **Niche Utama:** Global Logistics, Hidden Supply Chains & Mega Engineering (Target penonton Tier 1: AS, Inggris, Kanada, Australia — Bahasa Inggris)
* **Estimasi RPM Target:** `$10 – $16+` (target minimal `$5.000/bulan` melalui long-form 12–25 menit)
* **Kategori YouTube:** `Science & Technology` (Category ID `28`) | **Bahasa:** `English (en)` | **Audiens:** `Not Made for Kids`
* **Jam Upload Optimal:** `19.00 – 22.00 WIB` (07.00–10.00 pagi AS Timur / siang Eropa)
* **Strategi Promo:** 100% organik dulu (tidak menggunakan YouTube Promote/iklan murah agar retensi, geografi Tier 1, dan 4.000 jam tayang publik tetap murni).
* **Strategi Shorts:** Opsional — jika dibuat, hanya sebagai trailer vertikal 45–55 detik (9:16) yang wajib dihubungkan via fitur *Related Video* ke video panjangnya.

---

## 2. Infrastruktur Otomatisasi (1 Perintah End-to-End)
1. **Voice Clone Otomatis (Fish Audio API):**
   * Model terlatih: **`Suara Saya`** (`reference_id: a6608bde39ae462394702d55a5e8b961`)
   * Model engine: `s2.1-pro-free` (gratis via API, 192 kbps MP3)
   * Sampel suara asli pengguna: `video/voice_1797133006864_0r5m0.wav`
2. **YouTube Data API v3 Auto-Uploader:**
   * Terhubung penuh via OAuth2 (resumable upload 16 MB/chunk) ke channel `The Supply Line`.
   * Mengisi otomatis: Video 1080p MP4, Judul, Deskripsi, Chapters, 3 Hashtag, Tags, Kategori `28`, Bahasa `en`, `Not Made for Kids`, dan Custom Thumbnail (`thumbnails.set`).
   * Status upload awal: `Private` (tinggal 1 klik di YouTube Studio HP untuk *Schedule / Public*).
3. **Struktur Google Drive (`Drive Saya/video/Video YouTube/`):**
   * Root `Video YouTube` ID: `15QnPUZ0JpQZG-TIvVulxQYBPBVKu8Ua8`
   * `00_Branding_Channel` ID: `1uuOwp1jIBq30HsuEVtTquo5a7UvaLqUl` (berisi `Logo_The_Supply_Line_800x800.png`, `Banner_The_Supply_Line_2560x1440.png`, `Banner_Clean_2560x1440.png`, `00_Deskripsi_dan_Setting_Channel.md`, dan `Test_Voice_Suara_Saya_FishAudio.mp3`)
   * Penamaan folder per video langsung mengikuti **judul video** (tanpa prefix `Episode 1`).

---

## 3. Catatan Aturan Produksi & Upgrade Kualitas
* **Standar Audio & Visual (Mulai Video #3 ke atas):**
  * **BGM Multi-Mood (4 babak):** Intro tegang/thriller + *ticking clock* → investigasi ritmis (*tech pulse*) → klimaks penyelamatan dramatis → penutup epik.
  * **Cinematic SFX:** *Sub-bass boom* di tiap Chapter Card & *whoosh* transisi.
  * **Pacing Visual Cepat:** Pergantian shot tiap **4–6 detik**, menggabungkan footage asli 1080p (Public Domain / CC-BY), foto dokumenter HD dengan gerak *Ken Burns* + *lower-third* editorial, dan animasi Motion Graphic 1080p.
  * **Durasi Padat:** 12–15 menit penuh drama/konflik nyata agar retensi tinggi.
* **Protokol Host & Lip-Sync (Jika Disertakan):**
  * Foto host tersedia di Drive (`01_host_hook.jpg`, `03_host_studio.jpg`, `07_host_closing.jpg`).
  * Jika menggunakan video lip-sync host, potongan audio segmen host (`Host_Intro_Audio.mp3` / `Host_Outro_Audio.mp3`) wajib diekspor presisi terlebih dahulu agar video lip-sync yang di-upload pengguna kembali terkunci **100% presisi frame-by-frame** dengan audio VO.

---

## 4. Log Produksi Video

### Video #1 — Mega Container Ships
* **Judul YouTube:** `Why 24,000-Container Mega Ships Don't Flip Over in 50-Foot Waves`
* **YouTube Video ID:** `Jj0PBeqtDpk` (Status: `Public`, rilis 16 Des 2026)
* **Durasi & Spesifikasi:** `25:04` | 1080p 30fps | ~1,35 GB | 119 segmen (5 footage asli, 24 foto dokumenter HD, 12 Motion Graphic 1080p, 7 Chapter Cards)
* **Folder Drive:** `video/Video YouTube/How 1 Ship Carries 24,000 Containers Across the Ocean Without Sinking` (`1P7HnHOnwn8dK4J7iXbe723lj9AI14KhS`)
* **Thumbnail:** `Thumbnail_Viral_V2_WHY.jpg` & `Thumbnail_Ready_With_Text.jpg`

### Video #2 — Automated Mega Ports
* **Judul YouTube:** `Why This Mega Port Runs 24/7 With ZERO Human Drivers`
* **YouTube Video ID:** `DS3zU7EjzDg` (Status: `Scheduled` 17 Des 2026, di-upload otomatis via API)
* **Durasi & Spesifikasi:** `18:17` | 1080p 30fps | ~1,09 GB | 87 segmen (footage pelabuhan asli, 14 foto dokumenter HD baru, 8 Motion Graphic 1080p, 7 Chapter Cards)
* **Folder Drive:** `video/Video YouTube/Why This Mega Port Runs With Zero Human Drivers` (`1IUR9y6HMixffN-5LixUSP8j15DvZHHJf`)
* **Thumbnail:** `Thumbnail_Viral_0_HUMANS.jpg` (terpasang otomatis)

### Video #3 — Suez Canal Crisis (First 100% 1-Command Auto-Production)
* **Judul YouTube:** `How 1 Stuck Ship Froze $9 Billion a Day (The 6 Days That Broke World Trade)`
* **YouTube Video ID:** `HdXA15lVSeg` (Status: `Private` — siap dijadwalkan di YouTube Studio, di-upload otomatis via API)
* **Durasi & Spesifikasi:** `11:47` | 1080p 30fps | 479 MB | 65 segmen pacing cepat (Fish Audio `Suara Saya`, BGM Multi-Mood 4 babak + SFX Boom & Whoosh, footage satelit NOAA asli, 3 adegan sinematik badai pasir/ekskavator/supermoon, 6 Motion Graphic 1080p, 6 Chapter Cards)
* **Folder Drive:** `video/Video YouTube/How 1 Stuck Ship Froze 9 Billion a Day` (`1AdeLZGlXPwKfqzSYXJhxGE6YdK089K_v`)
* **Thumbnail:** `Thumbnail_Viral_V3_9B_DAY.jpg` (terpasang otomatis)

---

## 5. Antrean Ide Video Selanjutnya (High-RPM & High-Drama)
* **Video #4 (Kandidat 1):** `Why 150 Cargo Planes Land at 2 AM Every Single Night` (Operasi tengah malam FedEx Memphis World Hub / pengiriman 1 hari sampai)
* **Video #4 (Kandidat 2):** `How One $380 Million Machine Secretly Controls the Entire Modern World` (Logistik & rantai pasok mesin EUV ASML / chip semikonduktor)
* **Video #5:** `How Fresh Salmon Reaches Landlocked Cities in 48 Hours` (Rantai pasok dingin / *Cold Chain Logistics*)

---
*Terakhir diperbarui: 17 Desember 2026*

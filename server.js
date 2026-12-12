require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3456;
let aiWorkerUrl = (process.env.AI_WORKER_URL || '').replace(/\/$/, '');

const UPLOADS_DIR = path.join(__dirname, 'uploads');
const PROFILES_DIR = path.join(UPLOADS_DIR, 'profiles');
const EXPORTS_DIR = path.join(UPLOADS_DIR, 'exports');
const PROFILES_DB = path.join(UPLOADS_DIR, 'profiles.json');
const EXPORTS_DB = path.join(UPLOADS_DIR, 'exports.json');

fs.mkdirSync(PROFILES_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });

function readJson(filePath, fallback = []) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));

const profileStorage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, PROFILES_DIR),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname) || '.wav';
    const safeName = `voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`;
    cb(null, safeName);
  }
});

const exportStorage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, EXPORTS_DIR),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname) || '.wav';
    const safeName = `studio_export_${Date.now()}${ext}`;
    cb(null, safeName);
  }
});

const uploadProfile = multer({ storage: profileStorage, limits: { fileSize: 50 * 1024 * 1024 } });
const uploadExport = multer({ storage: exportStorage, limits: { fileSize: 100 * 1024 * 1024 } });
const uploadMemory = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// Health & Worker Status
app.get('/api/health', async (req, res) => {
  let workerOnline = false;
  let workerInfo = null;

  if (aiWorkerUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const r = await fetch(`${aiWorkerUrl}/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (r.ok) {
        workerOnline = true;
        workerInfo = await r.json().catch(() => ({}));
      }
    } catch {
      workerOnline = false;
    }
  }

  res.json({
    status: 'ok',
    server: 'Node.js Voice & Music Studio (Gratis Edition)',
    aiWorkerConfigured: Boolean(aiWorkerUrl),
    aiWorkerUrl,
    aiWorkerOnline: workerOnline,
    aiWorkerInfo: workerInfo
  });
});

app.post('/api/config/worker', async (req, res) => {
  const url = String(req.body?.url || '').trim().replace(/\/$/, '');
  if (url && !/^https?:\/\//i.test(url)) {
    return res.status(400).json({ error: 'URL harus diawali http:// atau https://' });
  }
  aiWorkerUrl = url;
  let online = false;
  if (aiWorkerUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const r = await fetch(`${aiWorkerUrl}/health`, { signal: controller.signal });
      clearTimeout(timer);
      online = r.ok;
    } catch {
      online = false;
    }
  }
  res.json({ aiWorkerUrl, aiWorkerOnline: online });
});

// Voice Profiles CRUD
app.get('/api/profiles', (req, res) => {
  const profiles = readJson(PROFILES_DB, []);
  res.json(profiles);
});

app.post('/api/profiles', uploadProfile.single('audio'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'File audio suara wajib diunggah.' });
  }

  const profiles = readJson(PROFILES_DB, []);
  const newProfile = {
    id: `prof_${Date.now()}`,
    name: (req.body.name || 'Suara Saya').trim(),
    pitchHz: Number(req.body.pitchHz) || 145,
    voiceType: req.body.voiceType || 'Natural',
    duration: Number(req.body.duration) || 0,
    referenceText: (req.body.referenceText || '').trim(),
    filename: req.file.filename,
    audioUrl: `/uploads/profiles/${req.file.filename}`,
    createdAt: new Date().toISOString()
  };

  profiles.unshift(newProfile);
  writeJson(PROFILES_DB, profiles);
  res.status(201).json(newProfile);
});

app.delete('/api/profiles/:id', (req, res) => {
  const profiles = readJson(PROFILES_DB, []);
  const target = profiles.find((p) => p.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'Profil suara tidak ditemukan.' });
  }

  const filePath = path.join(PROFILES_DIR, target.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  const updated = profiles.filter((p) => p.id !== req.params.id);
  writeJson(PROFILES_DB, updated);
  res.json({ deleted: true, id: req.params.id });
});

// Studio Exports CRUD
app.get('/api/exports', (req, res) => {
  const exportsList = readJson(EXPORTS_DB, []);
  res.json(exportsList);
});

app.post('/api/exports', uploadExport.single('audio'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'File audio hasil tidak ditemukan.' });
  }

  const exportsList = readJson(EXPORTS_DB, []);
  const item = {
    id: `exp_${Date.now()}`,
    title: (req.body.title || 'Hasil Studio').trim(),
    type: req.body.type || 'music',
    profileName: req.body.profileName || '-',
    filename: req.file.filename,
    audioUrl: `/uploads/exports/${req.file.filename}`,
    createdAt: new Date().toISOString()
  };

  exportsList.unshift(item);
  writeJson(EXPORTS_DB, exportsList);
  res.status(201).json(item);
});

// AI Voice Cloning Proxy (Optional Free Python Worker: XTTS-v2 / F5-TTS)
app.post('/api/ai/narrate', async (req, res) => {
  const { profileId, text, language = 'id' } = req.body || {};
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
  }
  if (!aiWorkerUrl) {
    return res.status(503).json({
      error: 'aiWorkerUrl belum diatur.',
      hint: 'Gunakan Mode Studio Browser Gratis di tab ini, atau jalankan python_worker/worker.py (gratis di PC/Google Colab) lalu isi aiWorkerUrl di .env.'
    });
  }

  const profiles = readJson(PROFILES_DB, []);
  const profile = profiles.find((p) => p.id === profileId);
  if (!profile) {
    return res.status(404).json({ error: 'Profil suara tidak ditemukan.' });
  }

  const filePath = path.join(PROFILES_DIR, profile.filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File audio profil tidak ditemukan di server.' });
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const formData = new FormData();
    formData.append('text', text.trim());
    formData.append('language', language);
    formData.append('speaker_wav', new Blob([fileBuffer]), profile.filename);

    const workerRes = await fetch(`${aiWorkerUrl}/narrate`, {
      method: 'POST',
      body: formData
    });

    if (!workerRes.ok) {
      const errText = await workerRes.text();
      return res.status(workerRes.status).json({ error: `Worker error: ${errText}` });
    }

    const arrayBuffer = await workerRes.arrayBuffer();
    const outName = `ai_narration_${Date.now()}.wav`;
    const outPath = path.join(EXPORTS_DIR, outName);
    fs.writeFileSync(outPath, Buffer.from(arrayBuffer));

    const exportsList = readJson(EXPORTS_DB, []);
    const item = {
      id: `exp_${Date.now()}`,
      title: `AI Narasi (${profile.name})`,
      type: 'ai-narration',
      profileName: profile.name,
      filename: outName,
      audioUrl: `/uploads/exports/${outName}`,
      createdAt: new Date().toISOString()
    };
    exportsList.unshift(item);
    writeJson(EXPORTS_DB, exportsList);

    res.json(item);
  } catch (err) {
    res.status(502).json({ error: `Gagal menghubungi AI Worker: ${err.message}` });
  }
});

// AI Music Cover Proxy (Optional Free Python Worker: RVC)
app.post('/api/ai/cover', uploadMemory.single('song'), async (req, res) => {
  if (!aiWorkerUrl) {
    return res.status(503).json({
      error: 'aiWorkerUrl belum diatur.',
      hint: 'Gunakan Mixer Studio Gratis di tab ini, atau hubungkan python_worker/worker.py untuk konversi vokal AI (RVC).'
    });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'File lagu wajib diunggah.' });
  }

  const profiles = readJson(PROFILES_DB, []);
  const profile = profiles.find((p) => p.id === req.body.profileId);
  if (!profile) {
    return res.status(404).json({ error: 'Profil suara tidak ditemukan.' });
  }

  try {
    const profilePath = path.join(PROFILES_DIR, profile.filename);
    const profileBuffer = fs.readFileSync(profilePath);
    const formData = new FormData();
    formData.append('song', new Blob([req.file.buffer]), req.file.originalname);
    formData.append('speaker_wav', new Blob([profileBuffer]), profile.filename);

    const workerRes = await fetch(`${aiWorkerUrl}/cover`, {
      method: 'POST',
      body: formData
    });

    if (!workerRes.ok) {
      const errText = await workerRes.text();
      return res.status(workerRes.status).json({ error: `Worker error: ${errText}` });
    }

    const arrayBuffer = await workerRes.arrayBuffer();
    const outName = `ai_cover_${Date.now()}.wav`;
    const outPath = path.join(EXPORTS_DIR, outName);
    fs.writeFileSync(outPath, Buffer.from(arrayBuffer));

    const exportsList = readJson(EXPORTS_DB, []);
    const item = {
      id: `exp_${Date.now()}`,
      title: `AI Cover (${profile.name})`,
      type: 'ai-cover',
      profileName: profile.name,
      filename: outName,
      audioUrl: `/uploads/exports/${outName}`,
      createdAt: new Date().toISOString()
    };
    exportsList.unshift(item);
    writeJson(EXPORTS_DB, exportsList);

    res.json(item);
  } catch (err) {
    res.status(502).json({ error: `Gagal menghubungi AI Worker: ${err.message}` });
  }
});

app.listen(PORT, () => {
  console.log(`🎙️ Voice & Music Studio (Gratis) berjalan di http://localhost:${PORT}`);
  if (aiWorkerUrl) {
    console.log(`🤖 AI Worker terhubung ke: ${aiWorkerUrl}`);
  } else {
    console.log(`💡 Mode 100% Gratis Browser/Node.js aktif. (aiWorkerUrl opsional untuk XTTS-v2/RVC)`);
  }
});

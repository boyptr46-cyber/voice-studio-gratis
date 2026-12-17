require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const app = express();
const PORT = process.env.PORT || 3456;

// Simpan data suara & pengaturan DI LUAR folder git agar tidak pernah hilang saat update / clone ulang
const LEGACY_UPLOADS_DIR = path.join(__dirname, 'uploads');
const UPLOADS_DIR = process.env.DATA_DIR || path.join(os.homedir(), '.tenzu-voice-data');
const PROFILES_DIR = path.join(UPLOADS_DIR, 'profiles');
const EXPORTS_DIR = path.join(UPLOADS_DIR, 'exports');
const PREVIEWS_DIR = path.join(UPLOADS_DIR, 'previews');
const PROFILES_DB = path.join(UPLOADS_DIR, 'profiles.json');
const EXPORTS_DB = path.join(UPLOADS_DIR, 'exports.json');
const SETTINGS_DB = path.join(UPLOADS_DIR, 'settings.json');

fs.mkdirSync(PROFILES_DIR, { recursive: true });
fs.mkdirSync(EXPORTS_DIR, { recursive: true });
fs.mkdirSync(PREVIEWS_DIR, { recursive: true });

// Auto-migrasi dari folder uploads lama (jika ada) ke ~/.tenzu-voice-data
function migrateLegacyUploads() {
  if (!fs.existsSync(LEGACY_UPLOADS_DIR) || LEGACY_UPLOADS_DIR === UPLOADS_DIR) return;
  try {
    for (const sub of ['profiles', 'exports']) {
      const srcSub = path.join(LEGACY_UPLOADS_DIR, sub);
      const dstSub = path.join(UPLOADS_DIR, sub);
      if (fs.existsSync(srcSub)) {
        for (const f of fs.readdirSync(srcSub)) {
          const dstFile = path.join(dstSub, f);
          if (!fs.existsSync(dstFile)) {
            fs.copyFileSync(path.join(srcSub, f), dstFile);
          }
        }
      }
    }
    for (const dbName of ['profiles.json', 'exports.json']) {
      const srcDb = path.join(LEGACY_UPLOADS_DIR, dbName);
      const dstDb = path.join(UPLOADS_DIR, dbName);
      if (fs.existsSync(srcDb) && !fs.existsSync(dstDb)) {
        fs.copyFileSync(srcDb, dstDb);
      }
    }
  } catch (e) {
    console.warn('Info migrasi data lama:', e.message);
  }
}
migrateLegacyUploads();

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

const initialSettings = readJson(SETTINGS_DB, {});
let aiWorkerUrl = (process.env.AI_WORKER_URL || initialSettings.aiWorkerUrl || '').replace(/\/$/, '');
let fishApiKey = (process.env.FISH_API_KEY || initialSettings.fishApiKey || '').trim();
let fishModel = (process.env.FISH_MODEL || initialSettings.fishModel || 's3-pro-free').trim();
let driveBridgeUrl = (process.env.DRIVE_BRIDGE_URL || initialSettings.driveBridgeUrl || '').trim();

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
    aiWorkerInfo: workerInfo,
    fishConfigured: Boolean(fishApiKey),
    fishModel,
    driveConfigured: Boolean(driveBridgeUrl),
    driveBridgeUrl
  });
});

app.post('/api/config/fish', async (req, res) => {
  const key = String(req.body?.apiKey ?? '').trim();
  const model = String(req.body?.model || fishModel || 's3-pro-free').trim();

  fishApiKey = key;
  fishModel = model;
  const saved = readJson(SETTINGS_DB, {});
  saved.fishApiKey = fishApiKey;
  saved.fishModel = fishModel;
  writeJson(SETTINGS_DB, saved);

  if (!fishApiKey) {
    return res.json({ fishConfigured: false, fishModel, valid: false });
  }

  try {
    const testRes = await fetch('https://api.fish.audio/model?self=true', {
      headers: { Authorization: `Bearer ${fishApiKey}` }
    });
    const valid = testRes.ok;
    res.json({
      fishConfigured: true,
      fishModel,
      valid,
      status: testRes.status
    });
  } catch (err) {
    res.json({ fishConfigured: true, fishModel, valid: false, error: err.message });
  }
});

app.post('/api/config/worker', async (req, res) => {
  const url = String(req.body?.url || '').trim().replace(/\/$/, '');
  if (url && !/^https?:\/\//i.test(url)) {
    return res.status(400).json({ error: 'URL harus diawali http:// atau https://' });
  }
  aiWorkerUrl = url;
  const saved = readJson(SETTINGS_DB, {});
  saved.aiWorkerUrl = aiWorkerUrl;
  writeJson(SETTINGS_DB, saved);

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

// Google Drive Sync Bridge Config & Proxy
async function callDriveBridge(queryParams, postBody = null) {
  if (!driveBridgeUrl) {
    throw new Error('URL Google Drive Sync belum diatur. Tempel URL Web App Apps Script di sidebar.');
  }
  const url = new URL(driveBridgeUrl);
  if (queryParams) {
    for (const [k, v] of Object.entries(queryParams)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const opts = postBody
    ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(postBody),
        redirect: 'follow'
      }
    : { method: 'GET', redirect: 'follow' };
  const r = await fetch(url.toString(), opts);
  const text = await r.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Respon Google Drive Bridge bukan JSON (HTTP ${r.status}). Pastikan Web App di-deploy dengan akses "Anyone".`);
  }
  if (!r.ok || data.ok === false) {
    throw new Error(data.error || `Drive Bridge error (HTTP ${r.status})`);
  }
  return data;
}

app.post('/api/config/drive', async (req, res) => {
  const url = String(req.body?.url || '').trim();
  if (url && !/^https:\/\/script\.google\.com\//i.test(url)) {
    return res.status(400).json({ error: 'URL harus berupa Web App Google Apps Script (https://script.google.com/...)' });
  }
  driveBridgeUrl = url;
  const saved = readJson(SETTINGS_DB, {});
  saved.driveBridgeUrl = driveBridgeUrl;
  writeJson(SETTINGS_DB, saved);

  if (!driveBridgeUrl) {
    return res.json({ driveConfigured: false, valid: false });
  }
  try {
    const info = await callDriveBridge({ action: 'ping' });
    res.json({ driveConfigured: true, valid: true, rootName: info.rootName || 'Google Drive' });
  } catch (err) {
    res.json({ driveConfigured: true, valid: false, error: err.message });
  }
});

app.get('/api/drive/episodes', async (req, res) => {
  try {
    const data = await callDriveBridge({ action: 'episodes' });
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/drive/scenes', async (req, res) => {
  try {
    const folderId = String(req.query.folderId || '').trim();
    const data = await callDriveBridge({ action: 'scenes', folderId });
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/drive/media', async (req, res) => {
  try {
    const folderId = String(req.query.folderId || '').trim();
    const data = await callDriveBridge({ action: 'media', folderId });
    res.json(data);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/drive/download', async (req, res) => {
  try {
    const fileId = String(req.query.fileId || '').trim();
    if (!fileId) return res.status(400).json({ error: 'fileId wajib diisi.' });
    const data = await callDriveBridge({ action: 'download', fileId });
    const buf = Buffer.from(data.base64 || '', 'base64');
    res.setHeader('Content-Type', data.mimeType || 'application/octet-stream');
    res.setHeader('X-Drive-Filename', encodeURIComponent(data.name || 'media.mp4'));
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.post('/api/drive/upload', async (req, res) => {
  try {
    const { folderId, exportFilename, targetFilename } = req.body || {};
    if (!folderId) return res.status(400).json({ error: 'Pilih folder Episode Google Drive terlebih dahulu.' });
    const safeFile = path.basename(String(exportFilename || ''));
    let filePath = path.join(EXPORTS_DIR, safeFile);
    if (!fs.existsSync(filePath)) {
      filePath = path.join(PREVIEWS_DIR, safeFile);
    }
    if (!safeFile || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File audio hasil export tidak ditemukan di server lokal.' });
    }
    const ext = path.extname(safeFile).toLowerCase() || '.mp3';
    const mimeType = ext === '.wav' ? 'audio/wav' : ext === '.mp3' ? 'audio/mpeg' : 'application/octet-stream';
    let finalName = String(targetFilename || safeFile).trim();
    if (!path.extname(finalName)) finalName += ext;

    const base64 = fs.readFileSync(filePath).toString('base64');
    const result = await callDriveBridge(null, {
      action: 'upload',
      folderId,
      filename: finalName,
      mimeType,
      base64
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// Persistent User Settings CRUD (stays intact across updates)
app.get('/api/settings', (req, res) => {
  const s = readJson(SETTINGS_DB, {});
  const { fishApiKey: _hidden, ...safeSettings } = s;
  res.json({ ...safeSettings, fishConfigured: Boolean(fishApiKey), fishModel, driveConfigured: Boolean(driveBridgeUrl), driveBridgeUrl });
});

app.post('/api/settings', (req, res) => {
  const current = readJson(SETTINGS_DB, {});
  const body = { ...(req.body || {}) };
  delete body.fishApiKey; // managed via /api/config/fish
  delete body.driveBridgeUrl; // managed via /api/config/drive
  const updated = { ...current, ...body };
  writeJson(SETTINGS_DB, updated);
  const { fishApiKey: _hidden, ...safeSettings } = updated;
  res.json(safeSettings);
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

function splitTextForEdgeTts(text, maxLen = 1500) {
  const parts = text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let buf = '';
  for (const p of parts) {
    if ((buf + '\n' + p).trim().length <= maxLen) {
      buf = (buf + '\n' + p).trim();
    } else {
      if (buf) chunks.push(buf);
      if (p.length <= maxLen) {
        buf = p;
      } else {
        const sentences = p.match(/[^.!?]+[.!?]*\s*/g) || [p];
        buf = '';
        for (const s of sentences) {
          if ((buf + s).length <= maxLen) buf += s;
          else {
            if (buf.trim()) chunks.push(buf.trim());
            buf = s;
          }
        }
      }
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

// Confirm & save a previewed audio file to Exports
app.post('/api/exports/confirm', (req, res) => {
  const { filename, title, type = 'free-narration', profileName = '-' } = req.body || {};
  if (!filename) {
    return res.status(400).json({ error: 'Nama file preview tidak ditemukan.' });
  }
  const safeFile = path.basename(filename);
  const srcPath = path.join(PREVIEWS_DIR, safeFile);
  if (!fs.existsSync(srcPath)) {
    return res.status(404).json({ error: 'File preview sudah kedaluwarsa, silakan buat preview ulang.' });
  }

  const destPath = path.join(EXPORTS_DIR, safeFile);
  fs.renameSync(srcPath, destPath);

  const exportsList = readJson(EXPORTS_DB, []);
  const item = {
    id: `exp_${Date.now()}`,
    title: (title || 'Hasil Narasi').trim(),
    type,
    profileName,
    filename: safeFile,
    audioUrl: `/uploads/exports/${safeFile}`,
    createdAt: new Date().toISOString()
  };
  exportsList.unshift(item);
  writeJson(EXPORTS_DB, exportsList);
  res.status(201).json(item);
});

// Free Server-Side Neural TTS (Indonesian Ardi/Gadis) -> Preview first, then confirm to download
app.post('/api/tts/free', async (req, res) => {
  const { text, profileId, voiceName, rate = 1.0, pitch = 1.0, preview = true, sceneTitle = '' } = req.body || {};
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
  }

  const profiles = readJson(PROFILES_DB, []);
  const profile = profiles.find((p) => p.id === profileId);

  let selectedVoice = voiceName;
  if (!selectedVoice) {
    selectedVoice = profile && profile.pitchHz >= 165 ? 'id-ID-GadisNeural' : 'id-ID-ArdiNeural';
  }

  const ratePct = Math.round((Number(rate) - 1) * 100);
  const ttsOptions = {};
  if (ratePct !== 0) ttsOptions.rate = `${ratePct > 0 ? '+' : ''}${ratePct}%`;

  try {
    let finalBuffer = null;
    let engineLabel = selectedVoice.includes('Gadis') ? 'Gadis' : 'Ardi';

    try {
      const chunks = splitTextForEdgeTts(text.trim(), 1500);
      const mp3Buffers = [];
      for (const chunk of chunks) {
        const tts = new MsEdgeTTS();
        await tts.setMetadata(selectedVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
        const { audioStream } = tts.toStream(chunk, Object.keys(ttsOptions).length ? ttsOptions : undefined);
        const buf = await new Promise((resolve, reject) => {
          const c = [];
          audioStream.on('data', (d) => c.push(d));
          audioStream.on('end', () => resolve(Buffer.concat(c)));
          audioStream.on('error', reject);
        });
        mp3Buffers.push(buf);
      }
      finalBuffer = Buffer.concat(mp3Buffers);
    } catch (edgeErr) {
      console.warn('Edge TTS fallback ke Google TTS:', edgeErr.message);
      engineLabel = 'Google ID';
      const gChunks = splitTextForEdgeTts(text.trim(), 180);
      const gBuffers = [];
      for (const gc of gChunks) {
        const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(gc)}&tl=id&client=tw-ob`;
        const gRes = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!gRes.ok) throw new Error(`Fallback TTS error (${gRes.status})`);
        gBuffers.push(Buffer.from(await gRes.arrayBuffer()));
      }
      finalBuffer = Buffer.concat(gBuffers);
    }

    const cleanSlug = String(sceneTitle || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const outName = `${cleanSlug || 'narasi_gratis'}_${Date.now()}.mp3`;
    const targetDir = preview ? PREVIEWS_DIR : EXPORTS_DIR;
    const outPath = path.join(targetDir, outName);
    fs.writeFileSync(outPath, finalBuffer);

    const displayTitle = sceneTitle
      ? `${sceneTitle.trim()} (${engineLabel})`
      : `Narasi (${engineLabel} • ${profile ? profile.name : 'Gratis'})`;

    const item = {
      id: `exp_${Date.now()}`,
      preview: Boolean(preview),
      title: displayTitle,
      type: 'free-narration',
      profileName: profile ? profile.name : 'Neural Gratis',
      filename: outName,
      audioUrl: `/uploads/${preview ? 'previews' : 'exports'}/${outName}`,
      createdAt: new Date().toISOString()
    };

    if (!preview) {
      const exportsList = readJson(EXPORTS_DB, []);
      exportsList.unshift(item);
      writeJson(EXPORTS_DB, exportsList);
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: `Gagal membuat audio TTS: ${err.message}` });
  }
});

// Helper: Upload local voice profile once to Fish Audio to get reusable reference_id
async function ensureFishVoiceId(profile, profiles) {
  if (!profile) return null;
  if (profile.fishVoiceId) return profile.fishVoiceId;

  const filePath = path.join(PROFILES_DIR, profile.filename);
  if (!fs.existsSync(filePath)) {
    throw new Error('File audio profil tidak ditemukan di server.');
  }

  const fileBuffer = fs.readFileSync(filePath);
  const form = new FormData();
  form.append('type', 'tts');
  form.append('title', profile.name || 'Suara Saya');
  form.append('train_mode', 'fast');
  form.append('visibility', 'private');
  form.append('voices', new Blob([fileBuffer]), profile.filename);
  if (profile.referenceText) {
    form.append('texts', profile.referenceText);
  }

  const createRes = await fetch('https://api.fish.audio/model', {
    method: 'POST',
    headers: { Authorization: `Bearer ${fishApiKey}` },
    body: form
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Gagal mendaftarkan suara ke Fish Audio (${createRes.status}): ${errText}`);
  }

  const created = await createRes.json();
  const voiceId = created._id || created.id;
  if (!voiceId) {
    throw new Error('Fish Audio tidak mengembalikan ID model suara.');
  }

  profile.fishVoiceId = voiceId;
  writeJson(PROFILES_DB, profiles);
  return voiceId;
}

function detectFishLanguage(text, requestedLang = 'auto') {
  const req = String(requestedLang || 'auto').trim().toLowerCase();
  if (req && req !== 'auto') return req;
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return 'id';
  const enSet = new Set([
    'the', 'and', 'of', 'to', 'in', 'is', 'that', 'it', 'for', 'with', 'as', 'was',
    'on', 'are', 'be', 'this', 'from', 'or', 'have', 'by', 'not', 'but', 'what',
    'all', 'were', 'when', 'we', 'there', 'can', 'an', 'your', 'which', 'their',
    'if', 'will', 'each', 'about', 'how', 'them', 'then', 'only', 'into', 'between'
  ]);
  const idSet = new Set([
    'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'dengan', 'ini', 'itu', 'tidak',
    'adalah', 'pada', 'saya', 'kamu', 'anda', 'kita', 'kami', 'mereka', 'bisa',
    'akan', 'sudah', 'belum', 'juga', 'atau', 'karena', 'sebagai', 'dalam', 'ada',
    'oleh', 'saat', 'ketika', 'agar', 'tetapi', 'namun', 'lebih', 'sangat', 'bahwa'
  ]);
  let enScore = 0;
  let idScore = 0;
  for (const w of words) {
    if (enSet.has(w)) enScore++;
    if (idSet.has(w)) idScore++;
  }
  return enScore > idScore ? 'en' : 'id';
}

// Fish Audio API (Multi-bahasa ID/EN + Instant Voice Cloning, mendukung s3-pro-free Rp 0)
app.post('/api/fish/narrate', async (req, res) => {
  const { profileId, text, preview = true, sceneTitle = '', rate = 1.0, language = 'auto' } = req.body || {};
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
  }
  if (!fishApiKey) {
    return res.status(503).json({
      error: 'Fish Audio API Key belum dimasukkan.',
      hint: 'Tempel API Key Anda di kotak Fish Audio API (sidebar) lalu klik Simpan & Tes.'
    });
  }

  const profiles = readJson(PROFILES_DB, []);
  const profile = profiles.find((p) => p.id === profileId);

  try {
    const referenceId = profile ? await ensureFishVoiceId(profile, profiles) : null;
    const chunks = splitTextForEdgeTts(text.trim(), 1200);
    const mp3Buffers = [];
    const safeSpeed = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));
    const resolvedLang = detectFishLanguage(text, language);
    let activeModel = fishModel || 's3-pro-free';

    for (const chunk of chunks) {
      const bodyObj = {
        text: chunk,
        format: 'mp3',
        mp3_bitrate: 128,
        language: resolvedLang,
        prosody: { speed: safeSpeed, volume: 0 }
      };
      if (referenceId) bodyObj.reference_id = referenceId;

      let fishRes = await fetch('https://api.fish.audio/v1/tts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${fishApiKey}`,
          'Content-Type': 'application/json',
          model: activeModel
        },
        body: JSON.stringify(bodyObj)
      });

      if (fishRes.status === 402 && activeModel !== 's2.1-pro-free') {
        activeModel = 's2.1-pro-free';
        fishRes = await fetch('https://api.fish.audio/v1/tts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${fishApiKey}`,
            'Content-Type': 'application/json',
            model: activeModel
          },
          body: JSON.stringify(bodyObj)
        });
      }

      if (!fishRes.ok) {
        const errText = await fishRes.text();
        return res.status(fishRes.status).json({
          error: `Fish Audio Error (${fishRes.status}): ${errText}`
        });
      }

      mp3Buffers.push(Buffer.from(await fishRes.arrayBuffer()));
    }

    const cleanSlug = String(sceneTitle || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const outName = `${cleanSlug || 'fish_clone'}_${Date.now()}.mp3`;
    const targetDir = preview ? PREVIEWS_DIR : EXPORTS_DIR;
    const outPath = path.join(targetDir, outName);
    fs.writeFileSync(outPath, Buffer.concat(mp3Buffers));

    const displayTitle = sceneTitle
      ? `${sceneTitle.trim()} (Fish • ${profile ? profile.name : 'Default'})`
      : `Fish Clone (${profile ? profile.name : 'Default'})`;

    const item = {
      id: `exp_${Date.now()}`,
      preview: Boolean(preview),
      title: displayTitle,
      type: 'fish-narration',
      profileName: profile ? profile.name : 'Fish Audio',
      filename: outName,
      audioUrl: `/uploads/${preview ? 'previews' : 'exports'}/${outName}`,
      createdAt: new Date().toISOString()
    };

    if (!preview) {
      const exportsList = readJson(EXPORTS_DB, []);
      exportsList.unshift(item);
      writeJson(EXPORTS_DB, exportsList);
    }

    res.json(item);
  } catch (err) {
    res.status(502).json({ error: `Gagal memproses Fish Audio: ${err.message}` });
  }
});

// Fish Audio Speech-to-Speech (ASR -> Cloned Voice TTS)
app.post('/api/fish/sts', uploadMemory.single('audio'), async (req, res) => {
  if (!fishApiKey) {
    return res.status(503).json({
      error: 'Fish Audio API Key belum dimasukkan.',
      hint: 'Tempel API Key Fish Audio Anda di sidebar lalu klik Simpan & Tes.'
    });
  }
  const profileId = req.body.profileId || '';
  const rate = Number(req.body.rate) || 1.0;
  const preview = req.body.preview !== 'false';
  const sceneTitle = String(req.body.sceneTitle || '').trim();
  const manualTranscript = String(req.body.transcript || req.body.text || '').trim();

  if (!req.file && !manualTranscript) {
    return res.status(400).json({ error: 'Audio sumber atau teks dialog wajib diisi.' });
  }

  const profiles = readJson(PROFILES_DB, []);
  const profile = profiles.find((p) => p.id === profileId);

  try {
    let transcript = manualTranscript;

    // 1. Jika teks belum tersedia, transkrip audio sumber via Fish Audio ASR (berbayar)
    if (!transcript) {
      const asrForm = new FormData();
      asrForm.append('audio', new Blob([req.file.buffer]), req.file.originalname || 'input.wav');
      asrForm.append('language', 'id');
      asrForm.append('ignore_timestamps', 'true');

      const asrRes = await fetch('https://api.fish.audio/v1/asr', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${fishApiKey}`,
          model: 'transcribe-2-pro'
        },
        body: asrForm
      });

      if (!asrRes.ok) {
        const errText = await asrRes.text();
        return res.status(asrRes.status).json({
          error: `Fish ASR berbayar (${asrRes.status}). Isi kotak "Teks Dialog" (atau Ambil dari Drive) agar 100% GRATIS tanpa Fish ASR! Detail: ${errText}`
        });
      }

      const asrJson = await asrRes.json();
      transcript = (asrJson.text || '').trim();
      if (!transcript) {
        return res.status(400).json({ error: 'Tidak ada ucapan yang terdeteksi dari audio tersebut.' });
      }
    }

    // 2. Ucapkan ulang dengan suara profil target via Fish Audio TTS (Gratis)
    const referenceId = profile ? await ensureFishVoiceId(profile, profiles) : null;
    const chunks = splitTextForEdgeTts(transcript, 1200);
    const mp3Buffers = [];
    const safeSpeed = Math.max(0.5, Math.min(2.0, rate));
    const resolvedLang = detectFishLanguage(transcript, req.body.language || 'auto');
    let activeModel = fishModel || 's3-pro-free';

    for (const chunk of chunks) {
      const bodyObj = {
        text: chunk,
        format: 'mp3',
        mp3_bitrate: 128,
        language: resolvedLang,
        prosody: { speed: safeSpeed, volume: 0 }
      };
      if (referenceId) bodyObj.reference_id = referenceId;

      let fishRes = await fetch('https://api.fish.audio/v1/tts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${fishApiKey}`,
          'Content-Type': 'application/json',
          model: activeModel
        },
        body: JSON.stringify(bodyObj)
      });

      if (fishRes.status === 402 && activeModel !== 's2.1-pro-free') {
        activeModel = 's2.1-pro-free';
        fishRes = await fetch('https://api.fish.audio/v1/tts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${fishApiKey}`,
            'Content-Type': 'application/json',
            model: activeModel
          },
          body: JSON.stringify(bodyObj)
        });
      }

      if (!fishRes.ok) {
        const errText = await fishRes.text();
        return res.status(fishRes.status).json({ error: `Fish TTS Error (${fishRes.status}): ${errText}` });
      }
      mp3Buffers.push(Buffer.from(await fishRes.arrayBuffer()));
    }

    const cleanSlug = sceneTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const outName = `${cleanSlug || 'fish_sts'}_${Date.now()}.mp3`;
    const targetDir = preview ? PREVIEWS_DIR : EXPORTS_DIR;
    fs.writeFileSync(path.join(targetDir, outName), Buffer.concat(mp3Buffers));

    const item = {
      id: `exp_${Date.now()}`,
      preview,
      transcript,
      title: sceneTitle
        ? `${sceneTitle} (STS Fish • ${profile ? profile.name : 'Default'})`
        : `Voice Changer Fish (${profile ? profile.name : 'Default'})`,
      type: 'fish-sts',
      profileName: profile ? profile.name : 'Fish Audio',
      filename: outName,
      audioUrl: `/uploads/${preview ? 'previews' : 'exports'}/${outName}`,
      createdAt: new Date().toISOString()
    };

    if (!preview) {
      const exportsList = readJson(EXPORTS_DB, []);
      exportsList.unshift(item);
      writeJson(EXPORTS_DB, exportsList);
    }

    res.json(item);
  } catch (err) {
    res.status(502).json({ error: `Gagal Fish Speech-to-Speech: ${err.message}` });
  }
});

// Pure Speech-to-Speech Voice Conversion via Colab Seed-VC Worker
app.post('/api/ai/sts', uploadMemory.single('audio'), async (req, res) => {
  if (!aiWorkerUrl) {
    return res.status(503).json({
      error: 'AI Worker (Colab) belum terhubung.',
      hint: 'Nyalakan Google Colab Worker untuk konversi suara murni (Seed-VC), atau gunakan Mode Voice Changer Lokal / Fish Audio.'
    });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Audio sumber wajib direkam atau diunggah.' });
  }

  const profiles = readJson(PROFILES_DB, []);
  const profile = profiles.find((p) => p.id === req.body.profileId);
  if (!profile) {
    return res.status(404).json({ error: 'Pilih Profil Suara target terlebih dahulu.' });
  }

  const preview = req.body.preview !== 'false';
  const pitch = Number(req.body.pitch) || 1.0;
  const sceneTitle = String(req.body.sceneTitle || '').trim();

  try {
    const profilePath = path.join(PROFILES_DIR, profile.filename);
    const profileBuffer = fs.readFileSync(profilePath);
    const formData = new FormData();
    formData.append('audio', new Blob([req.file.buffer]), req.file.originalname || 'source.wav');
    formData.append('speaker_wav', new Blob([profileBuffer]), profile.filename);
    formData.append('pitch', String(pitch));

    const workerRes = await fetch(`${aiWorkerUrl}/sts`, {
      method: 'POST',
      body: formData
    });

    if (!workerRes.ok) {
      const errText = await workerRes.text();
      return res.status(workerRes.status).json({ error: `Worker error: ${errText}` });
    }

    const arrayBuffer = await workerRes.arrayBuffer();
    const cleanSlug = sceneTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const outName = `${cleanSlug || 'ai_sts'}_${Date.now()}.wav`;
    const targetDir = preview ? PREVIEWS_DIR : EXPORTS_DIR;
    fs.writeFileSync(path.join(targetDir, outName), Buffer.from(arrayBuffer));

    const item = {
      id: `exp_${Date.now()}`,
      preview,
      title: sceneTitle
        ? `${sceneTitle} (STS AI • ${profile.name})`
        : `Voice Changer AI (${profile.name})`,
      type: 'ai-sts',
      profileName: profile.name,
      filename: outName,
      audioUrl: `/uploads/${preview ? 'previews' : 'exports'}/${outName}`,
      createdAt: new Date().toISOString()
    };

    if (!preview) {
      const exportsList = readJson(EXPORTS_DB, []);
      exportsList.unshift(item);
      writeJson(EXPORTS_DB, exportsList);
    }

    res.json(item);
  } catch (err) {
    res.status(502).json({ error: `Gagal menghubungi AI Worker: ${err.message}` });
  }
});

// AI Voice Cloning Proxy (Optional Free Python Worker: Seed-VC)
app.post('/api/ai/narrate', async (req, res) => {
  const { profileId, text, language = 'id', preview = true, sceneTitle = '', rate = 1.0, pitch = 1.0 } = req.body || {};
  if (!text || !text.trim()) {
    return res.status(400).json({ error: 'Teks narasi tidak boleh kosong.' });
  }
  if (!aiWorkerUrl) {
    return res.status(503).json({
      error: 'aiWorkerUrl belum diatur.',
      hint: 'Gunakan Mode Studio Browser Gratis di tab ini, atau nyalakan Google Colab Worker lalu hubungkan.'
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
    formData.append('rate', String(rate));
    formData.append('pitch', String(pitch));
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
    const cleanSlug = String(sceneTitle || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const outName = `${cleanSlug || 'ai_narasi'}_${Date.now()}.wav`;
    const targetDir = preview ? PREVIEWS_DIR : EXPORTS_DIR;
    const outPath = path.join(targetDir, outName);
    fs.writeFileSync(outPath, Buffer.from(arrayBuffer));

    const displayTitle = sceneTitle
      ? `${sceneTitle.trim()} (Clone • ${profile.name})`
      : `AI Narasi (${profile.name})`;

    const item = {
      id: `exp_${Date.now()}`,
      preview: Boolean(preview),
      title: displayTitle,
      type: 'ai-narration',
      profileName: profile.name,
      filename: outName,
      audioUrl: `/uploads/${preview ? 'previews' : 'exports'}/${outName}`,
      createdAt: new Date().toISOString()
    };

    if (!preview) {
      const exportsList = readJson(EXPORTS_DB, []);
      exportsList.unshift(item);
      writeJson(EXPORTS_DB, exportsList);
    }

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

// 1-Klik Update Aplikasi langsung dari GitHub (aman — semua data ada di ~/.tenzu-voice-data)
const { execFile } = require('child_process');

function execPromise(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { cwd: __dirname, timeout: 120000, ...opts }, (err, stdout, stderr) => {
      if (err) {
        const detail = (stderr || stdout || err.message || '').trim();
        return reject(new Error(detail));
      }
      resolve({ stdout: String(stdout || '').trim(), stderr: String(stderr || '').trim() });
    });
  });
}

app.get('/api/system/version', async (req, res) => {
  try {
    const { stdout: head } = await execPromise('git', ['rev-parse', '--short', 'HEAD']);
    const { stdout: msg } = await execPromise('git', ['log', '-1', '--pretty=%s']);
    res.json({ ok: true, commit: head, message: msg });
  } catch (err) {
    res.json({ ok: false, commit: 'unknown', error: err.message });
  }
});

app.post('/api/system/update', async (req, res) => {
  if (!fs.existsSync(path.join(__dirname, '.git'))) {
    return res.status(400).json({
      error: 'Folder aplikasi ini bukan repository Git (.git tidak ditemukan). Jalankan via git clone atau RUN.bat.'
    });
  }

  try {
    const { stdout: oldHead } = await execPromise('git', ['rev-parse', '--short', 'HEAD']);
    await execPromise('git', ['fetch', 'origin', 'main']);
    const { stdout: remoteHead } = await execPromise('git', ['rev-parse', '--short', 'origin/main']);

    if (oldHead === remoteHead) {
      const { stdout: msg } = await execPromise('git', ['log', '-1', '--pretty=%s']);
      return res.json({
        ok: true,
        updated: false,
        oldHead,
        newHead: remoteHead,
        commitMsg: msg,
        needsRestart: false
      });
    }

    const { stdout: changedFilesRaw } = await execPromise('git', ['diff', '--name-only', oldHead, 'origin/main']);
    const changedFiles = changedFilesRaw ? changedFilesRaw.split(/\r?\n/).filter(Boolean) : [];
    const pkgChanged = changedFiles.includes('package.json') || changedFiles.includes('package-lock.json');
    const serverChanged = changedFiles.includes('server.js');

    await execPromise('git', ['reset', '--hard', 'origin/main']);
    const { stdout: newHead } = await execPromise('git', ['rev-parse', '--short', 'HEAD']);
    const { stdout: commitMsg } = await execPromise('git', ['log', '-1', '--pretty=%s']);

    if (pkgChanged) {
      const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      await execPromise(npmBin, ['install', '--no-audit', '--no-fund'], { shell: process.platform === 'win32' });
    }

    res.json({
      ok: true,
      updated: true,
      oldHead,
      newHead,
      commitMsg,
      changedFiles,
      needsRestart: serverChanged
    });
  } catch (err) {
    res.status(500).json({
      error: `Gagal update dari GitHub: ${err.message}`
    });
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

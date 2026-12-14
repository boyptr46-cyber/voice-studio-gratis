const state = {
  profiles: [],
  exports: [],
  pendingBlob: null,
  pendingMeta: { pitchHz: 145, voiceType: 'Natural', duration: 0 },
  mediaRecorder: null,
  recordedChunks: [],
  recordTimerId: null,
  recordStartMs: 0,
  analyserNode: null,
  animFrameId: null,
  activeStream: null,
  mixCtx: null,
  mixPlaying: false,
  mixStopTimeout: null
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add('hidden'), 3500);
}

// Tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    $(btn.dataset.tab).classList.add('active');
  });
});

// Server & Worker Health
async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    $('serverStatus').textContent = 'Server ✅';
    $('serverStatus').className = 'badge badge-ok';
    if (data.aiWorkerUrl && !$('workerUrlInput').value) {
      $('workerUrlInput').value = data.aiWorkerUrl;
    }
    if (data.aiWorkerOnline) {
      $('workerStatus').textContent = 'Worker ✅';
      $('workerStatus').className = 'badge badge-ok';
      $('workerCardBadge').textContent = 'Worker ✅';
      $('workerCardBadge').className = 'badge badge-ok';
    } else if (data.fishConfigured) {
      $('workerStatus').textContent = 'Fish ✅';
      $('workerStatus').className = 'badge badge-ok';
      $('workerCardBadge').textContent = 'Worker ❌';
      $('workerCardBadge').className = 'badge badge-danger';
    } else {
      $('workerStatus').textContent = 'Worker ❌';
      $('workerStatus').className = 'badge badge-danger';
      $('workerCardBadge').textContent = 'Worker ❌';
      $('workerCardBadge').className = 'badge badge-danger';
    }

    if ($('fishCardBadge')) {
      if (data.fishConfigured) {
        $('fishCardBadge').textContent = `Fish ✅ (${data.fishModel || 's3-pro-free'})`;
        $('fishCardBadge').className = 'badge badge-ok';
      } else {
        $('fishCardBadge').textContent = 'Fish ❌';
        $('fishCardBadge').className = 'badge badge-danger';
      }
    }
    if ($('fishModelSelect') && data.fishModel) {
      $('fishModelSelect').value = data.fishModel;
    }
  } catch {
    $('serverStatus').textContent = 'Server ❌';
    $('serverStatus').className = 'badge badge-danger';
    $('workerStatus').textContent = 'Worker ❌';
    $('workerStatus').className = 'badge badge-danger';
    $('workerCardBadge').textContent = 'Worker ❌';
    $('workerCardBadge').className = 'badge badge-danger';
  }
}

if ($('btnSaveFish')) {
  $('btnSaveFish').addEventListener('click', async () => {
    const apiKey = $('fishApiKeyInput').value.trim();
    const model = $('fishModelSelect').value;
    const btn = $('btnSaveFish');
    btn.disabled = true;
    btn.textContent = 'Menyimpan & Mengecek...';
    try {
      const res = await fetch('/api/config/fish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey, model })
      });
      const data = await res.json();
      if (!apiKey) {
        showToast('API Key Fish Audio dihapus.');
      } else if (data.valid) {
        $('fishApiKeyInput').value = '';
        showToast(`✅ Fish Audio aktif (${data.fishModel})! Tersimpan permanen di HP.`);
      } else {
        showToast(`⚠️ Key tersimpan, tapi tes koneksi gagal (HTTP ${data.status || 'error'}). Cek kembali API Key.`);
      }
      await checkHealth();
    } catch (err) {
      showToast(`Gagal: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = '🐟 Simpan & Tes Fish Audio';
    }
  });
}

$('btnConnectWorker').addEventListener('click', async () => {
  const url = $('workerUrlInput').value.trim();
  const btn = $('btnConnectWorker');
  btn.disabled = true;
  btn.textContent = 'Menghubungkan...';
  try {
    const res = await fetch('/api/config/worker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Gagal menyimpan URL Worker.');
    } else if (data.aiWorkerOnline) {
      showToast('AI Worker terhubung! Sekarang bisa kloning suara asli.');
    } else if (url) {
      showToast('URL disimpan, tapi worker belum merespons. Pastikan Colab/PC sedang berjalan.');
    } else {
      showToast('Koneksi AI Worker dihapus (kembali ke Mode Browser Gratis).');
    }
    await checkHealth();
  } catch (err) {
    showToast(`Gagal: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = '🔌 Hubungkan AI Worker';
  }
});

// Load Profiles & Exports
async function loadProfiles() {
  const res = await fetch('/api/profiles');
  state.profiles = await res.json();
  renderProfiles();
}

async function loadExports() {
  const res = await fetch('/api/exports');
  state.exports = await res.json();
  renderExports();
}

function renderProfiles() {
  const list = $('profilesList');
  const navSelect = $('narratorProfile');
  const musSelect = $('musicProfile');
  const stsSelect = $('stsTargetProfile');

  if (!state.profiles.length) {
    list.innerHTML = '<p class="empty-text">Belum ada profil suara. Silakan rekam atau unggah sampel di atas.</p>';
    navSelect.innerHTML = '<option value="">-- Belum ada profil --</option>';
    musSelect.innerHTML = '<option value="">-- Belum ada profil --</option>';
    if (stsSelect) stsSelect.innerHTML = '<option value="">-- Belum ada profil --</option>';
    if (typeof refreshSceneVoiceOptions === 'function') refreshSceneVoiceOptions();
    return;
  }

  list.innerHTML = state.profiles
    .map(
      (p) => `
      <div class="list-item">
        <div class="list-item-head">
          <strong>${escapeHtml(p.name)}</strong>
          <button class="btn-link" onclick="deleteProfile('${p.id}')">Hapus</button>
        </div>
        <div class="list-item-meta">${p.voiceType} • ~${p.pitchHz} Hz • ${Number(p.duration).toFixed(1)} dtk</div>
        <audio controls src="${p.audioUrl}"></audio>
      </div>`
    )
    .join('');

  const optionsHtml = state.profiles
    .map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${p.voiceType}, ${p.pitchHz} Hz)</option>`)
    .join('');
  navSelect.innerHTML = optionsHtml;
  musSelect.innerHTML = optionsHtml;
  if (stsSelect) stsSelect.innerHTML = optionsHtml;
  syncPitchFromSelectedProfile();
  if (typeof refreshSceneVoiceOptions === 'function') refreshSceneVoiceOptions();
}

function renderExports() {
  const list = $('exportsList');
  const countEl = $('exportsCount');
  if (countEl) countEl.textContent = `${state.exports.length} file`;
  if (!state.exports.length) {
    list.innerHTML = '<p class="empty-text">Belum ada hasil audio yang disimpan.</p>';
    return;
  }

  list.innerHTML = state.exports
    .map(
      (item) => `
      <div class="list-item">
        <div class="list-item-head">
          <strong>${escapeHtml(item.title)}</strong>
          <a class="btn-link" href="${item.audioUrl}" download="${item.filename}">⬇ Download</a>
        </div>
        <div class="list-item-meta">Profil: ${escapeHtml(item.profileName)}</div>
        <audio controls src="${item.audioUrl}"></audio>
      </div>`
    )
    .join('');
}

window.deleteProfile = async function (id) {
  await fetch(`/api/profiles/${id}`, { method: 'DELETE' });
  showToast('Profil suara dihapus.');
  await loadProfiles();
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Waveform Visualizer
function drawIdleWaveform() {
  const canvas = $('waveformCanvas');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#080c12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#28354a';
  ctx.beginPath();
  ctx.moveTo(0, canvas.height / 2);
  ctx.lineTo(canvas.width, canvas.height / 2);
  ctx.stroke();
}

function drawLiveWaveform() {
  if (!state.analyserNode) return;
  const canvas = $('waveformCanvas');
  const ctx = canvas.getContext('2d');
  const bufferLength = state.analyserNode.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  const render = () => {
    state.animFrameId = requestAnimationFrame(render);
    state.analyserNode.getByteTimeDomainData(dataArray);
    ctx.fillStyle = '#080c12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#60a5fa';
    ctx.beginPath();

    const sliceWidth = canvas.width / bufferLength;
    let x = 0;
    for (let i = 0; i < bufferLength; i++) {
      const v = dataArray[i] / 128.0;
      const y = (v * canvas.height) / 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      x += sliceWidth;
    }
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();
  };
  render();
}

// Pitch Estimation (Autocorrelation)
function estimatePitchHz(samples, sampleRate) {
  const size = Math.min(samples.length, sampleRate * 2);
  let rms = 0;
  for (let i = 0; i < size; i++) rms += samples[i] * samples[i];
  rms = Math.sqrt(rms / size);
  if (rms < 0.01) return 145;

  const minPeriod = Math.floor(sampleRate / 340);
  const maxPeriod = Math.floor(sampleRate / 75);
  let bestOffset = -1;
  let bestCorr = 0;

  for (let offset = minPeriod; offset <= maxPeriod; offset++) {
    let corr = 0;
    for (let i = 0; i < size - offset; i += 2) {
      corr += samples[i] * samples[i + offset];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestOffset = offset;
    }
  }
  if (bestOffset <= 0) return 145;
  return Math.round(sampleRate / bestOffset);
}

function classifyVoice(pitchHz) {
  if (pitchHz < 115) return 'Deep / Bass';
  if (pitchHz < 155) return 'Baritone';
  if (pitchHz < 195) return 'Tenor / Alto';
  return 'High / Soprano';
}

async function analyzeAndPreviewBlob(blob) {
  state.pendingBlob = blob;
  const url = URL.createObjectURL(blob);
  $('previewProfileAudio').src = url;

  try {
    const arrayBuf = await blob.arrayBuffer();
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
    const channelData = decoded.getChannelData(0);
    const pitchHz = estimatePitchHz(channelData, decoded.sampleRate);
    const voiceType = classifyVoice(pitchHz);
    const duration = decoded.duration;
    audioCtx.close();

    state.pendingMeta = { pitchHz, voiceType, duration };
    $('statPitch').textContent = `${pitchHz} Hz`;
    $('statType').textContent = voiceType;
    $('statDuration').textContent = `${duration.toFixed(1)} dtk`;
    $('previewProfileBox').classList.remove('hidden');
  } catch {
    state.pendingMeta = { pitchHz: 145, voiceType: 'Natural', duration: 0 };
    $('statPitch').textContent = '~145 Hz';
    $('statType').textContent = 'Natural';
    $('statDuration').textContent = '-';
    $('previewProfileBox').classList.remove('hidden');
  }
}

// Mic Recording
$('btnRecord').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    state.activeStream = stream;
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(stream);
    state.analyserNode = audioCtx.createAnalyser();
    state.analyserNode.fftSize = 1024;
    source.connect(state.analyserNode);
    drawLiveWaveform();

    state.recordedChunks = [];
    const recorder = new MediaRecorder(stream);
    state.mediaRecorder = recorder;

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) state.recordedChunks.push(e.data);
    };
    recorder.onstop = async () => {
      cancelAnimationFrame(state.animFrameId);
      state.analyserNode = null;
      drawIdleWaveform();
      stream.getTracks().forEach((t) => t.stop());
      audioCtx.close();

      const blob = new Blob(state.recordedChunks, { type: recorder.mimeType || 'audio/webm' });
      await analyzeAndPreviewBlob(blob);
    };

    recorder.start();
    state.recordStartMs = Date.now();
    $('recordTimer').textContent = '00:00';
    state.recordTimerId = setInterval(() => {
      const sec = Math.floor((Date.now() - state.recordStartMs) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      $('recordTimer').textContent = `${mm}:${ss}`;
    }, 250);

    $('btnRecord').disabled = true;
    $('btnStopRecord').disabled = false;
  } catch (err) {
    showToast(`Mikrofon tidak tersedia: ${err.message}. Gunakan Upload atau Sampel Demo.`);
  }
});

$('btnStopRecord').addEventListener('click', () => {
  clearInterval(state.recordTimerId);
  if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
    state.mediaRecorder.stop();
  }
  $('btnRecord').disabled = false;
  $('btnStopRecord').disabled = true;
});

$('uploadProfileFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  await analyzeAndPreviewBlob(file);
  showToast('File audio dimuat. Klik Simpan Profil Suara.');
});

// Synthesize Demo Vocal Sample (no mic needed)
$('btnDemoSample').addEventListener('click', async () => {
  const sampleRate = 44100;
  const duration = 3.0;
  const offline = new OfflineAudioContext(1, sampleRate * duration, sampleRate);

  const osc = offline.createOscillator();
  const lfo = offline.createOscillator();
  const lfoGain = offline.createGain();
  const filter = offline.createBiquadFilter();
  const master = offline.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(140, 0);
  osc.frequency.linearRampToValueAtTime(165, 1.0);
  osc.frequency.linearRampToValueAtTime(135, 2.2);

  lfo.frequency.value = 5.2;
  lfoGain.gain.value = 4;
  lfo.connect(lfoGain).connect(osc.frequency);

  filter.type = 'bandpass';
  filter.frequency.value = 650;
  filter.Q.value = 2.5;

  master.gain.setValueAtTime(0.01, 0);
  master.gain.linearRampToValueAtTime(0.35, 0.2);
  master.gain.setValueAtTime(0.35, 2.5);
  master.gain.linearRampToValueAtTime(0.001, 3.0);

  osc.connect(filter).connect(master).connect(offline.destination);
  osc.start();
  lfo.start();
  osc.stop(duration);
  lfo.stop(duration);

  const rendered = await offline.startRendering();
  const wavBlob = audioBufferToWavBlob(rendered);
  await analyzeAndPreviewBlob(wavBlob);
  showToast('Sampel demo berhasil dibuat!');
});

const SAMPLE_PROMPTS = [
  'Halo, ini adalah sampel suara saya untuk studio buatan. Saya berbicara dengan nada yang tenang, jelas, dan alami. Hari ini cuacanya cerah, dan saya siap membuat narasi maupun musik menggunakan suara saya sendiri.',
  'Selamat malam semuanya. Di episode kali ini, kita akan membahas bagaimana teknologi kecerdasan buatan bisa membantu kita membuat konten audio dan musik dengan lebih cepat dan kreatif.',
  'Satu, dua, tiga, tes vokal. Suara rendah, nada sedang, dan intonasi tinggi semuanya terdengar jernih. Jangan lupa tersenyum saat berbicara agar warna suara terdengar hangat.'
];
let promptIdx = 0;

$('btnPastePrompt').addEventListener('click', async () => {
  try {
    const clip = await navigator.clipboard.readText();
    if (!clip) return showToast('Clipboard kosong.');
    $('readingPromptText').value = clip;
    showToast('Teks panduan berhasil di-paste!');
  } catch {
    $('readingPromptText').focus();
    showToast('Izin clipboard ditolak browser. Tekan lama di kotak teks lalu pilih Tempel.');
  }
});

$('btnClearPrompt').addEventListener('click', () => {
  $('readingPromptText').value = '';
  $('readingPromptText').focus();
  showToast('Teks panduan dibersihkan.');
});

$('btnNextPrompt').addEventListener('click', () => {
  promptIdx = (promptIdx + 1) % SAMPLE_PROMPTS.length;
  $('readingPromptText').value = SAMPLE_PROMPTS[promptIdx];
});

$('btnSaveProfile').addEventListener('click', async () => {
  if (!state.pendingBlob) return;
  const form = new FormData();
  form.append('name', $('profileName').value.trim() || 'Suara Saya');
  form.append('pitchHz', state.pendingMeta.pitchHz);
  form.append('voiceType', state.pendingMeta.voiceType);
  form.append('duration', state.pendingMeta.duration);
  form.append('referenceText', $('readingPromptText').value.trim());
  form.append('audio', state.pendingBlob, 'voice_sample.wav');

  const res = await fetch('/api/profiles', { method: 'POST', body: form });
  if (!res.ok) {
    showToast('Gagal menyimpan profil suara.');
    return;
  }
  showToast('Profil suara tersimpan di server Node.js!');
  $('previewProfileBox').classList.add('hidden');
  state.pendingBlob = null;
  await loadProfiles();
});

// TAB 2: PEMBACA NARASI
function loadBrowserVoices() {
  if (!('speechSynthesis' in window)) return;
  const voices = window.speechSynthesis.getVoices();
  const select = $('browserVoiceSelect');
  if (!voices.length) {
    select.innerHTML = '<option value="">Default Sistem</option>';
    return;
  }

  voices.sort((a, b) => {
    const aId = a.lang.toLowerCase().startsWith('id') ? -1 : 0;
    const bId = b.lang.toLowerCase().startsWith('id') ? -1 : 0;
    return aId - bId;
  });

  select.innerHTML = voices
    .map((v, i) => `<option value="${i}">${escapeHtml(v.name)} (${v.lang})</option>`)
    .join('');
}

if ('speechSynthesis' in window) {
  loadBrowserVoices();
  window.speechSynthesis.onvoiceschanged = loadBrowserVoices;
}

function syncPitchFromSelectedProfile() {
  const id = $('narratorProfile').value;
  const profile = state.profiles.find((p) => p.id === id);
  if (!profile) return;
  const pitchRatio = Math.min(1.5, Math.max(0.7, profile.pitchHz / 155));
  $('ttsPitch').value = pitchRatio.toFixed(2);
  $('ttsPitchVal').textContent = pitchRatio.toFixed(2);
}

$('narratorProfile').addEventListener('change', syncPitchFromSelectedProfile);
$('ttsPitch').addEventListener('input', (e) => ($('ttsPitchVal').textContent = Number(e.target.value).toFixed(2)));
$('ttsRate').addEventListener('input', (e) => ($('ttsRateVal').textContent = Number(e.target.value).toFixed(2)));

const ttsState = {
  chunks: [],
  index: 0,
  active: false,
  paused: false
};

function updateNarrationStats() {
  const text = $('narrationText').value.trim();
  const words = text ? text.split(/\s+/).length : 0;
  const rate = Number($('ttsRate').value) || 1;
  const estMinutes = Math.max(0, Math.round((words / (130 * rate)) * 10) / 10);
  $('narrationStats').textContent = `${words.toLocaleString('id-ID')} kata • Estimasi durasi ~${estMinutes} menit (Auto-Chunking aktif)`;
}

function splitTextIntoChunks(text, maxLen = 180) {
  const paragraphs = text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];

  for (const para of paragraphs) {
    const sentences = para.match(/[^.!?]+[.!?]*\s*/g) || [para];
    let current = '';
    for (const s of sentences) {
      if ((current + s).length <= maxLen) {
        current += s;
      } else {
        if (current.trim()) chunks.push(current.trim());
        if (s.length <= maxLen) {
          current = s;
        } else {
          // Pecah kalimat super panjang berdasarkan spasi
          const words = s.split(/\s+/);
          current = '';
          for (const w of words) {
            if ((current + ' ' + w).trim().length <= maxLen) {
              current = (current + ' ' + w).trim();
            } else {
              if (current) chunks.push(current);
              current = w;
            }
          }
        }
      }
    }
    if (current.trim()) chunks.push(current.trim());
  }
  return chunks;
}

function updateNarrationProgress() {
  const total = ttsState.chunks.length || 1;
  const done = Math.min(ttsState.index, total);
  const pct = Math.round((done / total) * 100);
  $('narrationProgressText').textContent = ttsState.paused
    ? `Dijeda pada bagian ${done + 1} / ${total}`
    : `Membaca bagian ${Math.min(done + 1, total)} / ${total}`;
  $('narrationProgressPct').textContent = `${pct}%`;
  $('narrationProgressBar').style.width = `${pct}%`;
}

function speakNextChunk() {
  if (!ttsState.active || ttsState.paused) return;
  if (ttsState.index >= ttsState.chunks.length) {
    ttsState.active = false;
    $('btnPauseSpeak').disabled = true;
    $('btnPauseSpeak').textContent = '⏸ Jeda';
    $('narrationProgressText').textContent = `Selesai membaca ${ttsState.chunks.length} bagian.`;
    $('narrationProgressPct').textContent = '100%';
    $('narrationProgressBar').style.width = '100%';
    showToast('Narasi selesai dibacakan.');
    return;
  }

  updateNarrationProgress();
  const utter = new SpeechSynthesisUtterance(ttsState.chunks[ttsState.index]);
  const voices = window.speechSynthesis.getVoices();
  const idx = Number($('browserVoiceSelect').value);
  if (voices[idx]) utter.voice = voices[idx];
  utter.lang = utter.voice?.lang || 'id-ID';
  utter.pitch = Number($('ttsPitch').value);
  utter.rate = Number($('ttsRate').value);

  utter.onend = () => {
    if (!ttsState.active || ttsState.paused) return;
    ttsState.index += 1;
    speakNextChunk();
  };

  utter.onerror = () => {
    if (!ttsState.active || ttsState.paused) return;
    ttsState.active = false;
    $('btnPauseSpeak').disabled = true;
    $('narrationProgressBox').classList.add('hidden');
    showToast('Suara browser HP tidak aktif, mengalihkan ke Preview MP3...');
    $('btnSpeakFreeServer').click();
  };

  window.speechSynthesis.speak(utter);
}

$('narrationText').addEventListener('input', updateNarrationStats);
$('ttsRate').addEventListener('input', updateNarrationStats);

$('btnPasteText').addEventListener('click', async () => {
  try {
    const clip = await navigator.clipboard.readText();
    if (!clip) {
      showToast('Clipboard kosong.');
      return;
    }
    $('narrationText').value = clip;
    updateNarrationStats();
    showToast('Naskah berhasil di-paste!');
  } catch {
    $('narrationText').focus();
    showToast('Izin clipboard ditolak browser. Tekan lama di kotak teks lalu pilih Tempel.');
  }
});

$('btnClearText').addEventListener('click', () => {
  $('narrationText').value = '';
  $('narrationText').focus();
  updateNarrationStats();
  showToast('Kotak teks dibersihkan.');
});

$('btnSampleText').addEventListener('click', () => {
  $('narrationText').value =
    'Halo semuanya! Ini adalah percobaan studio suara buatan berbasis Node.js.\n\nDengan fitur Auto-Chunking ini, Anda bisa menempelkan naskah narasi panjang hingga 1 jam atau puluhan ribu kata. Sistem akan memecah teks per kalimat secara otomatis dan membacakannya berurutan tanpa terputus.';
  updateNarrationStats();
});

function renderNarrationPreview(data) {
  const box = $('aiNarrateResult');
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="label-between">
      <strong>🎧 Review Preview (${escapeHtml(data.title)})</strong>
    </div>
    <p class="hint" style="margin:6px 0 8px;">Dengarkan dulu hasilnya. Jika pitch atau kecepatan kurang pas, ubah slider di atas lalu klik Preview lagi.</p>
    <audio controls autoplay src="${data.audioUrl}" style="margin-bottom:10px;"></audio>
    <div class="action-row">
      <button id="btnConfirmNarration" class="btn btn-primary" type="button">✅ Fixkan &amp; Simpan untuk Download</button>
    </div>
  `;

  $('btnConfirmNarration').addEventListener('click', async () => {
    const confirmBtn = $('btnConfirmNarration');
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Menyimpan...';
    try {
      const res = await fetch('/api/exports/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: data.filename,
          title: data.title,
          type: data.type,
          profileName: data.profileName
        })
      });
      const saved = await res.json();
      if (!res.ok) {
        showToast(saved.error || 'Gagal menyimpan.');
        confirmBtn.disabled = false;
        confirmBtn.textContent = '✅ Fixkan & Simpan untuk Download';
        return;
      }
      box.innerHTML = `
        <div class="label-between">
          <strong>✅ Tersimpan (${escapeHtml(saved.title)})</strong>
          <a class="btn-link" href="${saved.audioUrl}" download="${saved.filename}">⬇ Download Audio</a>
        </div>
        <audio controls src="${saved.audioUrl}" style="margin-top:8px;"></audio>
      `;
      showToast('Narasi difixkan dan siap di-download!');
      await loadExports();
    } catch (err) {
      showToast(`Gagal: ${err.message}`);
      confirmBtn.disabled = false;
      confirmBtn.textContent = '✅ Fixkan & Simpan untuk Download';
    }
  });
}

$('btnSpeakFreeServer').addEventListener('click', async () => {
  const text = $('narrationText').value.trim();
  if (!text) return showToast('Masukkan teks narasi terlebih dahulu.');

  const profileId = $('narratorProfile').value;
  const voiceName = $('neuralVoiceSelect').value;
  const rate = Number($('ttsRate').value) || 1.0;
  const pitch = Number($('ttsPitch').value) || 1.0;
  const box = $('aiNarrateResult');
  const btn = $('btnSpeakFreeServer');

  btn.disabled = true;
  btn.textContent = '⏳ Membuat Preview...';
  box.classList.remove('hidden');
  box.innerHTML = '⏳ Sedang membuat audio preview (Neural Gratis)...';

  try {
    const res = await fetch('/api/tts/free', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, profileId, voiceName, rate, pitch, preview: true })
    });
    const data = await res.json();
    if (!res.ok) {
      box.innerHTML = `<strong>Gagal:</strong> ${escapeHtml(data.error || 'Terjadi kesalahan')}`;
      return;
    }
    renderNarrationPreview(data);
  } catch (err) {
    box.innerHTML = `Gagal memproses: ${escapeHtml(err.message)}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '🔊 Preview Narasi MP3 (Cek Suara)';
  }
});

$('btnSpeakBrowser').addEventListener('click', () => {
  if (!('speechSynthesis' in window)) {
    showToast('Browser ini tidak mendukung Web Speech API.');
    return;
  }
  const text = $('narrationText').value.trim();
  if (!text) return showToast('Masukkan teks narasi terlebih dahulu.');

  const wasActive = window.speechSynthesis.speaking || window.speechSynthesis.pending;
  if (wasActive) window.speechSynthesis.cancel();

  ttsState.chunks = splitTextIntoChunks(text);
  ttsState.index = 0;
  ttsState.active = true;
  ttsState.paused = false;

  $('narrationProgressBox').classList.remove('hidden');
  $('btnPauseSpeak').disabled = false;
  $('btnPauseSpeak').textContent = '⏸ Jeda';
  setTimeout(() => speakNextChunk(), wasActive ? 90 : 0);
});

$('btnPauseSpeak').addEventListener('click', () => {
  if (!ttsState.active) return;
  if (!ttsState.paused) {
    ttsState.paused = true;
    window.speechSynthesis.cancel();
    $('btnPauseSpeak').textContent = '▶ Lanjut';
    updateNarrationProgress();
  } else {
    ttsState.paused = false;
    $('btnPauseSpeak').textContent = '⏸ Jeda';
    speakNextChunk();
  }
});

$('btnStopSpeak').addEventListener('click', () => {
  ttsState.active = false;
  ttsState.paused = false;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  $('btnPauseSpeak').disabled = true;
  $('btnPauseSpeak').textContent = '⏸ Jeda';
  $('narrationProgressBox').classList.add('hidden');
});

updateNarrationStats();

if ($('btnNarrateFish')) {
  $('btnNarrateFish').addEventListener('click', async () => {
    const profileId = $('narratorProfile').value;
    const text = $('narrationText').value.trim();
    const box = $('aiNarrateResult');
    const btn = $('btnNarrateFish');
    if (!text) return showToast('Masukkan teks narasi terlebih dahulu.');

    btn.disabled = true;
    btn.textContent = '⏳ Memproses Fish Clone...';
    box.classList.remove('hidden');
    box.innerHTML = '⏳ Sedang memproses kloning suara via Fish Audio API (Bahasa Indonesia)...';

    try {
      const res = await fetch('/api/fish/narrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId,
          text,
          rate: Number($('ttsRate').value) || 1.0,
          preview: true
        })
      });
      const raw = await res.text();
      let data = null;
      try {
        data = JSON.parse(raw);
      } catch {
        box.innerHTML = `<strong>Gagal (HTTP ${res.status}):</strong> Respon server tidak valid.`;
        return;
      }
      if (!res.ok) {
        box.innerHTML = `<strong>Fish Audio Error:</strong> ${escapeHtml(data.error || 'Terjadi kesalahan')}<br><small>${escapeHtml(data.hint || '')}</small>`;
        return;
      }
      renderNarrationPreview(data);
    } catch (err) {
      box.innerHTML = `Gagal memproses: ${escapeHtml(err.message)}`;
    } finally {
      btn.disabled = false;
      btn.textContent = '🐟 Preview Fish Clone (Fasih ID)';
    }
  });
}

$('btnNarrateAI').addEventListener('click', async () => {
  const profileId = $('narratorProfile').value;
  const text = $('narrationText').value.trim();
  const box = $('aiNarrateResult');
  const btn = $('btnNarrateAI');
  if (!text) return showToast('Masukkan teks narasi terlebih dahulu.');

  btn.disabled = true;
  btn.textContent = '⏳ Memproses AI Clone...';
  box.classList.remove('hidden');
  box.innerHTML = '⏳ Sedang memproses suara kloning AI (proses pertama butuh ~30–60 detik untuk mengunduh model)...';

  try {
    const res = await fetch('/api/ai/narrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId,
        text,
        language: 'id',
        rate: Number($('ttsRate').value) || 1.0,
        pitch: Number($('ttsPitch').value) || 1.0,
        preview: true
      })
    });
    const raw = await res.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      box.innerHTML = `<strong>⏳ Proses AI terlalu lama / terputus (HTTP ${res.status}):</strong> Server Colab mungkin sedang mengunduh model pertama kali atau runtime terputus. Cek status <strong>Worker ✅</strong> lalu klik Preview lagi.`;
      return;
    }
    if (!res.ok) {
      box.innerHTML = `<strong>Worker Error:</strong> ${escapeHtml(data.error || 'Terjadi kesalahan')}<br><small>${escapeHtml(data.hint || '')}</small>`;
      return;
    }
    renderNarrationPreview(data);
  } catch (err) {
    box.innerHTML = `Gagal memproses: ${escapeHtml(err.message)}`;
  } finally {
    btn.disabled = false;
    btn.textContent = '🤖 Preview AI Voice Clone (Colab/PC)';
  }
});

// TAB 3: STUDIO MUSIK & MIXER
$('beatPreset').addEventListener('change', (e) => {
  $('uploadMusicRow').classList.toggle('hidden', e.target.value !== 'upload');
});

$('volVocal').addEventListener('input', (e) => ($('volVocalVal').textContent = `${Math.round(e.target.value * 100)}%`));
$('volMusic').addEventListener('input', (e) => ($('volMusicVal').textContent = `${Math.round(e.target.value * 100)}%`));
$('vocalRate').addEventListener('input', (e) => ($('vocalRateVal').textContent = `${Number(e.target.value).toFixed(2)}x`));
$('reverbMix').addEventListener('input', (e) => ($('reverbVal').textContent = `${Math.round(e.target.value * 100)}%`));

function createImpulseResponse(ctx, duration = 1.6, decay = 2.4) {
  const length = ctx.sampleRate * duration;
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

// Built-in Free Beat Synthesizer
function scheduleBeatTrack(ctx, dest, preset, totalDuration) {
  const bpm = preset === 'lofi' ? 85 : preset === 'pop' ? 100 : 118;
  const stepSec = 60 / bpm / 2; // 8th notes
  const chords =
    preset === 'lofi'
      ? [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0]]
      : preset === 'pop'
      ? [[261.63, 329.63, 392.0], [196.0, 246.94, 293.66], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63]]
      : [[130.81, 196.0, 261.63], [155.56, 233.08, 311.13]];

  const totalSteps = Math.floor(totalDuration / stepSec);
  for (let s = 0; s < totalSteps; s++) {
    const t = s * stepSec;
    // Kick on 0, 4
    if (s % 4 === 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(0.6, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.2);
    }
    // Snare/Clap on 4, 12
    if (s % 8 === 4) {
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = buf;
      g.gain.setValueAtTime(0.22, t);
      src.connect(g).connect(dest);
      src.start(t);
    }
    // Chord pad every 8 steps
    if (s % 8 === 0) {
      const chord = chords[Math.floor(s / 8) % chords.length];
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = preset === 'synth' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.08, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 7.8);
        osc.connect(g).connect(dest);
        osc.start(t);
        osc.stop(t + stepSec * 8);
      });
    }
  }
}

async function buildMixGraph(isOffline = false) {
  const profileId = $('musicProfile').value;
  const profile = state.profiles.find((p) => p.id === profileId);
  if (!profile) throw new Error('Pilih atau rekam profil suara terlebih dahulu.');

  const preset = $('beatPreset').value;
  let musicBuffer = null;

  const tempCtx = new (window.AudioContext || window.webkitAudioContext)();
  const vocalRes = await fetch(profile.audioUrl);
  const vocalArr = await vocalRes.arrayBuffer();
  const vocalBuffer = await tempCtx.decodeAudioData(vocalArr);

  if (preset === 'upload') {
    const file = $('uploadMusicFile').files[0];
    if (!file) {
      tempCtx.close();
      throw new Error('Pilih file musik upload terlebih dahulu.');
    }
    musicBuffer = await tempCtx.decodeAudioData(await file.arrayBuffer());
  }
  tempCtx.close();

  const vocalRate = Number($('vocalRate').value);
  const vocalDur = vocalBuffer.duration / vocalRate;
  const totalDur = Math.max(vocalDur, musicBuffer ? Math.min(musicBuffer.duration, 45) : Math.max(8, vocalDur + 2));

  const ctx = isOffline
    ? new OfflineAudioContext(2, Math.ceil(44100 * totalDur), 44100)
    : new (window.AudioContext || window.webkitAudioContext)();

  // Vocal chain
  const vSrc = ctx.createBufferSource();
  vSrc.buffer = vocalBuffer;
  vSrc.playbackRate.value = vocalRate;

  const vGain = ctx.createGain();
  vGain.gain.value = Number($('volVocal').value);

  const convolver = ctx.createConvolver();
  convolver.buffer = createImpulseResponse(ctx);
  const reverbGain = ctx.createGain();
  reverbGain.gain.value = Number($('reverbMix').value);

  vSrc.connect(vGain);
  vGain.connect(ctx.destination);
  vGain.connect(convolver).connect(reverbGain).connect(ctx.destination);
  vSrc.start(0);

  // Music chain
  const mGain = ctx.createGain();
  mGain.gain.value = Number($('volMusic').value);
  mGain.connect(ctx.destination);

  if (musicBuffer) {
    const mSrc = ctx.createBufferSource();
    mSrc.buffer = musicBuffer;
    mSrc.connect(mGain);
    mSrc.start(0);
  } else {
    scheduleBeatTrack(ctx, mGain, preset, totalDur);
  }

  return { ctx, totalDur, profile };
}

function stopMixPlayback() {
  clearTimeout(state.mixStopTimeout);
  if (state.mixCtx) {
    state.mixCtx.close().catch(() => {});
    state.mixCtx = null;
  }
  state.mixPlaying = false;
}

$('btnPlayMix').addEventListener('click', async () => {
  stopMixPlayback();
  try {
    const { ctx, totalDur } = await buildMixGraph(false);
    state.mixCtx = ctx;
    state.mixPlaying = true;
    showToast('Memutar preview mix...');
    state.mixStopTimeout = setTimeout(() => {
      stopMixPlayback();
    }, totalDur * 1000);
  } catch (err) {
    showToast(err.message);
  }
});

$('btnStopMix').addEventListener('click', () => {
  stopMixPlayback();
  showToast('Pemutaran dihentikan.');
});

$('btnExportMix').addEventListener('click', async () => {
  try {
    showToast('Merender audio studio ke WAV...');
    const { ctx, profile } = await buildMixGraph(true);
    const renderedBuffer = await ctx.startRendering();
    const wavBlob = audioBufferToWavBlob(renderedBuffer);

    const form = new FormData();
    form.append('title', `Mix Musik (${profile.name})`);
    form.append('type', 'music');
    form.append('profileName', profile.name);
    form.append('audio', wavBlob, 'studio_mix.wav');

    const res = await fetch('/api/exports', { method: 'POST', body: form });
    if (!res.ok) throw new Error('Gagal menyimpan hasil export.');
    showToast('Berhasil! Hasil WAV tersimpan di sidebar kanan.');
    await loadExports();
  } catch (err) {
    showToast(err.message);
  }
});

// Optional AI Song Cover
$('btnRunAICover').addEventListener('click', async () => {
  const profileId = $('musicProfile').value;
  const songFile = $('aiCoverSongFile').files[0];
  const box = $('aiCoverResult');
  box.classList.remove('hidden');

  if (!songFile) {
    box.innerHTML = 'Pilih file lagu terlebih dahulu.';
    return;
  }

  box.innerHTML = '⏳ Mengirim ke RVC AI Worker...';
  const form = new FormData();
  form.append('profileId', profileId);
  form.append('song', songFile);

  try {
    const res = await fetch('/api/ai/cover', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) {
      box.innerHTML = `<strong>Mode AI Worker belum aktif:</strong> ${escapeHtml(data.error)}<br><small>${escapeHtml(data.hint || '')}</small>`;
      return;
    }
    box.innerHTML = `<div class="label-between"><strong>Berhasil! (AI Cover)</strong><a class="btn-link" href="${data.audioUrl}" download="${data.filename}">⬇ Download WAV</a></div><audio controls src="${data.audioUrl}" style="margin-top:8px;"></audio>`;
    await loadExports();
  } catch (err) {
    box.innerHTML = `Gagal: ${escapeHtml(err.message)}`;
  }
});

// Encode AudioBuffer -> WAV Blob
function audioBufferToWavBlob(buffer) {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2 + 44;
  const out = new ArrayBuffer(length);
  const view = new DataView(out);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + buffer.length * numChannels * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, buffer.length * numChannels * 2, true);

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      let sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([view], { type: 'audio/wav' });
}

// THEME SWITCHER
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('tenzu_theme', theme);
  if ($('themeSelect')) $('themeSelect').value = theme;
}

const savedTheme = localStorage.getItem('tenzu_theme') || 'midnight';
applyTheme(savedTheme);
if ($('themeSelect')) {
  $('themeSelect').addEventListener('change', (e) => {
    applyTheme(e.target.value);
    scheduleSaveSettings();
  });
}

// PERSISTENT SETTINGS (Auto-saved to ~/.tenzu-voice-data/settings.json)
let saveSettingsTimer = null;
let isRestoringSettings = false;

function collectScenesData() {
  return Array.from(document.querySelectorAll('.scene-card')).map((card) => ({
    title: card.querySelector('.scene-title-input')?.value || '',
    profileId: card.querySelector('.scene-profile-select')?.value || '',
    engine: card.querySelector('.scene-engine-select')?.value || 'ai',
    pitch: Number(card.querySelector('.scene-pitch-input')?.value) || 1.0,
    rate: Number(card.querySelector('.scene-rate-input')?.value) || 1.0,
    text: card.querySelector('.scene-text-input')?.value || ''
  }));
}

function scheduleSaveSettings() {
  if (isRestoringSettings) return;
  clearTimeout(saveSettingsTimer);
  saveSettingsTimer = setTimeout(async () => {
    const payload = {
      theme: $('themeSelect')?.value || 'midnight',
      ttsPitch: Number($('ttsPitch')?.value) || 1.0,
      ttsRate: Number($('ttsRate')?.value) || 1.0,
      neuralVoice: $('neuralVoiceSelect')?.value || '',
      narrationText: $('narrationText')?.value || '',
      beatPreset: $('beatPreset')?.value || 'lofi',
      volVocal: Number($('volVocal')?.value) || 1.0,
      volMusic: Number($('volMusic')?.value) || 0.75,
      vocalRate: Number($('vocalRate')?.value) || 1.0,
      reverbMix: Number($('reverbMix')?.value) || 0.25,
      scenes: collectScenesData()
    };
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch {
      // ignore offline save error
    }
  }, 500);
}

// TAB 3: MULTI-ADEGAN (MULTIPLE SUARA, HASIL TERPISAH)
const scenesState = {
  counter: 0,
  items: []
};

function getProfileOptionsHtml(selectedId = '') {
  if (!state.profiles.length) {
    return '<option value="">-- Rekam Profil di Tab 1 --</option>';
  }
  return state.profiles
    .map(
      (p) =>
        `<option value="${p.id}" ${p.id === selectedId ? 'selected' : ''}>${escapeHtml(p.name)} (${p.voiceType})</option>`
    )
    .join('');
}

function refreshSceneVoiceOptions() {
  document.querySelectorAll('.scene-profile-select').forEach((sel) => {
    const prev = sel.dataset.savedProfile || sel.value;
    sel.innerHTML = getProfileOptionsHtml(prev);
    if (prev) sel.value = prev;
  });
}

function addSceneCard(initialTitle = '', initialText = '', saved = null) {
  scenesState.counter += 1;
  const num = scenesState.counter;
  const sceneId = `scene_${Date.now()}_${num}`;
  const title = saved?.title || initialTitle || `Adegan ${num}`;
  const text = saved?.text ?? initialText;
  const engine = saved?.engine || 'ai';
  const pitch = saved?.pitch ?? 1.0;
  const rate = saved?.rate ?? 1.0;
  const profileId = saved?.profileId || '';

  const card = document.createElement('div');
  card.className = 'scene-card';
  card.dataset.sceneId = sceneId;
  card.innerHTML = `
    <div class="scene-card-header">
      <span class="scene-badge">#${num}</span>
      <input type="text" class="scene-title-input" value="${escapeHtml(title)}" placeholder="Nama Adegan" />
      <button type="button" class="btn-link scene-remove-btn">Hapus</button>
    </div>
    <div class="two-col">
      <div>
        <label>Profil Suara</label>
        <select class="scene-profile-select" data-saved-profile="${escapeHtml(profileId)}">${getProfileOptionsHtml(profileId)}</select>
      </div>
      <div>
        <label>Mesin Suara</label>
        <select class="scene-engine-select">
          <option value="fish" ${engine === 'fish' ? 'selected' : ''}>🐟 Fish Audio Clone (Fasih ID)</option>
          <option value="ai" ${engine === 'ai' ? 'selected' : ''}>🤖 AI Voice Clone (Colab)</option>
          <option value="free-auto" ${engine === 'free-auto' ? 'selected' : ''}>🔊 Neural Gratis MP3 (Otomatis)</option>
          <option value="id-ID-ArdiNeural" ${engine === 'id-ID-ArdiNeural' ? 'selected' : ''}>🔊 Neural Gratis MP3 (Ardi - Pria)</option>
          <option value="id-ID-GadisNeural" ${engine === 'id-ID-GadisNeural' ? 'selected' : ''}>🔊 Neural Gratis MP3 (Gadis - Wanita)</option>
        </select>
      </div>
    </div>
    <div class="sliders-row" style="margin-bottom:0;">
      <div class="slider-item">
        <label>Pitch: <span class="scene-pitch-val">${Number(pitch).toFixed(2)}</span></label>
        <input class="scene-pitch-input" type="range" min="0.6" max="1.6" step="0.05" value="${Number(pitch).toFixed(2)}" />
      </div>
      <div class="slider-item">
        <label>Kecepatan: <span class="scene-rate-val">${Number(rate).toFixed(2)}</span></label>
        <input class="scene-rate-input" type="range" min="0.6" max="1.5" step="0.05" value="${Number(rate).toFixed(2)}" />
      </div>
    </div>
    <div>
      <div class="label-between" style="margin-bottom:6px;">
        <label style="margin:0;">Naskah ${escapeHtml(title)}</label>
        <div style="display:flex; gap:6px;">
          <button type="button" class="btn btn-outline btn-sm scene-paste-btn">📋 Paste</button>
          <button type="button" class="btn btn-outline btn-sm scene-clear-btn">🗑️ Bersihkan</button>
        </div>
      </div>
      <textarea class="scene-text-input" rows="3" placeholder="Tempelkan naskah untuk ${escapeHtml(title)}...">${escapeHtml(text)}</textarea>
    </div>
    <div class="action-row">
      <button type="button" class="btn btn-primary btn-sm scene-gen-btn">▶ Buat Audio Adegan Ini</button>
      <span class="list-item-meta scene-status-text"></span>
    </div>
    <div class="scene-output hidden"></div>
  `;

  card.querySelector('.scene-pitch-input').addEventListener('input', (e) => {
    card.querySelector('.scene-pitch-val').textContent = Number(e.target.value).toFixed(2);
    scheduleSaveSettings();
  });
  card.querySelector('.scene-rate-input').addEventListener('input', (e) => {
    card.querySelector('.scene-rate-val').textContent = Number(e.target.value).toFixed(2);
    scheduleSaveSettings();
  });
  card.querySelector('.scene-title-input').addEventListener('input', scheduleSaveSettings);
  card.querySelector('.scene-profile-select').addEventListener('change', (e) => {
    e.target.dataset.savedProfile = e.target.value;
    scheduleSaveSettings();
  });
  card.querySelector('.scene-engine-select').addEventListener('change', scheduleSaveSettings);
  card.querySelector('.scene-text-input').addEventListener('input', scheduleSaveSettings);

  card.querySelector('.scene-remove-btn').addEventListener('click', () => {
    card.remove();
    scheduleSaveSettings();
  });

  card.querySelector('.scene-paste-btn').addEventListener('click', async () => {
    const ta = card.querySelector('.scene-text-input');
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) return showToast('Clipboard kosong.');
      ta.value = clip;
      scheduleSaveSettings();
      showToast('Naskah di-paste ke adegan.');
    } catch {
      ta.focus();
      showToast('Tekan lama di kotak teks lalu pilih Tempel.');
    }
  });

  card.querySelector('.scene-clear-btn').addEventListener('click', () => {
    const ta = card.querySelector('.scene-text-input');
    ta.value = '';
    ta.focus();
    scheduleSaveSettings();
  });

  card.querySelector('.scene-gen-btn').addEventListener('click', () => generateSingleScene(card));

  $('scenesContainer').appendChild(card);
}

async function generateSingleScene(card) {
  const title = card.querySelector('.scene-title-input').value.trim() || 'Adegan';
  const profileId = card.querySelector('.scene-profile-select').value;
  const engine = card.querySelector('.scene-engine-select').value;
  const pitch = Number(card.querySelector('.scene-pitch-input').value) || 1.0;
  const rate = Number(card.querySelector('.scene-rate-input').value) || 1.0;
  const text = card.querySelector('.scene-text-input').value.trim();
  const btn = card.querySelector('.scene-gen-btn');
  const statusEl = card.querySelector('.scene-status-text');
  const outEl = card.querySelector('.scene-output');

  if (!text) {
    statusEl.textContent = '⚠️ Naskah masih kosong.';
    return false;
  }

  btn.disabled = true;
  btn.textContent = '⏳ Memproses...';
  statusEl.textContent = engine === 'ai' ? 'Menghubungi AI Worker...' : 'Membuat audio MP3...';

  try {
    let endpoint = '/api/tts/free';
    let payload = {
      text,
      profileId,
      voiceName: engine === 'free-auto' ? '' : engine,
      rate,
      pitch,
      preview: false,
      sceneTitle: title
    };

    if (engine === 'fish') {
      endpoint = '/api/fish/narrate';
      payload = {
        profileId,
        text,
        rate,
        preview: false,
        sceneTitle: title
      };
    } else if (engine === 'ai') {
      endpoint = '/api/ai/narrate';
      payload = {
        profileId,
        text,
        language: 'id',
        rate,
        pitch,
        preview: false,
        sceneTitle: title
      };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const raw = await res.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      statusEl.textContent = `❌ Timeout / Worker terputus (HTTP ${res.status}).`;
      return false;
    }

    if (!res.ok) {
      statusEl.textContent = `❌ ${data.error || 'Gagal membuat audio'}`;
      return false;
    }

    statusEl.textContent = '✅ Selesai!';
    outEl.classList.remove('hidden');
    outEl.innerHTML = `
      <div class="label-between">
        <strong>✅ ${escapeHtml(data.title)}</strong>
        <a class="btn-link" href="${data.audioUrl}" download="${data.filename}">⬇ Download</a>
      </div>
      <audio controls src="${data.audioUrl}"></audio>
    `;
    await loadExports();
    return true;
  } catch (err) {
    statusEl.textContent = `❌ ${err.message}`;
    return false;
  } finally {
    btn.disabled = false;
    btn.textContent = '▶ Buat Audio Adegan Ini';
  }
}

$('btnAddScene').addEventListener('click', () => {
  addSceneCard();
  scheduleSaveSettings();
});

$('btnGenerateAllScenes').addEventListener('click', async () => {
  const cards = Array.from(document.querySelectorAll('.scene-card')).filter(
    (c) => c.querySelector('.scene-text-input').value.trim().length > 0
  );
  if (!cards.length) {
    return showToast('Isi minimal 1 naskah adegan terlebih dahulu.');
  }

  const batchBtn = $('btnGenerateAllScenes');
  const progBox = $('scenesBatchProgress');
  batchBtn.disabled = true;
  progBox.classList.remove('hidden');

  let okCount = 0;
  for (let i = 0; i < cards.length; i++) {
    const title = cards[i].querySelector('.scene-title-input').value.trim() || `Adegan ${i + 1}`;
    const pct = Math.round((i / cards.length) * 100);
    $('scenesBatchText').textContent = `Memproses ${title} (${i + 1}/${cards.length})...`;
    $('scenesBatchPct').textContent = `${pct}%`;
    $('scenesBatchBar').style.width = `${pct}%`;

    const ok = await generateSingleScene(cards[i]);
    if (ok) okCount += 1;
  }

  $('scenesBatchText').textContent = `Selesai! ${okCount} dari ${cards.length} adegan berhasil dibuat terpisah.`;
  $('scenesBatchPct').textContent = '100%';
  $('scenesBatchBar').style.width = '100%';
  batchBtn.disabled = false;
  showToast(`${okCount} audio adegan terpisah siap di-download!`);
});

// Auto-save global sliders & inputs
['ttsPitch', 'ttsRate', 'neuralVoiceSelect', 'narrationText', 'beatPreset', 'volVocal', 'volMusic', 'vocalRate', 'reverbMix'].forEach((id) => {
  const el = $(id);
  if (el) {
    el.addEventListener('input', scheduleSaveSettings);
    el.addEventListener('change', scheduleSaveSettings);
  }
});

async function loadSavedSettings() {
  isRestoringSettings = true;
  try {
    const res = await fetch('/api/settings');
    const s = await res.json();
    if (s.theme) applyTheme(s.theme);
    if (s.ttsPitch != null) {
      $('ttsPitch').value = s.ttsPitch;
      $('ttsPitchVal').textContent = Number(s.ttsPitch).toFixed(2);
    }
    if (s.ttsRate != null) {
      $('ttsRate').value = s.ttsRate;
      $('ttsRateVal').textContent = Number(s.ttsRate).toFixed(2);
    }
    if (s.neuralVoice != null) $('neuralVoiceSelect').value = s.neuralVoice;
    if (s.narrationText) {
      $('narrationText').value = s.narrationText;
      updateNarrationStats();
    }
    if (s.beatPreset) {
      $('beatPreset').value = s.beatPreset;
      $('uploadMusicRow').classList.toggle('hidden', s.beatPreset !== 'upload');
    }
    if (s.volVocal != null) {
      $('volVocal').value = s.volVocal;
      $('volVocalVal').textContent = `${Math.round(s.volVocal * 100)}%`;
    }
    if (s.volMusic != null) {
      $('volMusic').value = s.volMusic;
      $('volMusicVal').textContent = `${Math.round(s.volMusic * 100)}%`;
    }
    if (s.vocalRate != null) {
      $('vocalRate').value = s.vocalRate;
      $('vocalRateVal').textContent = `${Number(s.vocalRate).toFixed(2)}x`;
    }
    if (s.reverbMix != null) {
      $('reverbMix').value = s.reverbMix;
      $('reverbVal').textContent = `${Math.round(s.reverbMix * 100)}%`;
    }

    $('scenesContainer').innerHTML = '';
    scenesState.counter = 0;
    if (Array.isArray(s.scenes) && s.scenes.length) {
      s.scenes.forEach((sc, idx) => addSceneCard(`Adegan ${idx + 1}`, '', sc));
    } else {
      for (let i = 1; i <= 4; i++) addSceneCard(`Adegan ${i}`, '');
    }
  } catch {
    $('scenesContainer').innerHTML = '';
    scenesState.counter = 0;
    for (let i = 1; i <= 4; i++) addSceneCard(`Adegan ${i}`, '');
  } finally {
    isRestoringSettings = false;
  }
}

async function checkAutoConnectWorkerFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const workerParam = (params.get('worker') || '').trim();
  if (!workerParam) return;

  try {
    $('workerUrlInput').value = workerParam;
    showToast('Menghubungkan AI Worker secara otomatis...');
    const res = await fetch('/api/config/worker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: workerParam })
    });
    const data = await res.json();
    if (res.ok && data.aiWorkerOnline) {
      showToast('✅ AI Worker otomatis terhubung!');
    } else {
      showToast('URL Worker diterima, menunggu tunnel aktif...');
    }
  } catch {
    showToast('Gagal auto-connect worker.');
  } finally {
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

// TAB 4: SPEECH-TO-SPEECH / VOICE CHANGER
const stsState = {
  sourceBlob: null,
  sourceName: 'rekaman_sumber.wav',
  recorder: null,
  chunks: [],
  timerId: null,
  startMs: 0
};

const STS_PRESETS = {
  deep: { pitch: 0.82, bass: 8, echo: 0.15 },
  high: { pitch: 1.24, bass: -4, echo: 0.1 },
  radio: { pitch: 0.96, bass: 4, echo: 0.08 },
  horror: { pitch: 0.72, bass: 10, echo: 0.55 },
  robot: { pitch: 0.95, bass: 2, echo: 0.2 },
  chipmunk: { pitch: 1.5, bass: -8, echo: 0.05 }
};

function updateStsSliderLabels() {
  $('stsPitchVal').textContent = Number($('stsPitch').value).toFixed(2);
  const b = Number($('stsBass').value);
  $('stsBassVal').textContent = `${b >= 0 ? '+' : ''}${b} dB`;
  $('stsEchoVal').textContent = `${Math.round(Number($('stsEcho').value) * 100)}%`;
}

if ($('stsMode')) {
  $('stsMode').addEventListener('change', (e) => {
    const isLocal = e.target.value === 'local';
    $('stsPresetWrap').classList.toggle('hidden', !isLocal);
    $('stsTargetWrap').classList.toggle('hidden', isLocal);
  });

  $('stsPreset').addEventListener('change', (e) => {
    const p = STS_PRESETS[e.target.value];
    if (!p) return;
    $('stsPitch').value = p.pitch;
    $('stsBass').value = p.bass;
    $('stsEcho').value = p.echo;
    updateStsSliderLabels();
  });

  ['stsPitch', 'stsBass', 'stsEcho'].forEach((id) => {
    $(id).addEventListener('input', () => {
      updateStsSliderLabels();
      $('stsPreset').value = 'custom';
    });
  });

  $('btnStsRecord').addEventListener('click', async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stsState.chunks = [];
      const rec = new MediaRecorder(stream);
      stsState.recorder = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) stsState.chunks.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(stsState.chunks, { type: rec.mimeType || 'audio/webm' });
        stsState.sourceBlob = blob;
        stsState.sourceName = 'rekaman_sts.webm';
        $('stsSourceAudio').src = URL.createObjectURL(blob);
        $('stsSourceBox').classList.remove('hidden');
        showToast('Audio sumber siap diubah!');
      };
      rec.start();
      stsState.startMs = Date.now();
      $('stsTimer').textContent = '00:00';
      stsState.timerId = setInterval(() => {
        const sec = Math.floor((Date.now() - stsState.startMs) / 1000);
        $('stsTimer').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
      }, 250);
      $('btnStsRecord').disabled = true;
      $('btnStsStop').disabled = false;
    } catch (err) {
      showToast(`Mikrofon tidak tersedia: ${err.message}`);
    }
  });

  $('btnStsStop').addEventListener('click', () => {
    clearInterval(stsState.timerId);
    if (stsState.recorder && stsState.recorder.state !== 'inactive') {
      stsState.recorder.stop();
    }
    $('btnStsRecord').disabled = false;
    $('btnStsStop').disabled = true;
  });

  $('stsUploadFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    stsState.sourceBlob = file;
    stsState.sourceName = file.name;
    $('stsSourceAudio').src = URL.createObjectURL(file);
    $('stsSourceBox').classList.remove('hidden');
    showToast('File audio sumber dimuat!');
  });

  $('btnRunSts').addEventListener('click', async () => {
    if (!stsState.sourceBlob) {
      return showToast('Rekam atau upload audio sumber terlebih dahulu.');
    }

    const mode = $('stsMode').value;
    const preset = $('stsPreset').value;
    const pitch = Number($('stsPitch').value) || 1.0;
    const bassDb = Number($('stsBass').value) || 0;
    const echoMix = Number($('stsEcho').value) || 0;
    const box = $('stsResultBox');
    const btn = $('btnRunSts');

    btn.disabled = true;
    btn.textContent = '⏳ Mengubah Suara...';
    box.classList.remove('hidden');

    try {
      if (mode === 'local') {
        box.innerHTML = '⏳ Merender efek Voice Changer lokal di HP...';
        const arrBuf = await stsState.sourceBlob.arrayBuffer();
        const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
        const decoded = await tmpCtx.decodeAudioData(arrBuf.slice(0));
        tmpCtx.close();

        const outDur = Math.max(0.5, decoded.duration / pitch + (echoMix > 0 ? 1.2 : 0.2));
        const offline = new OfflineAudioContext(2, Math.ceil(44100 * outDur), 44100);
        const src = offline.createBufferSource();
        src.buffer = decoded;
        src.playbackRate.value = pitch;

        const bassFilter = offline.createBiquadFilter();
        bassFilter.type = 'lowshelf';
        bassFilter.frequency.value = 220;
        bassFilter.gain.value = bassDb;

        let lastNode = bassFilter;
        src.connect(bassFilter);

        if (preset === 'radio') {
          const bp = offline.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1400;
          bp.Q.value = 1.1;
          lastNode.connect(bp);
          lastNode = bp;
        } else if (preset === 'robot') {
          const ringGain = offline.createGain();
          ringGain.gain.value = 0.0;
          const osc = offline.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = 55;
          const oscGain = offline.createGain();
          oscGain.gain.value = 0.85;
          osc.connect(oscGain).connect(ringGain.gain);
          osc.start(0);
          osc.stop(outDur);
          lastNode.connect(ringGain);
          lastNode = ringGain;
        }

        lastNode.connect(offline.destination);
        if (echoMix > 0) {
          const conv = offline.createConvolver();
          conv.buffer = createImpulseResponse(offline, preset === 'horror' ? 2.8 : 1.4, preset === 'horror' ? 1.8 : 2.6);
          const wet = offline.createGain();
          wet.gain.value = echoMix;
          lastNode.connect(conv).connect(wet).connect(offline.destination);
        }

        src.start(0);
        const rendered = await offline.startRendering();
        const wavBlob = audioBufferToWavBlob(rendered);
        const previewUrl = URL.createObjectURL(wavBlob);

        box.innerHTML = `
          <div class="label-between">
            <strong>🎧 Preview Voice Changer Lokal (${escapeHtml(preset.toUpperCase())})</strong>
          </div>
          <audio controls autoplay src="${previewUrl}" style="margin:8px 0;"></audio>
          <div class="action-row">
            <button id="btnConfirmStsLocal" class="btn btn-primary" type="button">✅ Fixkan &amp; Simpan WAV</button>
          </div>
        `;

        $('btnConfirmStsLocal').addEventListener('click', async () => {
          const cBtn = $('btnConfirmStsLocal');
          cBtn.disabled = true;
          cBtn.textContent = 'Menyimpan...';
          const form = new FormData();
          form.append('title', `Voice Changer (${preset})`);
          form.append('type', 'local-sts');
          form.append('profileName', `Efek ${preset}`);
          form.append('audio', wavBlob, `voice_changer_${preset}.wav`);
          const res = await fetch('/api/exports', { method: 'POST', body: form });
          const saved = await res.json();
          if (res.ok) {
            box.innerHTML = `
              <div class="label-between">
                <strong>✅ Tersimpan (${escapeHtml(saved.title)})</strong>
                <a class="btn-link" href="${saved.audioUrl}" download="${saved.filename}">⬇ Download WAV</a>
              </div>
              <audio controls src="${saved.audioUrl}" style="margin-top:8px;"></audio>
            `;
            showToast('Hasil Voice Changer disimpan & siap download!');
            await loadExports();
          } else {
            showToast('Gagal menyimpan hasil.');
            cBtn.disabled = false;
            cBtn.textContent = '✅ Fixkan & Simpan WAV';
          }
        });
      } else {
        const endpoint = mode === 'fish' ? '/api/fish/sts' : '/api/ai/sts';
        const profileId = $('stsTargetProfile').value;
        box.innerHTML =
          mode === 'fish'
            ? '⏳ Memproses Speech-to-Speech via Fish Audio (Transkrip → Kloning Suara Fasih ID)...'
            : '⏳ Memproses Voice Conversion murni via Colab Seed-VC...';

        const form = new FormData();
        form.append('audio', stsState.sourceBlob, stsState.sourceName);
        form.append('profileId', profileId);
        form.append('pitch', String(pitch));
        form.append('preview', 'true');

        const res = await fetch(endpoint, { method: 'POST', body: form });
        const raw = await res.text();
        let data = null;
        try {
          data = JSON.parse(raw);
        } catch {
          box.innerHTML = `<strong>Gagal (HTTP ${res.status}):</strong> Timeout atau server terputus.`;
          return;
        }
        if (!res.ok) {
          box.innerHTML = `<strong>Error:</strong> ${escapeHtml(data.error || 'Gagal')}<br><small>${escapeHtml(data.hint || '')}</small>`;
          return;
        }

        const transcriptHtml = data.transcript
          ? `<p class="hint" style="margin:6px 0;"><strong>Teks terdeteksi:</strong> "${escapeHtml(data.transcript)}"</p>`
          : '';

        box.innerHTML = `
          <div class="label-between">
            <strong>🎧 Review Preview (${escapeHtml(data.title)})</strong>
          </div>
          ${transcriptHtml}
          <audio controls autoplay src="${data.audioUrl}" style="margin:8px 0;"></audio>
          <div class="action-row">
            <button id="btnConfirmStsServer" class="btn btn-primary" type="button">✅ Fixkan &amp; Simpan untuk Download</button>
          </div>
        `;

        $('btnConfirmStsServer').addEventListener('click', async () => {
          const cBtn = $('btnConfirmStsServer');
          cBtn.disabled = true;
          cBtn.textContent = 'Menyimpan...';
          const cRes = await fetch('/api/exports/confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: data.filename,
              title: data.title,
              type: data.type,
              profileName: data.profileName
            })
          });
          const saved = await cRes.json();
          if (cRes.ok) {
            box.innerHTML = `
              <div class="label-between">
                <strong>✅ Tersimpan (${escapeHtml(saved.title)})</strong>
                <a class="btn-link" href="${saved.audioUrl}" download="${saved.filename}">⬇ Download Audio</a>
              </div>
              <audio controls src="${saved.audioUrl}" style="margin-top:8px;"></audio>
            `;
            showToast('Voice Changer difixkan & siap download!');
            await loadExports();
          } else {
            showToast(saved.error || 'Gagal menyimpan.');
            cBtn.disabled = false;
            cBtn.textContent = '✅ Fixkan & Simpan untuk Download';
          }
        });
      }
    } catch (err) {
      box.innerHTML = `Gagal memproses: ${escapeHtml(err.message)}`;
    } finally {
      btn.disabled = false;
      btn.textContent = '🎭 Preview Hasil Voice Changer';
    }
  });
}

// Init
drawIdleWaveform();
checkAutoConnectWorkerFromUrl().then(() => checkHealth());
loadSavedSettings().then(() => {
  loadProfiles();
  loadExports();
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

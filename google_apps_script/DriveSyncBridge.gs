/**
 * Google Apps Script Bridge untuk Clone Voice by Tenzu (voice-studio-gratis)
 *
 * CARA PASANG (1 Menit, 100% Gratis):
 * 1. Buka https://script.google.com -> klik "Project baru" (New Project)
 * 2. Hapus semua kode bawaan, lalu paste seluruh isi file ini.
 * 3. Pastikan ROOT_FOLDER_ID di bawah sudah sesuai ID folder Google Drive Video kamu.
 * 4. Klik "Terapkan" (Deploy) -> "Deployment baru" (New deployment)
 *    - Jenis (Type): Aplikasi web (Web app)
 *    - Jalankan sebagai (Execute as): Saya (Me)
 *    - Yang memiliki akses (Who has access): Siapa saja (Anyone)
 * 5. Salin URL Web App (berakhiran /exec) lalu tempel di kartu "Google Drive Sync" pada aplikasi Clone Voice.
 */

const ROOT_FOLDER_ID = '1xd4D-ouSXjpKsLsWJ8y1_7_Vie4286gy';

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const p = (e && e.parameter) || {};
    const action = p.action || 'ping';

    if (action === 'ping') {
      const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
      return jsonOut({ ok: true, rootName: root.getName(), rootId: ROOT_FOLDER_ID });
    }

    if (action === 'episodes') {
      const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
      const folders = root.getFolders();
      const list = [];
      while (folders.hasNext()) {
        const f = folders.next();
        list.push({
          id: f.getId(),
          name: f.getName(),
          updatedAt: f.getLastUpdated().toISOString()
        });
      }
      list.sort((a, b) => b.name.localeCompare(a.name, undefined, { numeric: true }));
      return jsonOut({ ok: true, episodes: list });
    }

    if (action === 'scenes') {
      const folderId = p.folderId || ROOT_FOLDER_ID;
      const folder = DriveApp.getFolderById(folderId);
      const files = folder.getFilesByName('scenes.json');
      if (files.hasNext()) {
        const file = files.next();
        const data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
        return jsonOut({ ok: true, folderId, folderName: folder.getName(), ...data });
      }
      return jsonOut({ ok: false, error: 'File scenes.json belum ada di folder ' + folder.getName() });
    }

    if (action === 'media') {
      const folderId = p.folderId || ROOT_FOLDER_ID;
      const folder = DriveApp.getFolderById(folderId);
      const files = folder.getFiles();
      const media = [];
      while (files.hasNext()) {
        const f = files.next();
        const name = f.getName();
        const mime = f.getMimeType() || '';
        if (/\.(mp4|wav|mp3|m4a|webm|ogg)$/i.test(name) || mime.indexOf('audio/') === 0 || mime.indexOf('video/') === 0) {
          media.push({
            id: f.getId(),
            name: name,
            mimeType: mime,
            size: f.getSize()
          });
        }
      }
      media.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      return jsonOut({ ok: true, folderId, folderName: folder.getName(), media });
    }

    if (action === 'download') {
      const fileId = p.fileId;
      if (!fileId) return jsonOut({ ok: false, error: 'fileId wajib diisi' });
      const file = DriveApp.getFileById(fileId);
      const blob = file.getBlob();
      return jsonOut({
        ok: true,
        name: file.getName(),
        mimeType: blob.getContentType() || 'application/octet-stream',
        base64: Utilities.base64Encode(blob.getBytes())
      });
    }

    return jsonOut({ ok: false, error: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || 'upload';

    if (action === 'upload') {
      const folderId = body.folderId || ROOT_FOLDER_ID;
      const filename = String(body.filename || ('voice_' + Date.now() + '.mp3')).trim();
      const mimeType = body.mimeType || 'audio/mpeg';
      const base64 = body.base64 || '';
      if (!base64) return jsonOut({ ok: false, error: 'Data base64 kosong' });

      const folder = DriveApp.getFolderById(folderId);
      // Hapus file lama dengan nama sama agar tidak dobel di Drive
      const existing = folder.getFilesByName(filename);
      while (existing.hasNext()) {
        existing.next().setTrashed(true);
      }

      const bytes = Utilities.base64Decode(base64);
      const blob = Utilities.newBlob(bytes, mimeType, filename);
      const created = folder.createFile(blob);

      return jsonOut({
        ok: true,
        id: created.getId(),
        name: created.getName(),
        url: created.getUrl()
      });
    }

    return jsonOut({ ok: false, error: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

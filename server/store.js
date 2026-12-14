'use strict';
/**
 * JSON file store. A stand-in for a real database (see docs/SYSTEM_DESIGN.md for the SQL schema).
 * Redundancy features built in:
 *  - atomic writes (write temp file, then rename) so a crash can't corrupt data
 *  - rolling automatic snapshots in data/backups (keeps the latest N)
 *  - manual snapshot / restore through the API
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const KEEP_BACKUPS = 14;

fs.mkdirSync(BACKUP_DIR, { recursive: true });

let db = null;
let writeTimer = null;
let writesSinceBackup = 0;

const id = (p = '') => p + crypto.randomBytes(5).toString('hex');

function exists() { return fs.existsSync(DB_FILE); }

function load() {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    // Primary file damaged: fall back to the newest snapshot (redundancy)
    const snaps = listBackups();
    if (!snaps.length) throw e;
    console.warn('[store] db.json unreadable, restoring newest backup:', snaps[0].file);
    db = JSON.parse(fs.readFileSync(path.join(BACKUP_DIR, snaps[0].file), 'utf8'));
    flushNow();
  }
  return db;
}

function get() { if (!db) load(); return db; }

function replace(next) { db = next; flushNow(); }

function save() {
  clearTimeout(writeTimer);
  writeTimer = setTimeout(flushNow, 150);
  writesSinceBackup++;
  if (writesSinceBackup >= 40) snapshot('auto');
}

function flushNow() {
  clearTimeout(writeTimer);
  if (!db) return;
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      const st = fs.statSync(path.join(BACKUP_DIR, f));
      return { file: f, size: st.size, at: st.mtime.toISOString() };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

function snapshot(label = 'manual') {
  flushNow();
  if (!db) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = `backup-${stamp}-${label}.json`;
  fs.writeFileSync(path.join(BACKUP_DIR, file), JSON.stringify(db));
  writesSinceBackup = 0;
  const all = listBackups();
  all.slice(KEEP_BACKUPS).forEach(b => fs.unlinkSync(path.join(BACKUP_DIR, b.file)));
  return file;
}

function backupPath(file) {
  const safe = path.basename(file);
  const p = path.join(BACKUP_DIR, safe);
  return fs.existsSync(p) ? p : null;
}

process.on('exit', () => { try { flushNow(); } catch (_) {} });
['SIGINT', 'SIGTERM'].forEach(s => process.on(s, () => { try { flushNow(); } catch (_) {} process.exit(0); }));

module.exports = { get, save, replace, exists, snapshot, listBackups, backupPath, flushNow, id, DATA_DIR, DB_FILE };

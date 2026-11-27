/**
 * Pembaca changelog bot.
 *
 * Sumber data: data/changelog.json (versi terbaru di urutan pertama).
 * Dipakai oleh /info untuk menampilkan versi aktif dan riwayat update.
 */

import path from 'path';
import { readFileSync } from 'fs';
import { ROOT } from './files.js';

const FILE = path.join(ROOT, 'data', 'changelog.json');

const asChanges = (value) =>
  (Array.isArray(value) ? value : [])
    .map((c) =>
      typeof c === 'string'
        ? { tag: 'UPD', text: c.trim() }
        : { tag: String(c?.tag || 'UPD').toUpperCase(), text: String(c?.text || '').trim() }
    )
    .filter((c) => c.text);

const normalize = (raw) => {
  const entries = (Array.isArray(raw?.entries) ? raw.entries : [])
    .map((e) => ({
      version: String(e?.version || '').trim(),
      date: String(e?.date || '').trim(),
      changes: asChanges(e?.changes),
    }))
    .filter((e) => e.version && e.changes.length);
  return { version: entries[0]?.version || packageVersion(), entries };
};

function packageVersion() {
  try {
    return JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

/** @returns {{ version: string, entries: Array<{version: string, date: string, changes: Array<{tag: string, text: string}>}> }} */
export function changelog() {
  try {
    return normalize(JSON.parse(readFileSync(FILE, 'utf8')));
  } catch {
    return { version: packageVersion(), entries: [] };
  }
}

/** "2026-11-27" -> "27 Nov 2026" */
export function fmtVersionDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return iso || '-';
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
}

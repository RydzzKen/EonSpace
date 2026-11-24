import fetch from 'node-fetch';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { bq, esc } from '../../../lib/tele/ui.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Mengarahkan lokasi folder database ke /data di root proyek bot
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'jkt48.json');

const POLL_INTERVAL = 60 * 1000;
const SHOWROOM_API = 'https://www.showroom-live.com/api/live/onlives';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/154.0.0.0 Safari/537.36',
  'Accept': 'application/json,text/plain,*/*',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'Referer': 'https://www.showroom-live.com/'
};

let polling = false;
let pollTimer = null;
let isWatcherRunning = false;

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(
      DB_FILE,
      JSON.stringify({ groups: {}, notified: {} }, null, 2)
    );
  }
}

function readDatabase() {
  ensureDatabase();
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (!data.groups || typeof data.groups !== 'object') data.groups = {};
    if (!data.notified || typeof data.notified !== 'object') data.notified = {};
    return data;
  } catch {
    return { groups: {}, notified: {} };
  }
}

function writeDatabase(data) {
  ensureDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function isJKT48Room(room) {
  const key = String(room?.room_url_key || '').toLowerCase();
  const name = String(room?.main_name || room?.room_name || '').toLowerCase();
  return key.startsWith('jkt48_') || key.includes('jkt48') || name.includes('jkt48');
}

function extractLives(payload) {
  const result = [];
  if (!payload || typeof payload !== 'object') return result;

  if (Array.isArray(payload)) {
    for (const item of payload) {
      if (Array.isArray(item?.lives)) result.push(...item.lives);
      if (item?.room_url_key || item?.room_id) result.push(item);
    }
  }
  if (Array.isArray(payload?.lives)) result.push(...payload.lives);
  if (Array.isArray(payload?.data)) {
    for (const item of payload.data) {
      if (Array.isArray(item?.lives)) result.push(...item.lives);
      if (item?.room_url_key || item?.room_id) result.push(item);
    }
  }
  if (Array.isArray(payload?.onlives)) result.push(...payload.onlives);
  return result;
}

function normalizeLive(room) {
  if (!room) return null;
  const roomKey = String(room.room_url_key || '').trim();
  if (!roomKey) return null;

  const name = String(room.main_name || room.room_name || room.name || room.user?.name || 'Member JKT48').trim();
  const title = String(room.telop || room.genre_name || room.live_title || '').trim();
  const viewers = Number(room.view_num || room.viewers || room.online_user_num || 0);
  const roomId = room.room_id || room.roomId || null;
  const startedAt = Number(room.started_at || room.current_live_started_at || room.current_live_start_at || 0);
  const image = String(room.image || room.room_image || room.avatar || '').trim();

  return {
    roomKey,
    roomId,
    name,
    title,
    viewers,
    startedAt,
    image,
    url: `https://www.showroom-live.com/r/${roomKey}`
  };
}

async function fetchShowroomLives() {
  const response = await fetch(SHOWROOM_API, { method: 'GET', headers: HEADERS, redirect: 'follow' });
  if (!response.ok) throw new Error(`SHOWROOM HTTP ${response.status} ${response.statusText}`);

  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('SHOWROOM mengembalikan response bukan JSON');
  }

  const rooms = extractLives(json);
  const lives = [];
  const seen = new Set();

  for (const room of rooms) {
    if (!isJKT48Room(room)) continue;
    const live = normalizeLive(room);
    if (!live || seen.has(live.roomKey)) continue;
    seen.add(live.roomKey);
    lives.push(live);
  }
  return lives;
}

function formatDuration(startedAt) {
  if (!startedAt) return '-';
  const start = Number(startedAt);
  if (!Number.isFinite(start)) return '-';

  const startMs = start < 10000000000 ? start * 1000 : start;
  const diff = Date.now() - startMs;
  if (diff < 0) return 'baru mulai';

  const totalMinutes = Math.floor(diff / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) return `${hours} jam ${minutes} menit`;
  return `${minutes} menit`;
}

function createNotification(live) {
  const title = live.title ? esc(live.title) : 'SHOWROOM Live';
  const viewers = Number.isFinite(live.viewers) ? live.viewers.toLocaleString('id-ID') : '0';

  return [
    '╭━━━〔 🔴 <b>JKT48 LIVE</b> 〕━━━╮',
    '',
    `👤 <b>${esc(live.name)}</b>`,
    `📺 ${title}`,
    `👀 Penonton: ${viewers}`,
    `⏱️ Durasi: ${formatDuration(live.startedAt)}`,
    '',
    '🔗 <b>SHOWROOM</b>',
    live.url,
    '',
    '╰━━━━━━━━━━━━━━━━━━━━╯'
  ].join('\n');
}

function liveIdentity(live) {
  const start = live.startedAt ? String(live.startedAt) : 'unknown';
  return `${live.roomKey}:${start}`;
}

function cleanupNotified(db, currentLives) {
  const currentKeys = new Set(currentLives.map(live => liveIdentity(live)));
  const entries = Object.entries(db.notified);
  const filtered = entries.filter(([key]) => currentKeys.has(key));
  db.notified = Object.fromEntries(filtered.slice(-500));
}

async function checkAndNotify(bot) {
  if (polling) return;
  polling = true;

  try {
    const lives = await fetchShowroomLives();
    const db = readDatabase();
    cleanupNotified(db, lives);

    const enabledGroups = Object.entries(db.groups)
      .filter(([jid, enabled]) => enabled === true)
      .map(([jid]) => jid);

    if (!enabledGroups.length) {
      writeDatabase(db);
      return;
    }

    for (const live of lives) {
      const identity = liveIdentity(live);
      if (db.notified[identity]) continue;

      const message = createNotification(live);

      for (const jid of enabledGroups) {
        try {
          if (live.image) {
            try {
              await bot.telegram.sendPhoto(jid, live.image, {
                caption: message,
                parse_mode: 'HTML'
              });
            } catch {
              await bot.telegram.sendMessage(jid, message, { parse_mode: 'HTML' });
            }
          } else {
            await bot.telegram.sendMessage(jid, message, { parse_mode: 'HTML' });
          }
        } catch (error) {
          console.error('[JKT48 NOTIFIER]', jid, error?.message || error);
        }
      }

      db.notified[identity] = {
        roomKey: live.roomKey,
        name: live.name,
        startedAt: live.startedAt,
        notifiedAt: Date.now()
      };
    }

    writeDatabase(db);
  } catch (error) {
    console.error('[JKT48 POLLING]', error?.message || error);
  } finally {
    polling = false;
  }
}

function startPolling(bot) {
  if (pollTimer) return;

  setTimeout(() => {
    checkAndNotify(bot).catch(() => {});
  }, 10000);

  pollTimer = setInterval(() => {
    checkAndNotify(bot).catch(() => {});
  }, POLL_INTERVAL);

  console.log('[JKT48] Auto notification aktif - polling 60 detik');
}

function formatStatus(db) {
  const groups = Object.entries(db.groups).filter(([, enabled]) => enabled === true);
  return bq([
    '╭━━━〔 🌸 JKT48 NOTIFIER 〕━━━╮',
    '',
    `📡 Status: <b>${groups.length ? 'AKTIF' : 'NONAKTIF'}</b>`,
    `👥 Grup aktif: <b>${groups.length}</b>`,
    `🔄 Polling: <b>${POLL_INTERVAL / 1000} detik</b>`,
    `💾 Database: <b>data/jkt48.json</b>`,
    '',
    '╰━━━━━━━━━━━━━━━━━━━━╯'
  ].join('\n'));
}

export default {
  command: ['jkt48', 'jkt48live'],
  description: 'Notifikasi otomatis live SHOWROOM JKT48.',
  category: 'group',

  async run(ctx, { bot }) {
    ensureDatabase();

    const text = ctx.message?.text || '';
    const args = text.split(/\s+/).slice(1);
    const action = String(args[0] || '').toLowerCase();
    const chatType = ctx.chat?.type;
    const chatId = ctx.chat?.id;

    if (chatType !== 'group' && chatType !== 'supergroup') {
      return ctx.reply(bq('❌ Fitur JKT48 notifier hanya bisa digunakan di dalam grup Telegram.'), { parse_mode: 'HTML' });
    }

    if (['on', 'off'].includes(action)) {
      try {
        const member = await ctx.telegram.getChatMember(chatId, ctx.from.id);
        const isAdmin = ['creator', 'administrator'].includes(member.status);
        if (!isAdmin) {
          return ctx.reply(bq('❌ Fitur ini hanya bisa diubah oleh admin grup.'), { parse_mode: 'HTML' });
        }
      } catch (e) {
        console.error('[JKT48 Auth Check Error]:', e);
      }
    }

    const db = readDatabase();

    if (action === 'on') {
      if (db.groups[chatId] === true) {
        return ctx.reply(bq('🌸 <b>JKT48 Notifier</b> sudah aktif di grup ini.'), { parse_mode: 'HTML' });
      }

      db.groups[chatId] = true;
      writeDatabase(db);

      if (!isWatcherRunning) {
        startPolling(bot);
        isWatcherRunning = true;
      }

      return ctx.reply(
        bq(
          '╭━━━〔 🌸 JKT48 NOTIFIER 〕━━━╮\n\n' +
          '✅ <b>Berhasil diaktifkan!</b>\n\n' +
          'Bot akan memantau SHOWROOM JKT48 secara otomatis setiap 60 detik.\n\n' +
          '🔴 Jika member mulai live, notifikasi akan dikirim otomatis.\n\n' +
          '╰━━━━━━━━━━━━━━━━━━━━╯'
        ),
        { parse_mode: 'HTML' }
      );
    }

    if (action === 'off') {
      if (db.groups[chatId] !== true) {
        return ctx.reply(bq('⚠️ JKT48 Notifier belum aktif di grup ini.'), { parse_mode: 'HTML' });
      }

      delete db.groups[chatId];
      writeDatabase(db);

      return ctx.reply(
        bq(
          '╭━━━〔 🌸 JKT48 NOTIFIER 〕━━━╮\n\n' +
          '❌ <b>Auto notification dimatikan.</b>\n\n' +
          '╰━━━━━━━━━━━━━━━━━━━━╯'
        ),
        { parse_mode: 'HTML' }
      );
    }

    if (action === 'status') {
      return ctx.reply(formatStatus(db), { parse_mode: 'HTML' });
    }

    if (action === 'cek' || action === 'check' || action === 'live') {
      try {
        const lives = await fetchShowroomLives();

        if (!lives.length) {
          return ctx.reply(
            bq(
              '╭━━━〔 🔴 JKT48 LIVE 〕━━━╮\n\n' +
              '😴 Saat ini tidak ditemukan <b>member JKT48 yang sedang live</b> di SHOWROOM.\n\n' +
              '╰━━━━━━━━━━━━━━━━━━━━╯'
            ),
            { parse_mode: 'HTML' }
          );
        }

        const lines = [
          '╭━━━〔 🔴 JKT48 LIVE 〕━━━╮',
          ''
        ];

        for (const live of lives) {
          lines.push(
            `👤 <b>${esc(live.name)}</b>`,
            `📺 ${esc(live.title || 'SHOWROOM Live')}`,
            `👀 ${live.viewers.toLocaleString('id-ID')} penonton`,
            `⏱️ ${formatDuration(live.startedAt)}`,
            `🔗 ${live.url}`,
            ''
          );
        }

        lines.push(
          `📡 Total live: <b>${lives.length}</b>`,
          '',
          '╰━━━━━━━━━━━━━━━━━━━━╯'
        );

        return ctx.reply(bq(lines.join('\n')), { parse_mode: 'HTML', disable_web_page_preview: true });
      } catch (error) {
        return ctx.reply(bq(`❌ Gagal mengecek SHOWROOM.\n\n${esc(error?.message || error)}`), { parse_mode: 'HTML' });
      }
    }

    return ctx.reply(
      bq(
        '╭━━━〔 🌸 JKT48 NOTIFIER 〕━━━╮\n\n' +
        `• <code>/jkt48 on</code>\n` +
        `• <code>/jkt48 off</code>\n` +
        `• <code>/jkt48 status</code>\n` +
        `• <code>/jkt48 cek</code>\n\n` +
        '🔴 Auto notifikasi live SHOWROOM JKT48\n' +
        '⏱️ Polling setiap 60 detik\n' +
        '🛡️ Anti duplicate notification\n' +
        '💾 Penyimpanan JSON (data/jkt48.json)\n\n' +
        '╰━━━━━━━━━━━━━━━━━━━━╯'
      ),
      { parse_mode: 'HTML' }
    );
  }
};

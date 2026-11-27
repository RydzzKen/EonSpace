import { Markup } from 'telegraf';
import { isOwner } from '../lib/limit.js';
import { getCurrentBannerPath } from './setbanner.js';
import { sendRich, editRich, toLegacy, esc, LINE } from '../lib/tele/rich.js';
import fs from 'fs';
import path from 'path';

const OWNER_URL = process.env.OWNER_URL || 'https://t.me/';
const TZ = process.env.BOT_TIMEZONE || 'Asia/Jakarta';
const TZ_LABEL = 'WIB (UTC+7)';
const CAPTION_LIMIT = 1024;
const PAGE_SIZE = 8;

const ICONS = {
  ai: '🤖',
  downloader: '📥',
  tools: '🧰',
  group: '👥',
  search: '🔍',
  internet: '🌐',
  maker: '🎨',
  enc: '🔐',
  main: '🏠',
  owner: '👑',
  other: '📦',
};

const NAME = {
  ai: 'AI',
  downloader: 'DOWNLOADER',
  tools: 'TOOLS',
  group: 'GROUP',
  search: 'SEARCH',
  internet: 'INTERNET',
  maker: 'MAKER',
  enc: 'ENCRYPT',
  main: 'MAIN',
  owner: 'OWNER',
  other: 'LAINNYA',
};

const ORDER = ['main', 'ai', 'downloader', 'tools', 'group', 'search', 'internet', 'maker', 'enc', 'owner', 'other'];
const CAT_ALIAS = { encrypt: 'enc', utama: 'main', utility: 'tools', download: 'downloader', lainnya: 'other' };

// ---------- Data command dari registry runtime ----------
function registryEntries() {
  const reg = global.pluginRegistry;
  if (!reg) return [];
  const out = [];
  const seen = new Set();
  for (const [cmd, entry] of reg) {
    const plugin = entry.plugin || {};
    const primary = String(entry.primary || cmd).toLowerCase();
    if (seen.has(primary)) continue;
    seen.add(primary);
    out.push({
      cmd: primary,
      desc: String(plugin.description || '-').replace(/\s+/g, ' ').trim(),
      category: (() => {
        const raw = String(plugin.category || 'other').toLowerCase().replace(/[^a-z0-9_]/g, '') || 'other';
        return CAT_ALIAS[raw] || raw;
      })(),
    });
  }
  return out;
}

function getCategories() {
  const map = new Map();
  for (const item of registryEntries()) {
    if (!map.has(item.category)) map.set(item.category, []);
    map.get(item.category).push(item);
  }
  const keys = [...map.keys()].sort((a, b) => {
    const ia = ORDER.indexOf(a);
    const ib = ORDER.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
  return keys.map((key) => ({
    key,
    icon: ICONS[key] || '📦',
    name: NAME[key] || key.toUpperCase(),
    cmds: map.get(key).sort((a, b) => a.cmd.localeCompare(b.cmd)),
  }));
}

const catOf = (key) => getCategories().find((c) => c.key === key);

// ---------- Teks biasa (tanpa tabel, biar tidak berantakan di HP) ----------
export const fieldLines = (rows) =>
  rows.map(([label, value]) => `<b>${esc(label)}</b>: ${esc(value)}`).join('\n');

const cmdLines = (rows) =>
  rows.map(([cmd, desc]) => `• <b>${esc(cmd)}</b> — ${esc(desc)}`).join('\n');

const userRows = (ctx) => {
  const u = ctx.from || {};
  return [
    ['Nama', [u.first_name, u.last_name].filter(Boolean).join(' ') || '-'],
    ['Username', u.username ? '@' + u.username : '-'],
    ['User ID', String(u.id || '-')],
    ['Role', isOwner(u.id) ? 'Owner' : 'User'],
  ];
};

const timeRows = () => {
  const d = new Date();
  return [
    ['Tanggal', d.toLocaleDateString('id-ID', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' })],
    ['Waktu', d.toLocaleTimeString('en-GB', { timeZone: TZ, hour12: false })],
    ['Zona', TZ_LABEL],
  ];
};

const systemRows = () => [
  ['Node', process.version],
  ['RAM', `${Math.round(process.memoryUsage().rss / 1048576)} MB`],
  ['Uptime', `${Math.floor(process.uptime() / 60)}m`],
];

export const header = (title) => `<b>『 ✦ ${esc(title)} ✦ 』</b>\n${LINE}`;
export const section = (title) => `<b>『 ${esc(title)} 』</b>`;

// ---------- Halaman utama ----------
function mainHtml(ctx) {
  const cats = getCategories();
  const total = cats.reduce((n, c) => n + c.cmds.length, 0);
  const name = esc(ctx.from?.first_name || 'kamu');

  return (
    `${header('EonSpace')}\n` +
    `Halo, <b>${name}</b> 👋\n` +
    `<i>Pilih kategori lewat tombol di bawah. Semua command juga bisa diketik langsung.</i>\n\n` +
    `${section('Your Profile')}\n` +
    fieldLines(userRows(ctx)) +
    `\n\n${section('Waktu')}\n` +
    fieldLines(timeRows()) +
    `\n${LINE}\n` +
    `<b>${total}</b> command · <b>${cats.length}</b> kategori`
  );
}

// ---------- Halaman kategori (dipaginasi) ----------
function categoryHtml(key, page = 0) {
  const cat = catOf(key);
  if (!cat) return mainHtml({ from: {} });

  const pages = Math.max(1, Math.ceil(cat.cmds.length / PAGE_SIZE));
  const current = Math.min(Math.max(0, page), pages - 1);
  const slice = cat.cmds.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  const rows = slice.map((item) => [`/${item.cmd}`, item.desc]);
  return (
    `${header(`${cat.icon} ${cat.name}`)}\n` +
    cmdLines(rows) +
    `\n${LINE}\n` +
    `<b>Halaman ${current + 1}/${pages}</b> · ${cat.cmds.length} command`
  );
}

function helpHtml() {
  const cats = getCategories();
  const rows = cats.map((cat) => `• <b>${esc(cat.name)}</b> — ${cat.cmds.length} command`);
  return (
    `${header('BANTUAN')}\n` +
    rows.join('\n') +
    `\n${LINE}\n` +
    `Ketik <code>/menu</code> lalu pilih kategori.\n` +
    `Owner: <code>/setlimit</code> · <code>/setbanner</code>`
  );
}

function meHtml(ctx) {
  return (
    `${header('PROFIL')}\n` +
    fieldLines(userRows(ctx)) +
    `\n${LINE}\n` +
    fieldLines([...systemRows(), ...timeRows()])
  );
}

// ---------- Keyboard ----------
const btn = Markup.button.callback;

function mainKb(ctx) {
  const cats = getCategories();
  const rows = [];
  for (let i = 0; i < cats.length; i += 2) {
    rows.push(
      cats.slice(i, i + 2).map((cat) => btn(`${cat.icon} ${cat.name}`, `cat_${cat.key}_0`))
    );
  }
  rows.push([
    btn('❓ Bantuan', 'menu_help'),
    isOwner(ctx.from?.id) ? btn('👑 Owner', 'menu_owner') : Markup.button.url('👑 Owner', OWNER_URL),
  ]);
  return Markup.inlineKeyboard(rows);
}

function categoryKb(key, page = 0) {
  const cats = getCategories();
  const cat = catOf(key);
  const pages = Math.max(1, Math.ceil((cat?.cmds.length || 0) / PAGE_SIZE));
  const i = cats.findIndex((c) => c.key === key);
  const prev = cats[(i - 1 + cats.length) % cats.length];
  const next = cats[(i + 1) % cats.length];

  const rows = [];
  if (pages > 1) {
    rows.push([
      btn('◀️', `cat_${key}_${Math.max(0, page - 1)}`),
      btn(`${page + 1}/${pages}`, `cat_${key}_${page}`),
      btn('▶️', `cat_${key}_${Math.min(pages - 1, page + 1)}`),
    ]);
  }
  rows.push([
    btn(`${prev.icon} ${prev.name}`, `cat_${prev.key}_0`),
    btn('🏠 Menu', 'menu_main'),
    btn(`${next.icon} ${next.name}`, `cat_${next.key}_0`),
  ]);
  return Markup.inlineKeyboard(rows);
}

const backKb = Markup.inlineKeyboard([[btn('🏠 Menu Utama', 'menu_main')]]);

// ---------- Kirim / edit ----------
const isMediaMessage = (msg) => Boolean(msg?.video || msg?.photo || msg?.animation || msg?.document);

async function editCaption(ctx, html, kb) {
  const extra = {
    parse_mode: 'HTML',
    ...(kb?.reply_markup ? { reply_markup: kb.reply_markup } : kb),
  };
  try {
    await ctx.editMessageCaption(html.slice(0, CAPTION_LIMIT), extra);
    return true;
  } catch (e) {
    if (/message is not modified/i.test(e?.description || e?.message || '')) return true;
    return false;
  }
}

async function show(ctx, html, kb) {
  try {
    await ctx.answerCbQuery();
  } catch {}

  const msg = ctx.callbackQuery?.message;
  if (isMediaMessage(msg) && (await editCaption(ctx, html, kb))) return;

  try {
    return await editRich(ctx, html, kb);
  } catch (e) {
    if (/message is not modified/i.test(e?.description || e?.message || '')) return;
    await ctx.deleteMessage().catch(() => {});
    return sendRich(ctx, html, kb);
  }
}

function mediaKind(file) {
  const ext = path.extname(file).toLowerCase();
  if (['.mp4', '.mov', '.webm', '.mkv', '.avi'].includes(ext)) return 'video';
  if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) return 'photo';
  if (['.gif'].includes(ext)) return 'animation';
  return null;
}

async function sendMenu(ctx, html, kb) {
  const banner = getCurrentBannerPath();
  if (banner && fs.existsSync(banner)) {
    const kind = mediaKind(banner);
    const caption = html.slice(0, CAPTION_LIMIT);
    const extra = { caption, parse_mode: 'HTML', ...(kb?.reply_markup ? { reply_markup: kb.reply_markup } : kb) };
    try {
      if (kind === 'video') return await ctx.replyWithVideo({ source: banner }, extra);
      if (kind === 'photo') return await ctx.replyWithPhoto({ source: banner }, extra);
      if (kind === 'animation') return await ctx.replyWithAnimation({ source: banner }, extra);
    } catch (e) {
      console.error('[start banner]', e.message);
    }
  }
  return sendRich(ctx, html, kb);
}

export default {
  command: ['start', 'menu'],
  description: 'Menu utama bot',
  category: 'main',

  async run(ctx) {
    return sendMenu(ctx, mainHtml(ctx), mainKb(ctx));
  },

  action: /^(menu_|cat_)/,
  async onAction(ctx) {
    const data = ctx.callbackQuery.data || '';

    if (data === 'menu_main') return show(ctx, mainHtml(ctx), mainKb(ctx));
    if (data === 'menu_help') return show(ctx, helpHtml(), backKb);

    if (data === 'menu_owner') {
      if (!isOwner(ctx.from.id)) return ctx.answerCbQuery('Akses ditolak.', { show_alert: true });
      return show(
        ctx,
        `${header('OWNER PANEL')}\n` +
          cmdLines([
            ['/setlimit', 'Atur limit tool'],
            ['/setbanner', 'Lihat / ganti banner'],
            ['/stats', 'Statistik bot'],
            ['/broadcast', 'Kirim pesan massal'],
          ]) +
          `\n${LINE}\n<i>Kirim foto + caption /setbanner untuk mengganti banner.</i>`,
        backKb
      );
    }

    const m = data.match(/^cat_(.+?)(?:_(\d+))?$/);
    if (m) {
      const key = m[1];
      const page = Number(m[2] || 0);
      return show(ctx, categoryHtml(key, page), categoryKb(key, page));
    }
  },
};

export const openMain = (ctx) => sendMenu(ctx, mainHtml(ctx), mainKb(ctx));
export const openCategory = (ctx, key, page = 0) =>
  sendMenu(ctx, categoryHtml(key, page), categoryKb(key, page));

// ---------- Kompatibilitas tool lama ----------
export const helpPage = () => helpHtml();
export const helpText = toLegacy(helpHtml());
export const mainText = (ctx) => toLegacy(mainHtml(ctx));
export const meText = (ctx) => toLegacy(meHtml(ctx));
export const mainRich = (ctx) => mainHtml(ctx);
export const helpRich = helpHtml();
export const meRich = (ctx) => meHtml(ctx);
export const mainKbCompat = mainKb;
export { getCategories, registryEntries, sendRich, editRich, sendMenu, show, LINE, esc };
export const head = (t) => `<b>『 ${t} 』</b>\n${LINE}`;
export const sub = (t) => `<b>」 ${t} 「</b>`;

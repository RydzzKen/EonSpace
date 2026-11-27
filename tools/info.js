// /info — ringkasan bot + riwayat update (dipaginasi 3 versi per halaman).
// /owner juga memakai helper dari sini supaya tampilannya seragam dengan
// /start & /menu: banner + caption, lengkap dengan garis pemisah (LINE).

import { Markup } from 'telegraf';
import config from '../config.js';
import { changelog, fmtVersionDate } from '../lib/changelog.js';
import { fmtUptime } from '../lib/format.js';
import { LINE, esc } from '../lib/tele/rich.js';
import { chunk } from '../lib/tele/ui.js';
import { getCategories, header, section, fieldLines, openMain, sendMenu, show } from './start.js';

const PAGE_SIZE = 3;
const cb = Markup.button.callback;
const urlBtn = Markup.button.url;

const changeLines = (changes) =>
  changes.map((c) => `• <b>[${esc(c.tag)}]</b> ${esc(c.text)}`).join('\n');

const totalCommands = (cats) => cats.reduce((n, cat) => n + cat.cmds.length, 0);

async function measurePing(ctx) {
  try {
    const started = Date.now();
    await ctx.telegram.getMe();
    return Date.now() - started;
  } catch {
    return null;
  }
}

// Pakai jalur kirim/edit yang sama dengan /start & /menu (banner + caption).
const sendHtml = (ctx, html, kb) => sendMenu(ctx, html, kb);
const editHtml = (ctx, html, kb) => show(ctx, html, kb);

export function infoHtml(ping) {
  const cats = getCategories();
  const { version, entries } = changelog();
  const latest = entries[0];
  const released = latest ? fmtVersionDate(latest.date) : '';

  return (
    `${header(`Info ${config.botName}`)}\n` +
    fieldLines([
      ['Nama', config.botName],
      ['Deskripsi', config.description || '-'],
    ]) +
    `\n\n${section('Detail Sistem')}\n` +
    `✦ Versi: <b>v${esc(version)}</b>${released ? ` (${esc(released)})` : ''}\n` +
    `✦ Owner: <b>${esc(config.author)}</b>\n` +
    `✦ Total Fitur: <b>${totalCommands(cats)}</b> command · <b>${cats.length}</b> kategori\n` +
    `✦ Tech: Node.js <code>${esc(process.version)}</code>\n` +
    `✦ Ping: <code>${ping ?? '-'} ms</code> · Uptime: ${esc(fmtUptime(process.uptime()))}\n` +
    (latest
      ? `\n${section(`Update Terbaru (v${esc(latest.version)})`)}\n${changeLines(latest.changes)}\n`
      : '') +
    `\n${LINE}\n` +
    `<i>Ketuk tombol di bawah untuk melihat catatan versi sebelumnya.</i>`
  );
}

export function aboutHtml(ctx) {
  const cats = getCategories();
  const { version, entries } = changelog();
  const released = entries[0] ? fmtVersionDate(entries[0].date) : '';
  const name = esc(ctx.from?.first_name || 'kamu');

  const profile = [
    ['Nama', config.author],
    ['Role', 'Owner & Developer'],
    ...(config.telegram ? [['Telegram', config.telegram]] : []),
    ...(config.instagram ? [['Instagram', config.instagram]] : []),
  ];

  return (
    `${header(`Tentang ${config.botName}`)}\n` +
    `Halo, <b>${name}</b> 👋\n` +
    `<i>Kenalan dulu sama pembuat bot ini.</i>\n\n` +
    `${section('Profil Pembuat')}\n` +
    fieldLines(profile) +
    `\n\n${section('Tentang Bot')}\n` +
    fieldLines([
      ['Nama', config.botName],
      ['Versi', `v${version}${released ? ` (${released})` : ''}`],
      ['Fitur', `${totalCommands(cats)} command · ${cats.length} kategori`],
      ['Tech', `Node.js ${process.version}`],
      ['Uptime', fmtUptime(process.uptime())],
    ]) +
    `\n${LINE}\n` +
    `<i>Terima kasih sudah memakai ${esc(config.botName)}!</i>`
  );
}

export function historyHtml(page = 0) {
  const { entries } = changelog();
  const pages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const current = Math.min(Math.max(0, page), pages - 1);
  const slice = entries.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  const blocks = slice.map((entry, i) => {
    const newest = current === 0 && i === 0 ? ' — Terbaru' : '';
    return `${section(`📌 v${esc(entry.version)} (${esc(fmtVersionDate(entry.date))}${newest})`)}\n${changeLines(entry.changes)}`;
  });

  return (
    `${header(`Riwayat Update ${config.botName}`)}\n` +
    (blocks.length ? blocks.join('\n\n') : '<i>Belum ada catatan update.</i>') +
    `\n${LINE}\n<b>Halaman ${current + 1} dari ${pages}</b>`
  );
}

export const infoKb = () =>
  Markup.inlineKeyboard([[cb('📜 Riwayat Update', 'info_hist_0'), cb('🏠 Menu Utama', 'info_menu')]]);

export function historyKb(page = 0) {
  const { entries } = changelog();
  const pages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const current = Math.min(Math.max(0, page), pages - 1);

  // Selalu dua tombol sejajar: versi baru (kiri) dan versi lama (kanan).
  const newer =
    current > 0
      ? cb('⬅️ Riwayat Versi Baru', `info_hist_${current - 1}`)
      : cb('⬅️ Riwayat Versi Baru', 'info_edge_new');
  const older =
    current < pages - 1
      ? cb('Riwayat Versi Lama ➡️', `info_hist_${current + 1}`)
      : cb('Riwayat Versi Lama ➡️', 'info_edge_old');

  return Markup.inlineKeyboard([
    [newer, older],
    [cb('⬅️ Kembali ke Info', 'info_back'), cb('🏠 Menu Utama', 'info_menu')],
  ]);
}

export function aboutKb() {
  const buttons = [];
  if (config.telegram) buttons.push(urlBtn('Telegram', config.telegram));
  if (config.instagram) buttons.push(urlBtn('Instagram', config.instagram));
  buttons.push(cb('🏠 Menu Utama', 'info_menu'));
  return Markup.inlineKeyboard(chunk(buttons, 2));
}

export default {
  command: ['info', 'changelog', 'update'],
  description: 'Info bot & riwayat update fitur',
  category: 'main',

  async run(ctx) {
    return sendInfo(ctx);
  },

  action: /^info_/,
  async onAction(ctx) {
    const data = ctx.callbackQuery.data || '';

    if (data === 'info_menu') {
      await ctx.answerCbQuery().catch(() => {});
      return openMain(ctx);
    }

    if (data === 'info_edge_new') {
      return ctx.answerCbQuery('Ini sudah versi terbaru.').catch(() => {});
    }

    if (data === 'info_edge_old') {
      return ctx.answerCbQuery('Ini versi paling lama.').catch(() => {});
    }

    if (data === 'info_back') {
      return editHtml(ctx, infoHtml(await measurePing(ctx)), infoKb());
    }

    const m = data.match(/^info_hist_(\d+)$/);
    if (m) {
      const page = Number(m[1]);
      return editHtml(ctx, historyHtml(page), historyKb(page));
    }

    return ctx.answerCbQuery().catch(() => {});
  },
};

export const sendInfo = async (ctx) => sendHtml(ctx, infoHtml(await measurePing(ctx)), infoKb());
export const sendAbout = (ctx) => sendHtml(ctx, aboutHtml(ctx), aboutKb());

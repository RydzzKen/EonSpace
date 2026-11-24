import os from 'os';
import path from 'path';
import { readFileSync } from 'fs';
import config from '../../../config.js';
import { esc } from '../../../lib/tele/ui.js';
import { fmtDate, fmtTime, zoneName, fmtUptime, gb, mb, yesNo } from '../../../lib/format.js';
import { getPrefixes, getNoPrefixMode } from '../prefix.js';
import { getMode, isOwner } from '../guards.js';
import { ROOT } from './settings.js';
import { categoryOf, visiblePlugins } from './catalog.js';

const OS_NAME = { linux: 'Linux', win32: 'Windows', darwin: 'macOS', android: 'Android' };

export const code = (v) => `<code>${esc(v)}</code>`;
export const truncate = (text, max) => (text.length > max ? text.slice(0, max - 1) + '…' : text);
export const osName = () => `${OS_NAME[os.platform()] || esc(os.platform())} ${esc(os.arch())}`;
export const prefixList = () => getPrefixes().map(code).join(' ');

export const telegrafVersion = (() => {
	try {
		return JSON.parse(readFileSync(path.join(ROOT, 'node_modules/telegraf/package.json'), 'utf8')).version;
	} catch {
		return null;
	}
})();

const libraryName = () => (telegrafVersion ? `Telegraf v${esc(telegrafVersion)}` : 'Telegraf');

const MESSAGE_KINDS = ['text', 'photo', 'video', 'animation', 'sticker', 'document', 'audio', 'voice', 'video_note', 'contact', 'location', 'poll'];

export function messageType(m) {
	for (const key of MESSAGE_KINDS) if (m[key]) return key;
	return m.rich_message ? 'rich_message' : 'unknown';
}

const triggerOf = (ctx) => ctx.message || ctx.callbackQuery?.message?.reply_to_message || null;

export function userRows(ctx) {
	const u = ctx.from || {};
	return [
		['Nama', esc([u.first_name, u.last_name].filter(Boolean).join(' ') || '-')],
		['Username', u.username ? '@' + esc(u.username) : '-'],
		['User ID', code(u.id ?? '-')],
		['Role', isOwner(ctx) ? 'Owner' : 'User'],
		['Bahasa', esc(u.language_code || '-')],
		['Premium', yesNo(u.is_premium)],
		['Tipe Chat', esc(ctx.chat?.type || '-')],
	];
}

export function messageRows(ctx) {
	const m = triggerOf(ctx);
	if (!m) return [['Pesan', '-']];
	const date = new Date((m.date || Date.now() / 1000) * 1000);
	return [
		['Message ID', code(m.message_id)],
		['Tipe', esc(messageType(m))],
		['Teks', esc(truncate(m.text || m.caption || '-', 80))],
		['Waktu', `${esc(fmtDate(date))} ${fmtTime(date)} ${zoneName()}`],
		['Balasan', yesNo(m.reply_to_message)],
		['Forward', yesNo(m.forward_origin || m.forward_date)],
	];
}

export function botRows(ctx, plugins) {
	const all = visiblePlugins(ctx, plugins);
	return [
		['Nama', esc(config.botName)],
		['Username', ctx.botInfo?.username ? '@' + esc(ctx.botInfo.username) : '-'],
		['Bot ID', code(ctx.botInfo?.id ?? '-')],
		['Uptime', fmtUptime(process.uptime())],
		['Command', String(all.length)],
		['Kategori', String(new Set(all.map(categoryOf)).size)],
		['Prefix', prefixList()],
		['Tanpa Prefix', esc({ off: 'Off', private: 'Chat pribadi', all: 'Semua chat' }[getNoPrefixMode()])],
		['Mode', getMode() === 'self' ? 'Self (owner saja)' : 'Public'],
		['Library', libraryName()],
	];
}

export function systemRows() {
	return [
		['Platform', osName()],
		['Node.js', esc(process.version)],
		['Server Uptime', fmtUptime(os.uptime())],
		['RAM Bot', `${mb(process.memoryUsage().rss)} MB`],
		['RAM Server', `${gb(os.totalmem() - os.freemem())} / ${gb(os.totalmem())} GB`],
		['CPU', `${os.cpus().length} Core`],
	];
}

export function timeRows() {
	const now = new Date();
	return [
		['Tanggal', esc(fmtDate(now))],
		['Waktu', `${fmtTime(now)} ${zoneName()}`],
		['Zona Waktu', esc(config.timezone || 'Asia/Jakarta')],
	];
}

export function aboutRows(ctx, plugins) {
	const all = visiblePlugins(ctx, plugins);
	return [
		['Bot', esc(config.botName)],
		['Developer', esc(config.author)],
		['Fitur', `${all.length} command di ${new Set(all.map(categoryOf)).size} kategori`],
		['Library', libraryName()],
	];
}

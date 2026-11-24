import config from '../config.js';
import { esc } from './tele/ui.js';

const tz = () => config.timezone || 'Asia/Jakarta';
const ZONE_NAME = { 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };

export const zoneName = () => ZONE_NAME[tz()] || tz();

export const fmtDate = (d = new Date()) =>
	new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz() }).format(d);

export const fmtTime = (d = new Date()) =>
	new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: tz() }).format(d);

export const fmtShort = (ms) =>
	new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz() }).format(new Date(ms));

export function greeting() {
	const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: tz() }).format(new Date()));
	if (hour < 11) return { emoji: '🌅', text: 'Selamat Pagi' };
	if (hour < 15) return { emoji: '☀️', text: 'Selamat Siang' };
	if (hour < 18) return { emoji: '🌇', text: 'Selamat Sore' };
	return { emoji: '🌙', text: 'Selamat Malam' };
}

export function fmtUptime(seconds) {
	const d = Math.floor(seconds / 86400);
	const h = Math.floor((seconds % 86400) / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = Math.floor(seconds % 60);
	return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`, `${s}s`].filter(Boolean).join(' ');
}

export const gb = (bytes) => (bytes / 1024 ** 3).toFixed(2);
export const mb = (bytes) => (bytes / 1024 ** 2).toFixed(1);

export function fmtSize(bytes) {
	if (bytes >= 1024 ** 3) return `${gb(bytes)} GB`;
	if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
	return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const fmtNumber = (n) => Number(n || 0).toLocaleString('id-ID');
export const yesNo = (v) => (v ? 'Yes' : 'No');

export const fullName = (u) => [u?.first_name, u?.last_name].filter(Boolean).join(' ') || u?.title || u?.username || 'Tanpa nama';


export function splitText(text, max = 3500) {
	const out = [];
	let rest = String(text ?? '');
	while (rest.length > max) {
		let cut = rest.lastIndexOf('\n\n', max);
		if (cut < max * 0.4) cut = rest.lastIndexOf('\n', max);
		if (cut < max * 0.4) cut = rest.lastIndexOf(' ', max);
		if (cut < max * 0.4) cut = max;
		out.push(rest.slice(0, cut).trimEnd());
		rest = rest.slice(cut).trimStart();
	}
	if (rest) out.push(rest);
	return out;
}

const inline = (s) =>
	s
		.replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>')
		.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
		.replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1<i>$2</i>')
		.replace(/^(\s*)[-*]\s+/gm, '$1• ');


export function mdToHtml(markdown) {
	return String(markdown ?? '')
		.split(/(```[\s\S]*?```)/g)
		.map((part) => {
			if (part.startsWith('```') && part.endsWith('```') && part.length >= 6) {
				const body = part.slice(3, -3).replace(/^[^\n]*\n/, '');
				return `<pre>${esc(body.trimEnd())}</pre>`;
			}
			return part
				.split(/(`[^`\n]+`)/g)
				.map((s) => (s.length > 2 && s.startsWith('`') && s.endsWith('`') ? `<code>${esc(s.slice(1, -1))}</code>` : inline(esc(s))))
				.join('');
		})
		.join('');
}


/** 1536 → "1.5 KB". Satuan otomatis dari B sampai TB. */
export function fmtBytes(bytes, digits = 1) {
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	let n = Math.max(0, Number(bytes) || 0);
	let i = 0;
	while (n >= 1024 && i < units.length - 1) {
		n /= 1024;
		i++;
	}
	return `${i === 0 || n >= 100 ? Math.round(n) : n.toFixed(digits)} ${units[i]}`;
}

/** Detik → "1 jam 5 menit" (maksimal dua satuan terbesar). */
export function fmtDuration(seconds) {
	seconds = Math.max(0, Math.round(seconds));
	const parts = [];
	for (const [label, size] of [['hari', 86400], ['jam', 3600], ['menit', 60], ['detik', 1]]) {
		const n = Math.floor(seconds / size);
		if (n) {
			parts.push(`${n} ${label}`);
			seconds -= n * size;
		}
	}
	return parts.slice(0, 2).join(' ') || '0 detik';
}

/** Waktu (ms) → "5 menit lalu" / "2 jam lagi". */
export function timeAgo(ms, now = Date.now()) {
	const diff = Math.round((ms - now) / 1000);
	const text = fmtDuration(Math.abs(diff));
	return diff > 0 ? `${text} lagi` : Math.abs(diff) < 5 ? 'baru saja' : `${text} lalu`;
}

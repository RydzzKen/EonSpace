import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import config from '../config.js';
import { paint, mix, darken, lighten, center, padVisible, clipVisible, visibleLength, spaced, termWidth } from './ansi.js';
import { palette as c, grape, nameGradient } from './theme.js';
import { SPRITE_GRAPE, WORDMARK, WORDMARK_WIDTH, renderSprite, spriteWidth } from './art.js';
import { fmtBytes, fmtDate, fmtTime, zoneName } from '../lib/format.js';
import { sleep } from '../lib/utils.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MARGIN = '  ';
const BOX_MAX = 62;

export const readVersion = () => {
	try {
		return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '?';
	} catch {
		return '?';
	}
};

export function renderWordmark(grad = nameGradient) {
	const rows = WORDMARK.length;
	return WORDMARK.map((row, y) =>
		[...row]
			.map((ch, x) => {
				if (ch === ' ') return ch;
				const base = lighten(grad(x / (WORDMARK_WIDTH - 1)), 0.18 * (1 - y / (rows - 1)));
				return paint(ch === '█' ? base : mix(darken(base, 0.5), grape.deep, 0.45), ch);
			})
			.join('')
	);
}

export function renderCompact(grad = nameGradient) {
	const letters = [...'EONSPACE'];
	return [letters.map((ch, i) => paint(grad(i / (letters.length - 1)), ch)).join(' ')];
}

const SEP = paint(c.dim, ' • ');
const join = (...parts) => parts.join(SEP);
export { join as joinParts };

export function boxInner(groups, max = BOX_MAX) {
	const need = groups.map((rows) => {
		const pad = Math.max(...rows.map(([label]) => label.length)) + 2;
		return Math.max(...rows.map(([, value]) => pad + visibleLength(value)));
	});
	return Math.min(Math.max(...need, 24), Math.max(max, 14));
}

export function box(title, rows, inner = 44) {
	const pad = Math.max(...rows.map(([label]) => label.length)) + 2;
	const label = paint(c.gold, spaced(title.toUpperCase()));
	const line = (text) => MARGIN + paint(c.dim, '│ ') + padVisible(clipVisible(text, inner), inner) + paint(c.dim, ' │');
	const fill = Math.max(inner - spaced(title).length - 1, 1);
	return [
		MARGIN + paint(c.dim, '╭ ') + label + paint(c.dim, ' ' + '─'.repeat(fill) + '─╮'),
		...rows.map(([name, value]) => line(paint(c.gold, name.padEnd(pad)) + value)),
		MARGIN + paint(c.dim, '╰' + '─'.repeat(inner + 2) + '╯'),
	];
}

const walkFiles = (dir) => {
	let out = [];
	let entries = [];
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return out;
	}
	for (const entry of entries) {
		if (entry.name.startsWith('_') || entry.name === 'node_modules') continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out = out.concat(walkFiles(full));
		else if (entry.name.endsWith('.js')) out.push(full);
	}
	return out;
};

const pluginStats = () => {
	const files = walkFiles(path.join(ROOT, 'plugins', 'tele'));
	const commands = new Set();

	for (const file of files) {
		let source = '';
		try {
			source = fs.readFileSync(file, 'utf8');
		} catch {
			continue;
		}
		for (const match of source.matchAll(/command\s*:\s*\[([^\]]*)\]/g)) {
			for (const cmd of match[1].matchAll(/['"`]([^'"`]+)['"`]/g)) commands.add(cmd[1]);
		}
		for (const match of source.matchAll(/command\s*:\s*['"`]([^'"`]+)['"`]/g)) commands.add(match[1]);
	}

	return { files: files.length, commands: commands.size };
};

const dataInfo = () => {
	const dir = path.resolve(ROOT, config.dataDir || 'data');
	let files = 0;
	let bytes = 0;
	try {
		for (const name of fs.readdirSync(dir)) {
			const stat = fs.statSync(path.join(dir, name));
			if (!stat.isFile() || name.endsWith('.tmp')) continue;
			files++;
			bytes += stat.size;
		}
	} catch {}
	return { files, bytes };
};

export async function buildBanner(cols = termWidth()) {
	const full = !cols || cols >= WORDMARK_WIDTH + 4;
	const medium = !full && cols >= spriteWidth() + 2;
	const wide = full ? WORDMARK_WIDTH : Math.max(spriteWidth(), 20);
	const span = cols ? Math.min(wide, cols - MARGIN.length) : wide;
	const mid = (text) => MARGIN + center(cols ? clipVisible(text, cols - MARGIN.length) : text, span);

	const plugins = pluginStats();
	const data = dataInfo();
	const now = new Date();
	const lockOn = Boolean(String(config.startup?.password ?? '').trim());

	const system = [
		['Node', paint(c.text, join(process.version, `${process.platform} ${process.arch}`, `${os.cpus().length} core`))],
		['Memori', paint(c.text, join(`${fmtBytes(process.memoryUsage().rss)} dipakai`, `${fmtBytes(os.totalmem())} total`))],
		['Plugin', paint(c.yellow, join(`${plugins.files} file`, `${plugins.commands} command`))],
		['Database', paint(c.green, join('aktif', `${data.files} file`, fmtBytes(data.bytes)))],
		['Waktu', paint(c.text, join(fmtDate(now), `${fmtTime(now).slice(0, 5)} ${zoneName()}`))],
	];

	const developer = String(config.author || 'RydzzKen').replace(/^@/, '');
	const strip = (url) => String(url || '').replace(/^https?:\/\//, '');
	const thanks = [
		['Developer', paint(c.text, `@${developer}`)],
		config.telegram && ['Telegram', paint(c.text, strip(config.telegram))],
		config.instagram && ['Instagram', paint(c.text, strip(config.instagram))],
		...(config.startup?.thanks || []).map(([label, value]) => [label, paint(c.text, value)]),
	].filter(Boolean);

	const tagline = config.startup?.tagline || 'ASISTEN ◆ DOWNLOADER ◆ TOOLS ◆ GRUP';
	const info = paint(c.dim, `v${readVersion()} • Telegram • Plugin + ${lockOn ? 'Lock' : 'No Lock'}`);

	const lines = [''];
	if (full || medium) {
		const pad = ' '.repeat(Math.max(0, Math.floor((span - spriteWidth()) / 2)));
		lines.push(...renderSprite(SPRITE_GRAPE).map((row) => MARGIN + pad + row), '');
	}
	lines.push(...(full ? renderWordmark() : renderCompact()).map((row) => (full ? MARGIN + row : mid(row))), '');
	lines.push(mid(paint(c.gold, tagline)), mid(info), '');
	const inner = boxInner([system, thanks], cols ? cols - 6 : BOX_MAX);
	lines.push(...box('sistem', system, inner), ...box('tq to', thanks, inner), '');
	return lines;
}

export async function showBanner() {
	const lines = await buildBanner();
	const animate =
		config.startup?.animation !== false &&
		!process.env.NO_ANIM &&
		!process.env.CI &&
		Boolean(process.stdout.isTTY);

	if (!animate) {
		console.log(lines.join('\n'));
		return;
	}

	for (const line of lines) {
		console.log(line);
		await sleep(14);
	}
}

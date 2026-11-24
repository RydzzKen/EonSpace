// Katalog menu: plugin mana yang tampil, dikelompokkan jadi kategori, dan siapa yang boleh melihatnya.
// Fungsi di sini murni (tidak menyentuh Telegram), jadi mudah diuji.

import { commandsOf, describe } from '../plugins.js';
import { isOwner } from '../guards.js';
import { topCommands } from '../../../lib/tele/db.js';
import { menuSettings } from './settings.js';
export const DEFAULT_CATEGORY = 'lainnya';

const LABELS = {
	utama: 'Main',
	downloader: 'Downloader',
	ai: 'AI',
	search: 'Search',
	tools: 'Tools',
	internet: 'Internet',
	maker: 'Maker',
	group: 'Group',
	encrypt: 'Encrypt',
	owner: 'Owner',
	lainnya: 'Lainnya',
};


export const CATEGORY_ORDER = ['utama', 'downloader', 'ai', 'search', 'tools', 'internet', 'maker', 'group', 'encrypt', 'owner', DEFAULT_CATEGORY];

const titleCase = (cat) => cat.charAt(0).toUpperCase() + cat.slice(1);
export function labelOf(cat) {
	const custom = menuSettings().labels[cat];
	const text = typeof custom === 'string' ? custom : custom?.label;
	return String(text || LABELS[cat] || titleCase(cat));
}


export const styleOf = (cat) => menuSettings().styles[cat] ?? 'primary';
export const categoryOf = (plugin) => plugin.category || DEFAULT_CATEGORY;
export const primaryOf = (plugin) => commandsOf(plugin)[0];

export function fungsiOf(plugin, max = menuSettings().describeMax) {
	const full = describe(plugin).text.replace(/\s+/g, ' ').trim();
	let text = full.replace(/\s*\([^)]*\)/g, '').trim() || full;
	text = text.split(/(?<=[.!?])\s+(?=[A-Z])/)[0].replace(/[.\s]+$/, '');
	const chars = Array.from(text);
	if (chars.length > max) {
		const cut = chars.slice(0, max - 1).join('');
		text = (cut.replace(/\s+\S*$/, '') || cut) + '…';
	}
	return text || '-';
}

export function visiblePlugins(ctx, plugins) {
	const owner = isOwner(ctx);
	return [...plugins.values()].filter((p) => p.command && !p.hidden && (!p.owner || owner));
}

function rank(cat) {
	const i = CATEGORY_ORDER.indexOf(cat);
	return i === -1 ? CATEGORY_ORDER.indexOf('owner') - 0.5 : i;
}

export function categoriesOf(ctx, plugins) {
	const counts = new Map();
	for (const p of visiblePlugins(ctx, plugins)) counts.set(categoryOf(p), (counts.get(categoryOf(p)) || 0) + 1);
	return [...counts]
		.map(([cat, count]) => ({ cat, count, label: labelOf(cat) }))
		.sort((a, b) => rank(a.cat) - rank(b.cat) || a.cat.localeCompare(b.cat));
}

export function itemsOf(ctx, plugins, cat) {
	return visiblePlugins(ctx, plugins)
		.filter((p) => categoryOf(p) === cat)
		.sort((a, b) => primaryOf(a).localeCompare(primaryOf(b)));
}

const ACCESS = [
	{ key: 'all', label: 'Umum' },
	{ key: 'group', label: 'Grup' },
	{ key: 'admin', label: 'Admin' },
	{ key: 'private', label: 'Pribadi' },
	{ key: 'owner', label: 'Owner' },
];

export function accessOf(plugin) {
	if (plugin.owner) return 'owner';
	if (plugin.admin) return 'admin';
	if (plugin.group || plugin.botAdmin) return 'group';
	if (plugin.private) return 'private';
	return 'all';
}


export function groupByAccess(items) {
	const groups = ACCESS.map(({ key, label }) => ({ key, label, items: items.filter((p) => accessOf(p) === key) })).filter((g) => g.items.length);
	if (groups.length === 1) groups[0].label = '';
	return groups;
}

export function popularItems(ctx, plugins, limit = menuSettings().popular) {
	if (!limit) return [];
	const visible = visiblePlugins(ctx, plugins);
	const out = [];
	for (const [name] of topCommands(30)) {
		const plugin = visible.find((p) => commandsOf(p).includes(name));
		if (plugin && !out.includes(plugin)) out.push(plugin);
		if (out.length >= limit) break;
	}
	return out;
}

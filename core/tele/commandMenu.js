import config from '../../config.js';
import { commandsOf, describe, isGroupOnly } from './plugins.js';
import { db } from '../../lib/tele/db.js';
import { createLogger } from '../../lib/logger.js';

const log = createLogger('commandMenu');

const NAME = /^[a-z0-9_]{1,32}$/;
const MAX_DESC = 80; 
const lastApplied = new Map();

const settings = () => config.commandMenu || {};
const cut = (text) => (Array.from(text).length > MAX_DESC ? Array.from(text).slice(0, MAX_DESC - 1).join('') + '…' : text);

const AUDIENCES = {
	private: (p) => !p.owner && !isGroupOnly(p),
	group: (p) => !p.owner && !p.private && !p.admin,
	admin: (p) => !p.owner && !p.private,
	owner: (p) => !isGroupOnly(p),
};

export function buildLists(plugins) {
	const cfg = settings();
	const max = Math.min(Math.max(Number(cfg.max) || 15, 1), 100);
	const entries = [];
	for (const plugin of plugins.values()) {
		if (!plugin.command) continue;
		const cmds = commandsOf(plugin);
		const name = cmds.find((c) => NAME.test(c));
		if (!name) continue;
		entries.push({ plugin, names: cmds, name, description: cut(describe(plugin).text) });
	}

	const usage = (entry) => Math.max(0, ...entry.names.map((n) => db.stats.commands[n] || 0));
	const seed = cfg.seed || [];

	const lists = {};
	for (const [audience, allowed] of Object.entries(AUDIENCES)) {
		const pool = entries.filter((e) => allowed(e.plugin));
		const used = new Set();
		const out = [];
		const take = (entry) => {
			if (!entry || used.has(entry.name) || out.length >= max) return;
			used.add(entry.name);
			out.push({ command: entry.name, description: entry.description });
		};
		const find = (cmd) => pool.find((e) => e.names.includes(String(cmd).toLowerCase()));

		for (const cmd of cfg.pinned?.[audience] || []) take(find(cmd));
		if (cfg.auto !== false) {
			[...pool]
				.filter((e) => usage(e) > 0)
				.sort((a, b) => usage(b) - usage(a) || a.name.localeCompare(b.name))
				.forEach(take);
			seed.forEach((cmd) => take(find(cmd)));
		}
		lists[audience] = out;
	}
	return lists;
}

export async function syncCommandMenu(bot, { force = false } = {}) {
	if (settings().enabled === false) return { skipped: true };

	const lists = buildLists(bot.context.plugins);
	const jobs = [
		['private', { type: 'default' }, lists.private],
		['group', { type: 'all_group_chats' }, lists.group],
		['admin', { type: 'all_chat_administrators' }, lists.admin],
		...(global.teleOwner || [])
			.filter((id) => /^\d+$/.test(id))
			.map((id) => [`owner:${id}`, { type: 'chat', chat_id: Number(id) }, lists.owner]),
	];

	const result = { applied: [], failed: [] };
	for (const [key, scope, commands] of jobs) {
		const signature = JSON.stringify(commands);
		if (!force && lastApplied.get(key) === signature) continue;
		try {
			await bot.telegram.setMyCommands(commands, { scope });
			lastApplied.set(key, signature);
			result.applied.push(key);
		} catch (e) {
			if (!key.startsWith('owner:')) log.warn(`${key}:`, e.message);
			result.failed.push(key);
		}
	}
	return result;
}

export function startCommandMenu(bot) {
	if (settings().enabled === false) return;
	syncCommandMenu(bot, { force: true }).catch((e) => log.warn(e.message));

	const minutes = Number(settings().refreshMinutes);
	if (settings().auto !== false && minutes > 0) {
		const timer = setInterval(() => syncCommandMenu(bot).catch(() => {}), minutes * 60_000);
		timer.unref?.();
	}
}

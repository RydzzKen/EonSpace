import path from 'path';
import config from '../../config.js';
import { createStore } from '../../core/store.js';
import { ROOT } from '../files.js';
export const dataDir = () => path.resolve(ROOT, config.dataDir || 'data');

const store = createStore(path.join(dataDir(), 'db.json'), {
	settings: {},
	groups: {},
	stats: { since: Date.now(), total: 0, commands: {} },
	banned: {},
	known: {},
	notes: {},
	reminders: [],
});

export const db = store.data;
export const save = store.save;
export const flush = store.flush;

export function group(chatId) {
	const key = String(chatId);
	const g = (db.groups[key] ||= {});
	g.welcome ||= { on: false, text: null };
	g.bye ||= { on: false, text: null };
	g.antilink ||= { on: false, action: 'delete' };
	g.warns ||= {};
	g.rules ??= '';
	return g;
}

export function countCommand(name) {
	const s = db.stats;
	s.commands[name] = (s.commands[name] || 0) + 1;
	s.total = (s.total || 0) + 1;
	save();
}

export function topCommands(limit = 10) {
	return Object.entries(db.stats.commands)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, limit);
}

export const isBanned = (userId) => Boolean(db.banned[String(userId)]);

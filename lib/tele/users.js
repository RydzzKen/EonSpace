import fs from 'fs';
import path from 'path';
import config from '../../config.js';
import { createLogger } from '../logger.js';
import { ROOT } from '../files.js';

const log = createLogger('users');
const dataDir = () => path.resolve(ROOT, config.dataDir || 'data');
const dataFile = () => path.join(dataDir(), 'users.json');

const GROUP_TYPES = new Set(['group', 'supergroup']);

let db = null;
let dirty = false;
let timer = null;
let saveAt = 0;

function load() {
	if (db) return db;
	db = new Map();
	try {
		const raw = JSON.parse(fs.readFileSync(dataFile(), 'utf8'));
		for (const rec of raw.chats || []) if (rec?.id !== undefined) db.set(String(rec.id), rec);
	} catch (e) {
		if (e.code !== 'ENOENT') log.error('Gagal membaca users.json, mulai dari kosong:', e.message);
	}
	return db;
}

export function flush() {
	if (!dirty || !db) return;
	try {
		fs.mkdirSync(dataDir(), { recursive: true });
		const tmp = dataFile() + '.tmp';
		fs.writeFileSync(tmp, JSON.stringify({ version: 1, chats: [...db.values()] }));
		fs.renameSync(tmp, dataFile());
		dirty = false;
	} catch (e) {
		log.error('Gagal menyimpan users.json:', e.message);
	}
}

function scheduleSave(ms) {
	dirty = true;
	const at = Date.now() + ms;
	if (timer && saveAt <= at) return;
	clearTimeout(timer);
	saveAt = at;
	timer = setTimeout(() => {
		timer = null;
		flush();
	}, ms);
	timer.unref?.();
}

process.on('exit', flush);

export function reload() {
	clearTimeout(timer);
	timer = null;
	db = null;
	dirty = false;
	return load().size;
}

export function trackChat(chat, from) {
	if (!chat || chat.id === undefined) return null;
	const map = load();
	const id = String(chat.id);
	const now = Date.now();
	const isNew = !map.has(id);
	const rec = map.get(id) || { id: chat.id, type: chat.type, first: now };

	const name =
		chat.type === 'private' ? [chat.first_name, chat.last_name].filter(Boolean).join(' ') : chat.title || '';
	const username = chat.username || '';
	const lang = chat.type === 'private' ? from?.language_code || rec.lang : rec.lang;

	const important = isNew || rec.blocked || rec.name !== name || rec.username !== username || rec.type !== chat.type;

	rec.type = chat.type;
	rec.name = name;
	rec.username = username;
	if (lang) rec.lang = lang;
	rec.last = now;
	if (rec.blocked) {
		rec.blocked = false;
		delete rec.blockedAt;
	}
	map.set(id, rec);
	scheduleSave(important ? 2_000 : 60_000);
	return rec;
}


export function setBlocked(chatId, flag = true) {
	const rec = load().get(String(chatId));
	if (!rec || !!rec.blocked === flag) return false;
	if (flag) {
		rec.blocked = true;
		rec.blockedAt = Date.now();
	} else {
		rec.blocked = false;
		delete rec.blockedAt;
	}
	scheduleSave(2_000);
	return true;
}

export function list({ type = 'all', includeBlocked = false, exclude = [] } = {}) {
	const skip = new Set(exclude.map(String));
	return [...load().values()]
		.filter((r) => {
			if (skip.has(String(r.id))) return false;
			if (!includeBlocked && r.blocked) return false;
			if (type === 'users') return r.type === 'private';
			if (type === 'groups') return GROUP_TYPES.has(r.type);
			return r.type === 'private' || GROUP_TYPES.has(r.type);
		})
		.sort((a, b) => a.first - b.first);
}

export function counts() {
	const now = Date.now();
	const all = [...load().values()];
	const active = all.filter((r) => !r.blocked);
	const users = active.filter((r) => r.type === 'private');
	const groups = active.filter((r) => GROUP_TYPES.has(r.type));
	const since = (ms) => active.filter((r) => now - r.last <= ms).length;
	return {
		total: all.length,
		users: users.length,
		groups: groups.length,
		blocked: all.filter((r) => r.blocked).length,
		active24h: since(24 * 3600e3),
		active7d: since(7 * 24 * 3600e3),
		lastSeen: all.reduce((max, r) => Math.max(max, r.last || 0), 0) || null,
	};
}

export const all = () => [...load().values()];

export const storagePath = dataFile;

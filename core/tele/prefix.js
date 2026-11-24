import config from '../../config.js';
import { db, save } from '../../lib/tele/db.js';

export const NO_PREFIX_MODES = ['off', 'private', 'all'];
const MAX_PREFIX_LENGTH = 3;

export function normalizePrefixes(input) {
	const tokens = Array.isArray(input) ? input : String(input ?? '').split(/\s+/);
	const out = [];
	for (const raw of tokens) {
		const t = String(raw).trim();
		if (!t || /\s/.test(t) || Array.from(t).length > MAX_PREFIX_LENGTH) continue;
		if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
	}
	if (!out.includes('/')) out.push('/');
	return out;
}

export const getPrefixes = () => normalizePrefixes(db.settings.prefix ?? config.prefix ?? '/');
export const primaryPrefix = () => getPrefixes()[0];

export function setPrefixes(list) {
	db.settings.prefix = normalizePrefixes(list);
	save();
	return db.settings.prefix;
}

export function resetPrefixes() {
	delete db.settings.prefix;
	save();
	return getPrefixes();
}

function normalizeMode(value) {
	if (value === true) return 'all';
	if (value === false || value == null) return 'off';
	const v = String(value).toLowerCase();
	return NO_PREFIX_MODES.includes(v) ? v : 'off';
}

export const getNoPrefixMode = () => normalizeMode(db.settings.noPrefix ?? config.noPrefix);

export function setNoPrefixMode(mode) {
	db.settings.noPrefix = normalizeMode(mode);
	save();
	return db.settings.noPrefix;
}

const HEAD = /^([^\s@]+)(?:@([A-Za-z0-9_]+))?(\s+|$)/;

function split(rest, botUsername) {
	const m = rest.match(HEAD);
	if (!m) return null;
	if (m[2] && botUsername && m[2].toLowerCase() !== botUsername.toLowerCase()) return null; // ditujukan ke bot lain
	return { command: m[1].toLowerCase(), cut: m[0].length };
}

export function parseCommand(text, { isPrivate, botUsername, has }) {
	if (!text) return null;
	const lower = text.toLowerCase();

	const make = (prefix, command, offset) => {
		const body = text.slice(offset).trim();
		return { prefix, command, text: body, args: body ? body.split(/\s+/) : [], argsOffset: offset };
	};
	const sorted = [...getPrefixes()].sort((a, b) => b.length - a.length);
	for (const p of sorted) {
		if (!lower.startsWith(p.toLowerCase())) continue;
		const head = split(text.slice(p.length), botUsername);
		if (head && has(head.command, false)) return make(text.slice(0, p.length), head.command, p.length + head.cut);
	}

	const mode = getNoPrefixMode();
	if (mode === 'all' || (mode === 'private' && isPrivate)) {
		const head = split(text, botUsername);
		if (head && has(head.command, true)) return make('', head.command, head.cut);
	}
	return null;
}

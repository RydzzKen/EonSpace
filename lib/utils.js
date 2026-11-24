import crypto from 'crypto';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const clamp = (n, min, max) => Math.min(Math.max(n, min), max);
export const randInt = (min, max) => crypto.randomInt(Math.ceil(min), Math.floor(max) + 1);
export const pick = (list) => list[crypto.randomInt(list.length || 1)];

export function shuffle(list) {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i--) {
		const j = crypto.randomInt(i + 1);
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

export const uniq = (list) => [...new Set(list)];

export async function mapLimit(items, limit, fn) {
	const results = new Array(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const i = next++;
			results[i] = await fn(items[i], i);
		}
	};
	await Promise.all(Array.from({ length: Math.min(Math.max(limit, 1), items.length) }, worker));
	return results;
}

export function withTimeout(promise, ms, label = 'Proses') {
	let timer;
	const timeout = new Promise((_, reject) => {
		timer = setTimeout(() => reject(new Error(`${label} melebihi ${Math.round(ms / 1000)} detik`)), ms);
	});
	return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function retry(fn, { tries = 3, delay = 500, factor = 2, shouldRetry = () => true } = {}) {
	let wait = delay;
	for (let attempt = 1; ; attempt++) {
		try {
			return await fn(attempt);
		} catch (e) {
			if (attempt >= tries || !shouldRetry(e)) throw e;
			await sleep(wait);
			wait *= factor;
		}
	}
}

export function debounce(fn, ms) {
	let timer;
	const wrapped = (...args) => {
		clearTimeout(timer);
		timer = setTimeout(() => fn(...args), ms);
		timer.unref?.();
	};
	wrapped.cancel = () => clearTimeout(timer);
	return wrapped;
}

export function once(fn) {
	let done = false;
	let value;
	return (...args) => (done ? value : ((done = true), (value = fn(...args))));
}


export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function safeJson(text, fallback = null) {
	try {
		return JSON.parse(text);
	} catch {
		return fallback;
	}
}

export const slugify = (text, max = 30) =>
	String(text ?? '')
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, max);

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
export const extractUrls = (text) => uniq(String(text ?? '').match(URL_RE) || []);
export function isUrl(text) {
	try {
		const u = new URL(String(text).trim());
		return u.protocol === 'http:' || u.protocol === 'https:';
	} catch {
		return false;
	}
}

const SPAN_UNITS = [
	[/^(?:minggu|week|w)(?![a-z])/, 604800],
	[/^(?:hari|day|d)(?![a-z])/, 86400],
	[/^(?:jam|hour|j|h)(?![a-z])/, 3600],
	[/^(?:menit|mnt|min|m)(?![a-z])/, 60],
	[/^(?:detik|dtk|sec|s)(?![a-z])/, 1],
];

export function parseSpan(input) {
	let text = String(input ?? '').trim().toLowerCase().replace(/,/g, '.');
	let seconds = 0;
	let found = false;
	for (;;) {
		const m = text.match(/^(\d+(?:\.\d+)?)\s*/);
		if (!m) break;
		const after = text.slice(m[0].length);
		const unit = SPAN_UNITS.find(([re]) => re.test(after));
		if (!unit) break;
		seconds += Number(m[1]) * unit[1];
		text = after.replace(unit[0], '').trim();
		found = true;
	}
	if (!found || !(seconds > 0)) return null;
	return { seconds: Math.round(seconds), rest: text };
}

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ensureDir = (dir) => (fs.mkdirSync(dir, { recursive: true }), dir);
export const exists = (file) => fs.existsSync(file);

export function readJson(file, fallback = null) {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'));
	} catch {
		return fallback;
	}
}


export function writeJson(file, data, space = 1) {
	ensureDir(path.dirname(file));
	const tmp = `${file}.${process.pid}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(data, null, space));
	fs.renameSync(tmp, file);
}

export const tmpDir = () => ensureDir(path.join(ROOT, 'tmp'));

export const tmpFile = (ext = '') => path.join(tmpDir(), `${Date.now()}-${crypto.randomBytes(3).toString('hex')}${ext}`);

export function cleanTmp(maxAgeMs = 60 * 60 * 1000) {
	let removed = 0;
	const dir = path.join(ROOT, 'tmp');
	let names = [];
	try {
		names = fs.readdirSync(dir);
	} catch {
		return 0;
	}
	for (const name of names) {
		const file = path.join(dir, name);
		try {
			const stat = fs.statSync(file);
			if (Date.now() - stat.mtimeMs < maxAgeMs) continue;
			fs.rmSync(file, { recursive: true, force: true });
			removed++;
		} catch {}
	}
	return removed;
}

export function dirSize(dir) {
	let total = 0;
	try {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			const full = path.join(dir, entry.name);
			total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size;
		}
	} catch {}
	return total;
}


export const systemTmp = () => os.tmpdir();

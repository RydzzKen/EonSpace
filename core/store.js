import fs from 'fs';
import path from 'path';
import { createLogger } from '../lib/logger.js';

const log = createLogger('store');

export function createStore(file, defaults = {}, { delay = 1500 } = {}) {
	let data = structuredClone(defaults);

	try {
		const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
		data = { ...structuredClone(defaults), ...raw };
	} catch (e) {
		if (e.code !== 'ENOENT') {
			const backup = `${file}.corrupt-${Date.now()}`;
			try {
				fs.renameSync(file, backup);
				log.error(`${path.basename(file)} rusak (${e.message}). Disalin ke ${path.basename(backup)}, mulai dari kosong.`);
			} catch {}
		}
	}

	let dirty = false;
	let timer = null;

	function flush() {
		if (!dirty) return;
		try {
			fs.mkdirSync(path.dirname(file), { recursive: true });
			const tmp = file + '.tmp';
			fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
			fs.renameSync(tmp, file);
			dirty = false;
		} catch (e) {
			log.error(`Gagal menyimpan ${path.basename(file)}:`, e);
		}
	}

	function save() {
		dirty = true;
		if (timer) return;
		timer = setTimeout(() => {
			timer = null;
			flush();
		}, delay);
		timer.unref?.();
	}

	process.on('exit', flush);

	return { data, save, flush, file };
}

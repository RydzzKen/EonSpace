import { stat } from 'fs/promises';
import config from '../../../config.js';
import { createLogger } from '../../../lib/logger.js';
import { menuSettings } from './settings.js';

const log = createLogger('menu');

const MIN_BYTES = 1024;
const MAX_BYTES = 50 * 1024 * 1024;

const cache = new Map();
const warned = new Set();

function warnOnce(key, text) {
	if (warned.has(key)) return;
	warned.add(key);
	log.warn(text);
}

export async function findMenuAudio() {
	const { audio } = menuSettings();
	if (!audio) return null;
	try {
		const info = await stat(audio);
		if (!info.isFile() || info.size < MIN_BYTES) return null;
		if (info.size > MAX_BYTES) {
			warnOnce(audio, `Lagu menu terlalu besar (${(info.size / 1048576).toFixed(1)} MB, maks 50 MB). Dilewati.`);
			return null;
		}
		return { file: audio, mtimeMs: info.mtimeMs };
	} catch {
		return null;
	}
}

export async function sendMenuAudio(ctx, { replyTo } = {}) {
	try {
		const found = await findMenuAudio();
		if (!found) return null;

		const voice = menuSettings().audioMode === 'voice';
		const method = voice ? 'sendVoice' : 'sendAudio';
		const extra = {
			message_thread_id: ctx.message?.is_topic_message ? ctx.message.message_thread_id : undefined,
			reply_parameters: replyTo ? { message_id: replyTo, allow_sending_without_reply: true } : undefined,
			...(voice ? {} : { title: 'Menu', performer: String(config.botName || '') }),
		};
		const send = (input) => ctx.telegram[method](ctx.chat.id, input, extra);

		let sent = null;
		const cached = cache.get(found.file);
		if (cached?.mtimeMs === found.mtimeMs) {
			sent = await send(cached.fileId).catch(() => null);
			if (!sent) cache.delete(found.file);
		}
		if (!sent) sent = await send({ source: found.file });

		const fileId = sent?.audio?.file_id ?? sent?.voice?.file_id;
		if (fileId) cache.set(found.file, { mtimeMs: found.mtimeMs, fileId });
		return sent;
	} catch (e) {
		log.warn('Gagal mengirim lagu menu:', e.message);
		return null;
	}
}

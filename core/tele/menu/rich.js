import { readFile, stat } from 'fs/promises';
import path from 'path';
import { callApi, TgError } from '../../../lib/tele/botapi.js';
import { esc } from '../../../lib/tele/ui.js';
import { createLogger } from '../../../lib/logger.js';
import { menuSettings } from './settings.js';

const menuLog = createLogger('menu');

const PHOTO_ID = 'menu';
const ATTACH = 'menu_photo';
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const BUTTON_STYLES = new Set(['primary', 'success', 'danger', 'link']);

const log = (...args) => menuLog.warn(...args);

const photoCache = new Map();
export async function loadPhoto(file) {
	if (!file) return null;
	try {
		const info = await stat(file);
		if (!info.isFile()) return null;
		if (info.size > MAX_PHOTO_BYTES) {
			log(`Foto ${path.basename(file)} terlalu besar (${(info.size / 1048576).toFixed(1)} MB, maks 10 MB). Dilewati.`);
			return null;
		}
		const cached = photoCache.get(file);
		if (cached && cached.mtimeMs === info.mtimeMs) return cached.photo;

		const photo = {
			buffer: await readFile(file),
			mime: MIME[path.extname(file).toLowerCase()] || 'image/jpeg',
			filename: path.basename(file),
		};
		photoCache.set(file, { mtimeMs: info.mtimeMs, photo });
		return photo;
	} catch {
		return null;
	}
}

const escAttr = (v) => esc(v).replace(/"/g, '&quot;');

// Tombol inline wajib punya url atau callback_data. Tombol tanpa keduanya
// (mis. url kosong karena env belum diisi) ditolak Telegram dengan
// "Text buttons are not allowed in the inline keyboard", jadi buang di sini.
export function validRows(rows = []) {
	return (Array.isArray(rows) ? rows : [])
		.map((row) => (Array.isArray(row) ? row.filter((b) => b && (b.url || b.callback_data)) : []))
		.filter((row) => row.length);
}

const replyMarkup = (rows) => {
	const inline_keyboard = validRows(rows);
	return inline_keyboard.length ? { inline_keyboard } : undefined;
};

export function richTable(headers, rows) {
	const head = `<tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>`;
	const body = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
	return `<table bordered striped>${head}${body}</table>`;
}

export function richDetails(title, bodyHtml, { open = false } = {}) {
	return `<details${open ? ' open' : ''}><summary>${title}</summary>${bodyHtml}</details>`;
}

export function richButtons(rows, align = 'center') {
	return validRows(rows)
		.map((row) => {
			const buttons = row
				.map((b) => {
					const style = BUTTON_STYLES.has(b.style) ? ` style="${b.style}"` : '';
					const label = esc(b.text);
					return b.url
						? `<tg-button type="url"${style} url="${escAttr(b.url)}">${label}</tg-button>`
						: `<tg-button type="callback_data"${style} data="${escAttr(b.callback_data)}">${label}</tg-button>`;
				})
				.join('');
			return `<tg-button-row align="${align}">${buttons}</tg-button-row>`;
		})
		.join('');
}

function buildRich(page, photo) {
	let html = '';
	if (photo) {
		const caption = page.caption ? `<figcaption>${esc(page.caption)}</figcaption>` : '';
		html += `<figure><img src="tg://photo?id=${PHOTO_ID}"/>${caption}</figure>`;
	}
	html += page.rich + richButtons(page.rows);

	const rich_message = { html, skip_entity_detection: true };
	const files = {};
	if (photo) {
		rich_message.media = [{ id: PHOTO_ID, media: { type: 'photo', media: `attach://${ATTACH}` } }];
		files[ATTACH] = photo;
	}
	return { rich_message, files };
}

const state = {
	richDisabled: false,
	editPhotoBroken: false,
};

const richEnabled = () => menuSettings().rich && !state.richDisabled;
const isNotModified = (e) => /message is not modified/i.test(e?.description || e?.message || '');

function noteRichError(e) {
	if (e instanceof TgError && e.code === 404) {
		state.richDisabled = true;
		log('Rich Messages gak tersedia di server Bot API ini. Pakai tampilan klasik.');
	} else {
		log('Rich Messages gagal ->', e.message);
	}
}

async function runChain(attempts) {
	let lastError;
	for (const [name, fn] of attempts) {
		if (name.startsWith('rich') && state.richDisabled) continue;
		try {
			return { used: name, result: await fn() };
		} catch (e) {
			if (isNotModified(e)) return { used: 'unchanged' };
			if (!(e instanceof TgError) || e.code === 429) throw e;
			if (name.startsWith('rich')) noteRichError(e);
			else log(`${name} gagal ->`, e.message);
			lastError = e;
		}
	}
	throw lastError || new Error('Tidak ada cara kirim yang tersedia.');
}

export async function sendPage(ctx, page, { replyTo } = {}) {
	const photo = page.photo ? await loadPhoto(page.photo) : null;
	const target = {
		chat_id: ctx.chat.id,
		message_thread_id: ctx.message?.is_topic_message ? ctx.message.message_thread_id : undefined,
		reply_parameters: replyTo ? { message_id: replyTo, allow_sending_without_reply: true } : undefined,
	};

	const attempts = [];
	if (richEnabled()) {
		const make = (withPhoto) => () => {
			const { rich_message, files } = buildRich(page, withPhoto ? photo : null);
			return callApi(ctx, 'sendRichMessage', { ...target, rich_message }, files);
		};
		if (photo) attempts.push(['rich+foto', make(true)]);
		attempts.push(['rich', make(false)]);
	}

	const reply_markup = replyMarkup(page.rows);
	if (photo) {
		attempts.push([
			'klasik+foto',
			() => callApi(ctx, 'sendPhoto', { ...target, caption: page.classic(1024), parse_mode: 'HTML', reply_markup }, { photo }),
		]);
	}
	attempts.push([
		'klasik',
		() =>
			callApi(ctx, 'sendMessage', {
				...target,
				text: page.classic(4096),
				parse_mode: 'HTML',
				reply_markup,
				link_preview_options: { is_disabled: true },
			}),
	]);

	return (await runChain(attempts)).result;
}

export async function editPage(ctx, page) {
	const msg = ctx.callbackQuery?.message;
	if (!msg) throw new Error('Pesan menu tidak ditemukan.');

	const target = { chat_id: msg.chat.id, message_id: msg.message_id };
	const mode = msg.rich_message ? 'rich' : msg.photo ? 'photo' : msg.text ? 'text' : 'rich';
	const photo = page.photo && !state.editPhotoBroken ? await loadPhoto(page.photo) : null;
	const reply_markup = replyMarkup(page.rows);

	const attempts = [];

	if ((mode === 'rich' || mode === 'text') && richEnabled()) {
		const make = (withPhoto) => async () => {
			const { rich_message, files } = buildRich(page, withPhoto ? photo : null);
			const result = await callApi(ctx, 'editMessageText', { ...target, rich_message }, files);
			if (!withPhoto && photo) state.editPhotoBroken = true;
			return result;
		};
		if (photo) attempts.push(['rich+foto', make(true)]);
		attempts.push(['rich', make(false)]);
	}

	if (mode === 'photo') {
		attempts.push([
			'klasik+foto',
			() => callApi(ctx, 'editMessageCaption', { ...target, caption: page.classic(1024), parse_mode: 'HTML', reply_markup }),
		]);
	} else {
		attempts.push([
			'klasik',
			() =>
				callApi(ctx, 'editMessageText', {
					...target,
					text: page.classic(4096),
					parse_mode: 'HTML',
					reply_markup,
					link_preview_options: { is_disabled: true },
				}),
		]);
	}

	return runChain(attempts);
}

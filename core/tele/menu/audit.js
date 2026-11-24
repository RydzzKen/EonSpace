import { mainPage, categoryPage, infoPage } from './pages.js';
import { categoriesOf } from './catalog.js';
import { visibleLength } from './style.js';

const EMOJI = /\p{Extended_Pictographic}/u;
const LIMIT = { caption: 1024, message: 4096, rich: 32_768, callback: 64 };

export function fakeCtx({ owner = false } = {}) {
	const id = owner ? Number(global.teleOwner?.[0]) || 1 : 0;
	return {
		from: { id, first_name: owner ? 'Owner' : 'User', username: 'contoh', language_code: 'id' },
		chat: { id, type: 'private' },
		botInfo: { id: 1, username: 'contoh_bot' },
		message: { message_id: 1, date: Math.floor(Date.now() / 1000), text: '/menu' },
	};
}

export function auditMenu(plugins) {
	const found = [];
	const add = (level, where, text) => found.push({ level, text: `${where}: ${text}` });

	function audit(where, page) {
		const classicCaption = page.classic(LIMIT.caption);
		const classicText = page.classic(LIMIT.message);

		for (const [view, html] of [['rich', page.rich], ['klasik', classicText], ['klasik foto', classicCaption]]) {
			if (EMOJI.test(html)) add('warn', where, `ada emoji di tampilan ${view}`);
		}
		if (visibleLength(classicCaption) > LIMIT.caption) add('error', where, `caption klasik lebih dari ${LIMIT.caption} karakter`);
		if (visibleLength(classicText) > LIMIT.message) add('error', where, `pesan klasik lebih dari ${LIMIT.message} karakter`);
		if (page.rich.length > LIMIT.rich) add('error', where, `rich message lebih dari ${LIMIT.rich} karakter`);

		for (const row of page.rows) {
			for (const b of row) {
				if (!b.text?.trim()) add('error', where, 'ada tombol tanpa teks');
				else if (EMOJI.test(b.text)) add('warn', where, `emoji di tombol "${b.text}"`);
				if (!b.url && !b.callback_data) add('error', where, `tombol "${b.text}" tanpa url atau callback_data`);
				if (b.callback_data && Buffer.byteLength(b.callback_data) > LIMIT.callback) {
					add('error', where, `callback_data "${b.callback_data}" lebih dari ${LIMIT.callback} byte (nama folder kategori terlalu panjang)`);
				}
			}
		}
	}

	for (const owner of [false, true]) {
		const ctx = fakeCtx({ owner });
		const who = owner ? 'owner' : 'user';
		audit(`menu utama (${who})`, mainPage(ctx, plugins));
		for (const { cat } of categoriesOf(ctx, plugins)) audit(`kategori ${cat} (${who})`, categoryPage(ctx, plugins, cat));
		audit(`tentang (${who})`, infoPage(ctx, plugins));
	}
	return found;
}

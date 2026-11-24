import * as cheerio from 'cheerio';
import config from '../../../config.js';
import { http, getBuffer, httpError } from '../../../lib/http.js';
import { fmtSize } from '../../../lib/format.js';
import { TXT, btn, keyboard, esc, notice, panel, stack, truncate, usage } from '../../../lib/tele/ui.js';

const MF_LINK = /(?:https?:\/\/)?(?:www\.)?mediafire\.com\/(file|file_premium|view|download|folder)\/(\w+)[^\s]*/i;

const SEND_LIMIT = (config.apiRoot ? 2000 : 50) * 1024 * 1024;

function findLink(text) {
	const m = MF_LINK.exec(text || '');
	if (!m) return null;
	const url = (/^https?:\/\//i.test(m[0]) ? m[0] : `https://${m[0]}`).replace(/[.,;:!?)\]]+$/, '');
	return { url, kind: m[1].toLowerCase(), id: m[2] };
}

async function mediafire({ url, id }) {
	const page = await http.get(url, { responseType: 'text' });
	const button = cheerio.load(page.data)('a#downloadButton');
	const scrambled = button.attr('data-scrambled-url');
	const download = scrambled ? Buffer.from(scrambled, 'base64').toString('utf8').trim() : button.attr('href');
	if (!/^https?:\/\//i.test(download || '')) throw new Error('Gagal mengambil link unduhan dari halaman Mediafire.');

	const res = await http.get('https://www.mediafire.com/api/1.5/file/get_info.php', {
		params: { response_format: 'json', quick_key: id },
	});
	const json = (typeof res.data === 'string' ? JSON.parse(res.data) : res.data)?.response;
	if (json?.result !== 'Success') throw new Error('Gagal mengambil info file.');
	const info = json.file_info;

	const size = parseInt(info.size, 10);
	const ext = String(info.filename).split('.').pop();
	return {
		filename: info.filename,
		ext,
		size: Number.isFinite(size) ? size : null,
		download,
		filetype: info.filetype,
		mimetype: info.mimetype || `application/${ext}`,
		privacy: info.privacy,
		owner: info.owner_name,
	};
}

const infoCard = (file, extra) =>
	stack(
		panel(
			'📁',
			'MEDIAFIRE',
			[
				['Nama', `<code>${esc(truncate(file.filename, 80))}</code>`],
				['Ukuran', file.size == null ? '-' : esc(fmtSize(file.size))],
				['Tipe File', esc(file.filetype || '-')],
				['MimeType', esc(truncate(file.mimetype, 60))],
				['Privasi', esc(file.privacy || '-')],
				['Owner', esc(truncate(file.owner || '-', 40))],
			],
			{ sub: 'Mediafire Downloader' }
		),
		extra
	);

export default {
	command: ['mediafire', 'mf'],
	description: 'Download file dari link Mediafire. Contoh: /mediafire https://www.mediafire.com/file/xxxx/nama.apk/file',
	usage: '<link mediafire>',
	category: 'downloader',
	cooldown: 8,

	async run(ctx) {
		const replied = ctx.message?.reply_to_message;
		const input = (ctx.text || '').trim() || replied?.text || replied?.caption || '';

		if (!input) {
			return ctx.reply(
				usage(ctx, {
					title: 'MEDIAFIRE DOWNLOADER',
					cmd: 'mediafire',
					args: '<link>',
					desc: 'Download file dari link Mediafire',
					examples: ['mediafire https://www.mediafire.com/file/xxxx/nama.apk/file'],
					notes: ['Bisa juga balas pesan yang berisi link Mediafire.', `Alias: <code>${esc(ctx.p)}mf</code>`, `Ukuran maksimal yang bisa dikirim bot: ${esc(fmtSize(SEND_LIMIT))}. File yang lebih besar diberi tombol link.`],
				}),
				TXT
			);
		}

		const link = findLink(input);
		if (!link) {
			return ctx.reply(notice('warn', 'LINK TIDAK VALID', 'Pastikan link Mediafire benar, contoh: <code>https://www.mediafire.com/file/…</code>'), TXT);
		}
		if (link.kind === 'folder') {
			return ctx.reply(notice('warn', 'LINK FOLDER', 'Link folder belum didukung. Kirim link file Mediafire-nya langsung.'), TXT);
		}

		const wait = await ctx.reply(notice('wait', 'MEMPROSES', 'Mengambil info file dari Mediafire…'), TXT);
		const edit = (text, extra = {}) =>
			ctx.telegram.editMessageText(ctx.chat.id, wait.message_id, undefined, text, { ...TXT, ...extra }).catch(() => {});

		try {
			const file = await mediafire(link);

			const buttons = [[btn.url('🌐 Buka di Mediafire', link.url, 'primary')]];
			if (file.size != null && file.size > SEND_LIMIT) {
				buttons.unshift([btn.url('🔗 Link Download', file.download, 'success')]);
				return edit(
					infoCard(file, notice('warn', 'FILE TERLALU BESAR', `Bot hanya bisa mengirim file sampai <b>${esc(fmtSize(SEND_LIMIT))}</b>. Unduh lewat tombol di bawah.`)),
					{ reply_markup: keyboard(buttons) }
				);
			}

			await edit(notice('wait', 'MENGUNDUH', `<code>${esc(truncate(file.filename, 80))}</code>${file.size == null ? '' : ` (${esc(fmtSize(file.size))})`}`));

			const { buffer, type } = await getBuffer(file.download, { timeout: 120_000, maxBytes: SEND_LIMIT });
			if (/html/i.test(type) && !/\.html?$/i.test(file.filename)) {
				throw new Error('Mediafire membalas halaman web, bukan file. Coba lagi nanti atau unduh lewat browser.');
			}

			await ctx.replyWithDocument(
				{ source: buffer, filename: file.filename },
				{
					caption: infoCard(file),
					parse_mode: 'HTML',
					reply_markup: keyboard(buttons),
					reply_parameters: ctx.message ? { message_id: ctx.message.message_id, allow_sending_without_reply: true } : undefined,
				}
			);
			await ctx.telegram.deleteMessage(ctx.chat.id, wait.message_id).catch(() => {});
		} catch (e) {
			console.error('[mediafire]', e);
			await edit(notice('err', 'GAGAL MENGAMBIL FILE', esc(httpError(e))));
		}
	},
};

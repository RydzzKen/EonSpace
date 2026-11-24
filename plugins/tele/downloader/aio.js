import config from '../../../config.js';
import { resolveMedia } from '../../../lib/scraper/omnify.js';
import { getBuffer, httpError } from '../../../lib/http.js';
import { fmtSize } from '../../../lib/format.js';
import { TXT, btn, keyboard, esc, notice, panel, stack, truncate, usage } from '../../../lib/tele/ui.js';

// Batas kirim file bot Telegram: 50 MB di server resmi, 2 GB kalau pakai Bot API server sendiri (config.apiRoot).
const SEND_LIMIT = (config.apiRoot ? 2000 : 50) * 1024 * 1024;
const MAX_SLIDES = 20; // maksimal foto/video yang dikirim dari satu postingan carousel
const RETRIES = 6; // file yang masih diproses server (punya jobKey): coba ambil lagi beberapa kali
const RETRY_MS = 3000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tooBig = (e) => /maxContentLength|maxBodyLength/i.test(e?.message || '');

// Unduh satu format ke Buffer (tanpa tergantung Telegram bisa/tidak mengakses link-nya).
async function fetchFile(f) {
	const tries = f.jobKey ? RETRIES : 1;
	for (let attempt = 1; ; attempt++) {
		try {
			const res = await getBuffer(f.url, { timeout: 120_000, maxBytes: SEND_LIMIT });
			if (/json|html/i.test(res.type)) throw new Error('Server belum selesai menyiapkan file.');
			return res.buffer;
		} catch (e) {
			if (attempt >= tries || tooBig(e)) throw e;
			await sleep(RETRY_MS);
		}
	}
}

const captionOf = (info, f) =>
	stack(
		panel(
			'📥',
			'AIO DOWNLOADER',
			[
				['Platform', esc(info.platform || '-')],
				['Judul', esc(truncate(info.title || '-', 80))],
				info.author && ['Author', esc(truncate(info.author, 40))],
				info.duration && ['Durasi', esc(info.duration)],
				f?.quality && ['Kualitas', esc(truncate(String(f.quality), 20))],
			],
			{ sub: 'Omnify' }
		)
	);

// Slide carousel: foto/video bernomor, satu per slide, urut sesuai slide.
function slidesOf(formats) {
	const seen = new Set();
	return formats
		.filter((f) => f.slideIndex != null && f.type !== 'audio')
		.sort((a, b) => a.slideIndex - b.slideIndex)
		.filter((f) => !seen.has(f.slideIndex) && seen.add(f.slideIndex))
		.slice(0, MAX_SLIDES);
}

export default {
	command: ['omnify', 'aio'],
	description: 'Download media dari berbagai platform (TikTok, Instagram, YouTube, dll). Contoh: /aio https://vt.tiktok.com/xxxx/',
	usage: '<url>',
	category: 'downloader',
	cooldown: 8,

	async run(ctx) {
		const replied = ctx.message?.reply_to_message;
		const source = (ctx.text || '').trim() || replied?.text || replied?.caption || '';

		if (!source) {
			return ctx.reply(
				usage(ctx, {
					title: 'AIO DOWNLOADER',
					cmd: 'aio',
					args: '<url>',
					desc: 'Download media dari berbagai platform dalam satu perintah',
					examples: ['aio https://vt.tiktok.com/xxxx/'],
					notes: ['Bisa juga balas pesan yang berisi link.', `Alias: <code>${esc(ctx.p)}omnify</code>`, 'Platform yang didukung mengikuti layanan omdown.site.'],
				}),
				TXT
			);
		}

		const url = source.match(/https?:\/\/[^\s]+/i)?.[0];
		if (!url) {
			return ctx.reply(notice('warn', 'LINK TIDAK VALID', 'Kirim link lengkap yang diawali <code>http://</code> atau <code>https://</code>.'), TXT);
		}

		const wait = await ctx.reply(notice('wait', 'MEMPROSES', 'Mengambil data media dari link…'), TXT);
		const edit = (text, extra = {}) =>
			ctx.telegram.editMessageText(ctx.chat.id, wait.message_id, undefined, text, { ...TXT, ...extra }).catch(() => {});
		const quote = ctx.message ? { reply_parameters: { message_id: ctx.message.message_id, allow_sending_without_reply: true } } : {};

		try {
			const info = await resolveMedia(url);
			const media = info.formats;
			if (!media.length) throw new Error('Tidak ada media yang bisa diunduh dari link ini.');

			await edit(notice('wait', 'MENGUNDUH', `${esc(info.platform || 'Media')} · ${esc(truncate(info.title || '-', 60))}`));

			const slides = slidesOf(media);

			if (slides.length > 1) {
				// ── Album (carousel / slideshow): kirim per 10 item ──
				for (let i = 0; i < slides.length; i += 10) {
					const group = slides.slice(i, i + 10);
					const buffers = await Promise.all(group.map(fetchFile));
					const items = group.map((f, k) => ({
						type: f.type === 'video' ? 'video' : 'photo',
						media: { source: buffers[k], filename: f.filename },
						...(i === 0 && k === 0 && { caption: captionOf(info), parse_mode: 'HTML' }),
					}));
					if (items.length > 1) await ctx.replyWithMediaGroup(items, quote);
					else if (items[0].type === 'video') await ctx.replyWithVideo(items[0].media, { caption: items[0].caption, parse_mode: 'HTML', ...quote });
					else await ctx.replyWithPhoto(items[0].media, { caption: items[0].caption, parse_mode: 'HTML', ...quote });
				}
			} else {
				// ── Satu file: video diutamakan, lalu foto, lalu audio ──
				const pick = media.find((f) => f.type === 'video') || media.find((f) => f.type === 'image') || media.find((f) => f.type === 'audio') || media[0];

				let buffer;
				try {
					buffer = await fetchFile(pick);
				} catch (e) {
					if (!tooBig(e)) throw e;
					// terlalu besar buat dikirim bot → kasih info + tombol link unduhan
					return edit(
						stack(
							captionOf(info, pick),
							notice('warn', 'FILE TERLALU BESAR', `Bot hanya bisa mengirim file sampai <b>${esc(fmtSize(SEND_LIMIT))}</b>. Unduh lewat tombol di bawah.`)
						),
						{ reply_markup: keyboard([[btn.url('🔗 Link Download', pick.downloadUrl || pick.url, 'success')]]) }
					);
				}

				const file = { source: buffer, filename: pick.filename };
				const extra = { caption: captionOf(info, pick), parse_mode: 'HTML', ...quote };
				if (pick.type === 'image') await ctx.replyWithPhoto(file, extra);
				else if (pick.type === 'audio') await ctx.replyWithAudio(file, { ...extra, title: truncate(info.title || 'Audio', 60) });
				else {
					// sebagian video tidak diterima sebagai "video" (codec / ukuran) → kirim sebagai dokumen
					await ctx.replyWithVideo(file, { ...extra, supports_streaming: true }).catch(() => ctx.replyWithDocument(file, extra));
				}
			}

			await ctx.telegram.deleteMessage(ctx.chat.id, wait.message_id).catch(() => {});
		} catch (e) {
			console.error('[aio]', e);
			await edit(notice('err', 'GAGAL MENGAMBIL MEDIA', esc(httpError(e))));
		}
	},
};

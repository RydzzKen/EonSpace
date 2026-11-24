import axios from 'axios';
import { uploadNekohime } from '../../../lib/scraper/uploadnekohime.js';
import { TXT, notice, usage, btn, keyboard, esc } from '../../../lib/tele/ui.js';
import { fmtSize } from '../../../lib/format.js';

const MAX_BYTES = 20 * 1024 * 1024; // batas download file bot Telegram

// cari media di pesan itu sendiri (caption perintah) atau pesan yang dibalas
function pickMedia(m) {
	if (!m) return null;
	if (m.photo?.length) {
		const p = m.photo[m.photo.length - 1];
		return { file: p, name: `foto_${Date.now()}.jpg`, kind: 'Foto' };
	}
	for (const [key, kind, ext] of [
		['document', 'Dokumen', 'bin'],
		['video', 'Video', 'mp4'],
		['animation', 'GIF', 'mp4'],
		['audio', 'Audio', 'mp3'],
		['voice', 'Voice', 'ogg'],
		['video_note', 'Video Note', 'mp4'],
		['sticker', 'Stiker', m.sticker?.is_animated ? 'tgs' : m.sticker?.is_video ? 'webm' : 'webp'],
	]) {
		if (m[key]) {
			const mimeExt = m[key].mime_type?.split('/')[1]?.split(';')[0];
			return { file: m[key], name: m[key].file_name || `${key}_${Date.now()}.${mimeExt || ext}`, kind };
		}
	}
	return null;
}

export default {
	command: ['tourl', 'upload', 'tolink'],
	description: 'Upload media/dokumen ke CDN Nekohime',
	usage: '(balas media) atau kirim media dengan caption perintah',
	category: 'tools',
	cooldown: 8,

	async run(ctx) {
		const media = pickMedia(ctx.message) || pickMedia(ctx.message.reply_to_message);
		if (!media) {
			return ctx.reply(
				usage(ctx, {
					title: 'UPLOAD KE CDN',
					cmd: 'tourl',
					desc: 'Ubah media atau dokumen jadi link',
					notes: ['Balas foto / video / dokumen / audio / stiker lalu ketik perintahnya.', `Atau kirim media dengan caption <code>${esc(ctx.p)}tourl</code>.`, 'Ukuran maksimal 20 MB.'],
				}),
				TXT
			);
		}
		if (media.file.file_size > MAX_BYTES) {
			return ctx.reply(notice('warn', 'FILE TERLALU BESAR', `Maksimal 20 MB, file ini ${fmtSize(media.file.file_size)}.`), TXT);
		}

		const status = await ctx.reply(notice('wait', 'MENGUNGGAH', `${media.kind}: mengunduh dari Telegram lalu mengunggah ke CDN…`), TXT);
		const edit = (text, extra = {}) => ctx.telegram.editMessageText(ctx.chat.id, status.message_id, undefined, text, { ...TXT, ...extra });

		try {
			const link = await ctx.telegram.getFileLink(media.file.file_id);
			const { data } = await axios.get(link.href, { responseType: 'arraybuffer', timeout: 60_000, maxContentLength: MAX_BYTES });
			const buffer = Buffer.from(data);
			const { url } = await uploadNekohime(buffer, media.name);

			await edit(
				notice('ok', 'UPLOAD BERHASIL', `<b>${media.kind}</b> · ${fmtSize(buffer.length)}\n\n<b>URL:</b>\n<code>${esc(url)}</code>`),
				{ reply_markup: keyboard([[btn.url('🔗 Buka URL', url, 'primary')]]) }
			);
		} catch (e) {
			console.error('[tourl]', e.message);
			await edit(notice('err', 'GAGAL UPLOAD', esc(e.message || String(e)))).catch(() => {});
		}
	},
};

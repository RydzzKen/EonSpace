import snapDouyin from '../../../lib/scraper/snapdouyin.js';
import { bq, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['douyin', 'dy', 'snapdouyin'],
	description: 'Download video & audio Douyin tanpa watermark. Contoh: /douyin <url>',
	category: 'downloader',

	async run(ctx) {
		const text = ctx.text;

		if (!text) {
			return ctx.reply(
				bq(`<b>⚠️ FORMAT SALAH</b>\nMasukkan link Douyin setelah perintah.\n\nContoh:\n<code>${ctx.p}douyin https://v.douyin.com/xxxx/</code>`),
				{ parse_mode: 'HTML' }
			);
		}

		if (!/douyin\.com|iesdouyin\.com/i.test(text)) {
			return ctx.reply(
				bq(`<b>❌ LINK TIDAK VALID</b>\nPastikan tautan yang dimasukkan adalah link resmi Douyin.`),
				{ parse_mode: 'HTML' }
			);
		}

		const waitMsg = await ctx.reply(
			bq(`⏳ <b>Memproses & mendownload media Douyin…</b>`),
			{ parse_mode: 'HTML' }
		);

		try {
			// Mengambil data dari scraper snapdouyin.js
			const data = await snapDouyin(text);

			const caption = [
				'<b>🎬 DOUYIN DOWNLOADER</b>',
				'',
				`<b>📝 Judul:</b> ${esc(data.title)}`,
				data.duration ? `<b>⏱️ Durasi:</b> ${esc(data.duration)}` : '',
				`<b>⚙️ Source:</b> Douyin`
			].filter(Boolean).join('\n');

			// Hapus pesan "memproses..."
			await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});

			// 1. Kirim Video (Buffer)
			if (data.video && data.video.length > 0) {
				await ctx.replyWithVideo(
					{ source: data.video },
					{
						caption,
						parse_mode: 'HTML',
						supports_streaming: true
					}
				);
			} else {
				throw new Error('Gagal mendapatkan file video.');
			}

			// 2. Kirim Audio (Buffer) jika tersedia
			if (data.audio && data.audio.length > 0) {
				await ctx.replyWithAudio(
					{ source: data.audio },
					{
						title: data.title || 'Douyin Audio',
						performer: 'Douyin',
						caption: '🎶 <b>Audio Douyin MP3</b>',
						parse_mode: 'HTML'
					}
				).catch((err) => {
					console.warn('[douyin plugin audio reply fail]:', err.message);
				});
			}

		} catch (e) {
			console.error('[douyin plugin error]:', e);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				waitMsg.message_id,
				undefined,
				bq(`<b>❌ GAGAL MENGUNDUH</b>\n${esc(e.message || 'Terjadi kesalahan saat memproses media Douyin.')}`),
				{ parse_mode: 'HTML' }
			).catch(() => {
				ctx.reply(
					bq(`<b>❌ GAGAL MENGUNDUH:</b> ${esc(e.message)}`),
					{ parse_mode: 'HTML' }
				);
			});
		}
	}
};

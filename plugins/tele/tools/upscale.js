import { ImgUpscaler } from '../../../lib/scraper/imgupscaler.js';
import { bq, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['upscale', 'hd', 'hdr', 'enlarge'],
	description: 'Meningkatkan resolusi dan kualitas foto (AI Image Upscaler).',
	category: 'tools',

	async run(ctx) {
		const message = ctx.message;
		const replyMsg = message?.reply_to_message;

		// Ambil objek foto dari pesan langsung atau pesan yang di-reply
		const photoObj = message?.photo || replyMsg?.photo;

		if (!photoObj || !photoObj.length) {
			return ctx.reply(
				bq(
					`<b>🖼️ AI IMAGE UPSCALER</b>\n\n` +
					`Silakan kirim foto dengan caption <code>/hd</code> atau <b>reply foto</b> yang ingin ditingkatkan kualitasnya dengan perintah <code>/hd</code>!`
				),
				{ parse_mode: 'HTML' }
			);
		}

		// Ambil resolusi foto tertinggi (index terakhir dari array photo Telegram)
		const highestPhoto = photoObj[photoObj.length - 1];
		const statusMsg = await ctx.reply('⏳ <i>Sedang mengunduh dan memproses upscale foto... Proses ini memakan waktu beberapa detik.</i>', { parse_mode: 'HTML' });

		try {
			// Dapatkan link file dari Telegram server
			const fileLink = await ctx.telegram.getFileLink(highestPhoto.file_id);
			
			// Download buffer gambar
			const imageRes = await fetch(fileLink.href);
			if (!imageRes.ok) throw new Error('Gagal mengunduh gambar dari server Telegram.');
			const buffer = Buffer.from(await imageRes.arrayBuffer());

			// Jalankan proses upscale (default scale 2x)
			const upscaledUrl = await ImgUpscaler.process(buffer, 2);

			if (!upscaledUrl) {
				throw new Error('URL hasil upscale tidak ditemukan.');
			}

			// Hapus pesan status loading
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			// Kirim hasil foto HD
			await ctx.replyWithPhoto(
				{ url: upscaledUrl },
				{
					caption: bq(
						`✨ <b>AI UPSCALER SUCCESS</b>\n\n` +
						`◦ <b>Scale:</b> 2x HD\n` +
						`◦ <b>Status:</b> Berhasil ditingkatkan!`
					),
					parse_mode: 'HTML'
				}
			);

		} catch (e) {
			console.error('[Upscale Plugin Error]:', e);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Gagal Upscale Foto:</b>\n${esc(e.message || String(e))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};

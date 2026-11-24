import { bq, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['readqr', 'decodeqr'],
	description: 'Membaca atau decode QR code langsung dari gambar atau reply foto.',
	category: 'tools',

	async run(ctx) {
		const message = ctx.message;
		const replyMsg = message?.reply_to_message;

		// Ambil objek foto dari pesan langsung atau pesan yang di-reply
		const photoObj = message?.photo || replyMsg?.photo;

		if (!photoObj || !photoObj.length) {
			return ctx.reply(
				bq(
					`<b>📷 R E A D • Q R • C O D E</b>\n\n` +
					`Silakan kirim foto QR Code dengan caption <code>/readqr</code> atau <b>reply foto QR Code</b> lalu ketik <code>/readqr</code>!`
				),
				{ parse_mode: 'HTML' }
			);
		}

		// Ambil resolusi foto tertinggi (index terakhir dari array photo Telegram)
		const highestPhoto = photoObj[photoObj.length - 1];
		const statusMsg = await ctx.reply('⏳ <i>Sedang membaca QR Code...</i>', { parse_mode: 'HTML' });

		try {
			// Unduh file dari server Telegram
			const fileLink = await ctx.telegram.getFileLink(highestPhoto.file_id);
			const imageRes = await fetch(fileLink.href);
			if (!imageRes.ok) throw new Error('Gagal mengunduh gambar dari server Telegram.');
			const buffer = Buffer.from(await imageRes.arrayBuffer());

			// Kirim ke QR Server API dengan tambahan Header agar tidak diblokir (403)
			const form = new FormData();
			form.append('file', new Blob([buffer]), 'qrcode.png');

			const res = await fetch('https://api.qrserver.com/v1/read-qr-code/', {
				method: 'POST',
				headers: {
					'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
					'Referer': 'https://goqr.me/'
				},
				body: form
			});

			if (!res.ok) throw new Error(`HTTP Error: Status ${res.status}`);

			const json = await res.json();
			const result = json?.[0]?.symbol?.[0];

			// Hapus pesan status loading
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			if (!result || result.error || !result.data) {
				return ctx.reply(
					bq(`🍂 <b>Gagal membaca QR Code.</b>\nPastikan gambar jelas, tidak blur, dan posisinya pas.`),
					{ parse_mode: 'HTML' }
				);
			}

			// Kirim hasil pembacaan QR
			await ctx.reply(
				bq(
					`📷 <b>QR CODE BERHASIL DIBACA</b>\n\n` +
					`📄 <b>Isi QR:</b>\n<code>${esc(result.data)}</code>`
				),
				{ parse_mode: 'HTML', disable_web_page_preview: true }
			);

		} catch (e) {
			console.error('[ReadQR Plugin Error]:', e);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Terjadi kesalahan saat memproses QR Code:</b>\n${esc(e.message || String(e))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};

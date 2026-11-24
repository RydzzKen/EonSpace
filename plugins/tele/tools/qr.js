import { getBuffer, httpError } from '../../../lib/http.js';
import { TXT, notice, usage, esc, bq } from '../../../lib/tele/ui.js';

export default {
	command: ['qr', 'qrcode', 'toqr'],
	description: 'Buat QR code dari teks atau link. Contoh: /qr https://t.me/RennzSync',
	usage: '<teks atau link>',
	category: 'tools',
	cooldown: 5,

	async run(ctx) {
		const text = (ctx.text || ctx.message.reply_to_message?.text || ctx.message.reply_to_message?.caption || '').trim();
		if (!text) {
			return ctx.reply(usage(ctx, { title: 'QR CODE', cmd: 'qr', args: '<teks atau link>', desc: 'Ubah teks / link jadi gambar QR', examples: ['qr https://t.me/RennzSync'], notes: ['Atau balas sebuah pesan lalu ketik perintahnya.'] }), TXT);
		}
		if (text.length > 900) return ctx.reply(notice('warn', 'TERLALU PANJANG', 'Maksimal 900 karakter.'), TXT);

		try {
			const url = `https://api.qrserver.com/v1/create-qr-code/?size=700x700&margin=12&format=png&data=${encodeURIComponent(text)}`;
			const { buffer, type } = await getBuffer(url);
			if (!type.startsWith('image/')) throw new Error('Server QR tidak mengembalikan gambar.');
			await ctx.replyWithPhoto({ source: buffer }, { caption: bq(`<b>🔳 QR CODE</b>\n<code>${esc(text.length > 200 ? text.slice(0, 197) + '…' : text)}</code>`), parse_mode: 'HTML' });
		} catch (e) {
			await ctx.reply(notice('err', 'GAGAL MEMBUAT QR', esc(httpError(e))), TXT);
		}
	},
};

import axios from 'axios';
import config from '../../../config.js';
import { esc, bq, stack } from '../../../lib/tele/ui.js';
import { pixa } from '../../../lib/scraper/removebg.js';

const TXT = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
const CAP = { parse_mode: 'HTML' };
const MAX_BYTES = 10 * 1024 * 1024;

const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const sig = () => `<i>— ${esc(config.watermark || config.botName || 'Bot')}</i>`;

function pickImage(msg) {
	if (!msg) return null;
	if (msg.photo?.length) {
		const p = msg.photo[msg.photo.length - 1];
		return { id: p.file_id, size: p.file_size, mime: 'image/jpeg' };
	}
	const d = msg.document;
	if (d && /^image\/(png|jpe?g|webp)$/i.test(d.mime_type || '')) {
		return { id: d.file_id, size: d.file_size, mime: d.mime_type };
	}
	return null;
}

const usage = (p = '/') =>
	stack(
		bq(`<b>🪄 REMOVE BACKGROUND</b>\n<i>Hapus latar foto jadi transparan, otomatis pakai AI</i>`),
		bq(
			`📌 <b>Cara pakai</b>\n` +
				`1. Kirim foto dengan caption <code>${p}removebg</code>\n` +
				`2. Atau reply foto yang sudah ada dengan <code>${p}removebg</code>`
		),
		bq(`💡 Hasil dikirim sebagai <b>file PNG</b> supaya transparansinya tetap utuh.`, { expandable: true })
	);

export default {
	command: ['removebg', 'rbg', 'nobg'],
	description: 'Hapus background foto jadi transparan. Contoh: reply foto lalu ketik /removebg',
	category: 'tools',

	async run(ctx) {
		const m = ctx.message;
		const img = pickImage(m) || pickImage(m.reply_to_message);
		if (!img) return ctx.reply(usage(ctx.p), TXT);
		if (img.size && img.size > MAX_BYTES) {
			return ctx.reply(bq(`⚠️ <b>Gambar terlalu besar</b>\nMaksimal ${MAX_BYTES / 1024 / 1024} MB.`), TXT);
		}

		const wait = await ctx.reply(
			bq(`<b>🪄 REMOVE BACKGROUND</b>\n⏳ Lagi menghapus background, tunggu sebentar…`),
			TXT
		);
		const started = Date.now();

		try {
			const link = await ctx.telegram.getFileLink(img.id);
			const { data } = await axios.get(link.href, { responseType: 'arraybuffer', timeout: 30_000 });
			const input = Buffer.from(data);

			const output = await pixa(input, { mime: img.mime });
			const secs = ((Date.now() - started) / 1000).toFixed(1);

			const caption = stack(
				bq(`<b>✅ BACKGROUND TERHAPUS</b>`),
				bq(
					`📥 <b>Asli</b>: ${fmtSize(input.length)}\n` +
						`📤 <b>Hasil</b>: ${fmtSize(output.length)} (PNG transparan)\n` +
						`⏱️ <b>Waktu</b>: ${secs} detik`
				),
				sig()
			);

			await ctx.replyWithDocument({ source: output, filename: 'removebg.png' }, { caption, ...CAP });
			await ctx.telegram.deleteMessage(wait.chat.id, wait.message_id).catch(() => {});
		} catch (e) {
			console.error('[removebg]', e);
			await ctx.telegram
				.editMessageText(
					wait.chat.id,
					wait.message_id,
					undefined,
					stack(bq(`<b>❌ GAGAL</b>\n${esc(e.message)}`), bq(`Coba kirim ulang fotonya sebentar lagi.`)),
					TXT
				)
				.catch(() => ctx.reply(bq(`<b>❌ GAGAL</b>\n${esc(e.message)}`), TXT));
		}
	},
};

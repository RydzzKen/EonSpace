import JavaScriptObfuscator from 'javascript-obfuscator';
import { bq, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['encjs', 'obfuscatejs', 'enc'],
	description: 'Mengenkripsi / obfuscate kode JavaScript (Teks atau Reply File .js).',
	category: 'encrypt',

	async run(ctx) {
		const text = ctx.message?.text || '';
		const replyMsg = ctx.message?.reply_to_message;
		const args = text.split(/\s+/).slice(1).join(' ').trim();

		let input = args || replyMsg?.text || replyMsg?.caption || '';
		if (!input && replyMsg?.document) {
			const doc = replyMsg.document;
			if (doc.file_name && !doc.file_name.endsWith('.js') && !doc.file_name.endsWith('.txt')) {
				return ctx.reply(bq('❌ File yang di-reply harus berformat <code>.js</code> atau <code>.txt</code>'), { parse_mode: 'HTML' });
			}

			try {
				const fileLink = await ctx.telegram.getFileLink(doc.file_id);
				const res = await fetch(fileLink.href);
				input = await res.text();
			} catch (e) {
				return ctx.reply(bq(`❌ Gagal mengunduh file yang di-reply: ${esc(e.message)}`), { parse_mode: 'HTML' });
			}
		}

		if (!input || !input.trim()) {
			return ctx.reply(
				bq(
					`乂  <b>J S • E N C O D E R</b>\n\n` +
					`✦ <b>Format:</b>\n<code>/encjs code</code>\n\n` +
					`✦ <b>Contoh:</b>\n<code>/encjs console.log("RennZSync")</code>\n\n` +
					`<i>Bisa reply pesan teks/file .js lalu ketik:</i>\n<code>/encjs</code>`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const statusMsg = await ctx.reply('⏳ <i>Sedang mengenkripsi kode JavaScript...</i>', { parse_mode: 'HTML' });

		try {
			const result = JavaScriptObfuscator.obfuscate(input, {
				compact: true,
				controlFlowFlattening: true,
				controlFlowFlatteningThreshold: 0.75,
				deadCodeInjection: true,
				deadCodeInjectionThreshold: 0.4,
				stringArray: true,
				stringArrayEncoding: ['base64'],
				stringArrayThreshold: 0.75,
				rotateStringArray: true,
				selfDefending: false,
				disableConsoleOutput: false
			});

			const output = result.getObfuscatedCode();
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			await ctx.replyWithDocument(
				{
					source: Buffer.from(output),
					filename: replyMsg?.document?.file_name || 'renzenc.js'
				},
				{
					caption: bq(
						`乂  <b>J S • E N C O D E R</b>\n\n` +
						`◦ <b>Type:</b> JavaScript Obfuscator\n` +
						`◦ <b>Mode:</b> Normal\n` +
						`◦ <b>Status:</b> Success\n\n` +
						`✦ <i>File hasil enc sudah dikirim.</i>`
					),
					parse_mode: 'HTML'
				}
			);

		} catch (e) {
			console.error('[Enc Plugin Error]:', e);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Gagal enc code:</b>\n${esc(e.message || String(e))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};

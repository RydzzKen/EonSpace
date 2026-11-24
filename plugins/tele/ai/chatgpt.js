import { chatgpt, getSession } from '../../../lib/scraper/chatgpt.js';
import { bq, esc } from '../../../lib/tele/ui.js';

const userSessions = {};

export default {
	command: ['ai', 'gpt', 'chatgpt'],
	description: 'Bertanya dengan ChatGPT secara langsung.',
	category: 'ai',

	async run(ctx) {
		const text = ctx.message?.text || '';
		const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
		const args = text.split(/\s+/).slice(1);
		const prompt = (args.join(' ') || quotedText || '').trim();

		if (!prompt) {
			return ctx.reply(
				bq(
					`<b>🤖 CHATGPT ASSISTANT</b>\n\n` +
					`Silakan masukkan pertanyaan atau perintah untuk AI!\n\n` +
					`<b>Contoh:</b>\n<code>/ai Halo, jelaskan tentang Node.js</code>`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const userId = ctx.from.id;
		const statusMsg = await ctx.reply('🤖 <i>ChatGPT sedang mengetik...</i>', { parse_mode: 'HTML' });

		try {
			if (!userSessions[userId]) {
				userSessions[userId] = { auth: await getSession(), chatId: null };
			}

			let session = userSessions[userId];
			const res = await chatgpt(prompt, session.auth, session.chatId);
			userSessions[userId] = { auth: res.auth, chatId: res.chatId };
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			await ctx.reply(bq(res.response || 'Tidak ada respons.'), { parse_mode: 'HTML' });

		} catch (err) {
			console.error('[ChatGPT Plugin Error]:', err);
			delete userSessions[userId];

			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Terjadi Kesalahan:</b>\n${esc(err.message || String(err))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};

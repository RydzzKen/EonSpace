import { ClaudeHaiku } from '../../../lib/scraper/claude.js';
import { TXT, bq, notice, usage, esc } from '../../../lib/tele/ui.js';
import { mdToHtml, splitText } from '../../../lib/format.js';

const isParseError = (e) => /can't parse entities|can't find end|unsupported start tag|entity/i.test(e?.description || e?.message || '');

export default {
	command: ['claude', 'ask'],
	description: 'Tanya AI (Claude). Contoh: /claude apa itu API?',
	usage: '<pertanyaan>',
	category: 'ai',
	cooldown: 8,

	async run(ctx) {
		const replied = ctx.message.reply_to_message;
		const quoted = (replied?.text || replied?.caption || '').trim();
		const question = ctx.text || quoted;

		if (!question) {
			return ctx.reply(
				usage(ctx, {
					title: 'TANYA AI',
					cmd: 'claude',
					args: '<pertanyaan>',
					desc: 'Ngobrol dan tanya apa saja ke Claude',
					examples: ['claude jelaskan perbedaan let dan const', 'claude (balas sebuah pesan) ringkas ini'],
					notes: ['Balas sebuah pesan lalu ketik pertanyaan, pesan itu dipakai sebagai konteks.'],
				}),
				TXT
			);
		}
		const prompt = ctx.text && quoted ? `Konteks (pesan yang dibalas):\n"""\n${quoted.slice(0, 3000)}\n"""\n\nPertanyaan: ${ctx.text}` : question;

		const loading = await ctx.reply(notice('wait', 'SEDANG BERPIKIR', 'Tunggu sebentar ya…'), TXT);
		const edit = (text, extra = {}) => ctx.telegram.editMessageText(ctx.chat.id, loading.message_id, undefined, text, extra);

		try {
			const response = await ClaudeHaiku(prompt);
			if (!response.status) throw new Error(response.error || 'Claude gagal merespons');
			const answer = String(response.answer || '').trim() || 'Tidak ada jawaban.';

			const parts = splitText(answer, 3000);
			for (let i = 0; i < parts.length; i++) {
				const html = bq(mdToHtml(parts[i]), { expandable: parts[i].length > 1200 });
				const send = async (opt) => {
					if (i === 0) return edit(opt.html, opt.extra);
					return ctx.reply(opt.html, opt.extra);
				};
				try {
					await send({ html, extra: TXT });
				} catch (e) {
					if (!isParseError(e)) throw e;
					await send({ html: bq(esc(parts[i])), extra: TXT });
				}
			}
		} catch (err) {
			console.error('[claude]', err.message);
			await edit(notice('err', 'GAGAL', esc(err.message)), TXT).catch(() => ctx.reply(notice('err', 'GAGAL', esc(err.message)), TXT));
		}
	},
};

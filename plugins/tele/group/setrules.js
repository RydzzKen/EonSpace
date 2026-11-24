import { group, save } from '../../../lib/tele/db.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['setrules', 'setaturan'],
	description: 'Tulis aturan grup (ketik "reset" untuk menghapus)',
	usage: '<aturan> | reset',
	category: 'group',
	admin: true,

	async run(ctx) {
		const text = (ctx.text || ctx.message.reply_to_message?.text || '').trim();
		if (!text) return ctx.reply(notice('warn', 'ATURAN KOSONG', `Tulis aturannya setelah perintah, atau balas pesan berisi aturan.\nContoh: <code>${esc(ctx.p)}setrules 1. Sopan 2. Dilarang spam</code>`), TXT);

		const g = group(ctx.chat.id);
		if (/^reset$/i.test(text)) g.rules = '';
		else g.rules = text.slice(0, 3000);
		save();
		await ctx.reply(notice('ok', g.rules ? 'ATURAN DISIMPAN' : 'ATURAN DIHAPUS', g.rules ? `Lihat dengan <code>${esc(ctx.p)}rules</code>.` : ''), TXT);
	},
};

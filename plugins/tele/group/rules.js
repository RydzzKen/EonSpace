import { group } from '../../../lib/tele/db.js';
import { TXT, bq, notice, esc, stack } from '../../../lib/tele/ui.js';

export default {
	command: ['rules', 'aturan'],
	description: 'Lihat aturan grup',
	category: 'group',
	group: true,
	noPrefix: false,

	async run(ctx) {
		const rules = group(ctx.chat.id).rules;
		if (!rules) return ctx.reply(notice('info', 'BELUM ADA ATURAN', `Admin bisa menulisnya dengan <code>${esc(ctx.p)}setrules &lt;aturan&gt;</code>.`), TXT);
		await ctx.reply(stack(bq(`<b>📜 ATURAN GRUP</b>\n<i>${esc(ctx.chat.title || '')}</i>`), bq(esc(rules))), TXT);
	},
};

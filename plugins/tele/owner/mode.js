import { getMode, setMode } from '../../../core/tele/guards.js';
import { save } from '../../../lib/tele/db.js';
import { TXT, bq, stack, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['mode', 'botmode'],
	description: 'Ganti mode bot: public (semua) atau self (owner saja)',
	usage: 'public | self',
	category: 'owner',
	owner: true,

	async run(ctx) {
		const input = (ctx.args[0] || '').toLowerCase();
		if (input === 'public' || input === 'self') {
			setMode(input);
			save();
			return ctx.reply(
				notice('ok', `MODE ${input.toUpperCase()}`, input === 'self' ? 'Sekarang hanya <b>owner</b> yang dilayani. Yang lain diabaikan tanpa balasan.' : 'Sekarang semua orang boleh memakai bot.'),
				TXT
			);
		}
		await ctx.reply(
			stack(
				bq(`<b>🔐 MODE BOT</b>\nSaat ini: <b>${getMode()}</b>`),
				bq(`<code>${esc(ctx.p)}mode public</code> — semua orang boleh pakai\n<code>${esc(ctx.p)}mode self</code> — hanya owner`)
			),
			TXT
		);
	},
};

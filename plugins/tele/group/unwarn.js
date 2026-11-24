import { resolveTarget, targetHelp, nameOf } from '../../../lib/tele/group.js';
import { getWarns, setWarns, warnLimit } from '../../../lib/tele/warn.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

export default {
	command: ['unwarn', 'resetwarn'],
	description: 'Kurangi atau hapus peringatan member',
	usage: '[balas pesan | ID] [all]',
	category: 'group',
	admin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'unwarn'), TXT);

		const now = getWarns(ctx.chat.id, target.id);
		if (!now) return ctx.reply(notice('info', 'BERSIH', `${nameOf(target)} tidak punya peringatan.`), TXT);

		const reset = ctx.command === 'resetwarn' || /^all$/i.test(target.rest);
		const next = reset ? 0 : now - 1;
		setWarns(ctx.chat.id, target.id, next);
		await ctx.reply(notice('ok', 'PERINGATAN DIKURANGI', `${nameOf(target)} sekarang <b>${next}/${warnLimit()}</b> peringatan.`), TXT);
	},
};

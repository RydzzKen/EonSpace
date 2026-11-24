import { resolveTarget, targetHelp, nameOf, failCard, liftRestrictions } from '../../../lib/tele/group.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

export default {
	command: ['unmute', 'bukabisu'],
	description: 'Buka bisu member',
	usage: '[balas pesan | ID]',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'unmute'), TXT);
		try {
			await liftRestrictions(ctx, target.id);
		} catch (e) {
			return ctx.reply(failCard('GAGAL MEMBUKA BISU', e), TXT);
		}
		await ctx.reply(notice('ok', 'BISU DIBUKA', `${nameOf(target)} bisa mengirim pesan lagi.`), TXT);
	},
};

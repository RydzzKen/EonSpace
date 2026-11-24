import { resolveTarget, targetHelp, nameOf, failCard } from '../../../lib/tele/group.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

export default {
	command: ['unban', 'unblock'],
	description: 'Buka blokir member di grup',
	usage: '[balas pesan | ID]',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'unban'), TXT);
		try {
			await ctx.telegram.unbanChatMember(ctx.chat.id, target.id, { only_if_banned: true });
		} catch (e) {
			return ctx.reply(failCard('GAGAL MEMBUKA BLOKIR', e), TXT);
		}
		await ctx.reply(notice('ok', 'BLOKIR DIBUKA', `${nameOf(target)} boleh bergabung lagi ke grup.`), TXT);
	},
};

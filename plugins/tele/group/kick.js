import { resolveTarget, targetHelp, nameOf, failCard, memberOf } from '../../../lib/tele/group.js';
import { kickMember } from '../../../lib/tele/warn.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['kick', 'tendang'],
	description: 'Keluarkan member dari grup (masih bisa gabung lagi)',
	usage: '[balas pesan | ID] [alasan]',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'kick'), TXT);
		if (target.id === ctx.botInfo.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Bot tidak bisa mengeluarkan dirinya sendiri.'), TXT);
		if (target.id === ctx.from.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Kamu tidak bisa menendang dirimu sendiri.'), TXT);

		const member = await memberOf(ctx, target.id);
		if (member?.status === 'creator' || member?.status === 'administrator') {
			return ctx.reply(notice('warn', 'DIA ADMIN', 'Turunkan dulu jabatannya dengan <code>' + esc(ctx.p) + 'demote</code>.'), TXT);
		}
		try {
			await kickMember(ctx, target.id);
		} catch (e) {
			return ctx.reply(failCard('GAGAL MENGELUARKAN', e), TXT);
		}
		await ctx.reply(notice('ok', 'DIKELUARKAN', `${nameOf(target)} dikeluarkan dari grup.${target.rest ? `\n<b>Alasan:</b> ${esc(target.rest)}` : ''}`), TXT);
	},
};

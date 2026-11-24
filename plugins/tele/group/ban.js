import { resolveTarget, targetHelp, nameOf, failCard, memberOf, parseDuration, fmtDuration } from '../../../lib/tele/group.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['ban', 'banned'],
	description: 'Blokir member dari grup (permanen atau sementara)',
	usage: '[balas pesan | ID] [durasi: 1h/1d] [alasan]',
	example: '/ban (balas pesan) 7d spam',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'ban'), TXT);
		if (target.id === ctx.botInfo.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Bot tidak bisa memblokir dirinya sendiri.'), TXT);
		if (target.id === ctx.from.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Kamu tidak bisa memblokir dirimu sendiri.'), TXT);

		const member = await memberOf(ctx, target.id);
		if (member?.status === 'creator' || member?.status === 'administrator') {
			return ctx.reply(notice('warn', 'DIA ADMIN', 'Turunkan dulu jabatannya dengan <code>' + esc(ctx.p) + 'demote</code>.'), TXT);
		}

		const [first = '', ...more] = target.rest.split(/\s+/);
		const seconds = parseDuration(first);
		const reason = (seconds ? more.join(' ') : target.rest).trim();

		try {
			await ctx.telegram.banChatMember(ctx.chat.id, target.id, seconds ? Math.floor(Date.now() / 1000) + seconds : undefined);
		} catch (e) {
			return ctx.reply(failCard('GAGAL MEMBLOKIR', e), TXT);
		}
		await ctx.reply(
			notice(
				'ok',
				'DIBLOKIR',
				`${nameOf(target)} diblokir ${seconds ? `selama <b>${fmtDuration(seconds)}</b>` : '<b>permanen</b>'}.${reason ? `\n<b>Alasan:</b> ${esc(reason)}` : ''}`
			),
			TXT
		);
	},
};

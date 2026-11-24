import { resolveTarget, targetHelp, nameOf, failCard, memberOf, parseDuration, fmtDuration, NO_PERMISSIONS } from '../../../lib/tele/group.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['mute', 'bisukan'],
	description: 'Bisukan member (tidak bisa kirim pesan)',
	usage: '[balas pesan | ID] [durasi: 10m/2h/1d] [alasan]',
	example: '/mute (balas pesan) 30m',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'mute'), TXT);
		if (target.id === ctx.botInfo.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Bot tidak bisa membisukan dirinya sendiri.'), TXT);

		const member = await memberOf(ctx, target.id);
		if (member?.status === 'creator' || member?.status === 'administrator') {
			return ctx.reply(notice('warn', 'DIA ADMIN', 'Admin tidak bisa dibisukan.'), TXT);
		}

		const [first = '', ...more] = target.rest.split(/\s+/);
		const seconds = parseDuration(first);
		const reason = (seconds ? more.join(' ') : target.rest).trim();

		try {
			await ctx.telegram.restrictChatMember(ctx.chat.id, target.id, {
				permissions: NO_PERMISSIONS,
				until_date: seconds ? Math.floor(Date.now() / 1000) + seconds : 0,
				use_independent_chat_permissions: true,
			});
		} catch (e) {
			return ctx.reply(failCard('GAGAL MEMBISUKAN', e), TXT);
		}
		await ctx.reply(
			notice('ok', 'DIBISUKAN', `${nameOf(target)} dibisukan ${seconds ? `selama <b>${fmtDuration(seconds)}</b>` : '<b>tanpa batas waktu</b>'}.${reason ? `\n<b>Alasan:</b> ${esc(reason)}` : ''}`),
			TXT
		);
	},
};

import config from '../../../config.js';
import { resolveTarget, targetHelp, nameOf, failCard, memberOf, forgetMember } from '../../../lib/tele/group.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['promote', 'jadiadmin'],
	description: 'Jadikan member grup sebagai admin',
	usage: '[balas pesan | ID] [gelar admin]',
	example: '/promote (balas pesan) Moderator',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'promote'), TXT);
		if (target.id === ctx.botInfo.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Bot tidak bisa mempromosikan dirinya sendiri.'), TXT);

		forgetMember(ctx.chat.id, target.id);
		const member = await memberOf(ctx, target.id);
		if (!member || member.status === 'left' || member.status === 'kicked') {
			return ctx.reply(notice('warn', 'BUKAN ANGGOTA', 'Orang ini belum / tidak lagi ada di grup.'), TXT);
		}
		if (member.status === 'creator') return ctx.reply(notice('info', 'PEMILIK GRUP', 'Pemilik grup sudah punya semua hak.'), TXT);
		if (member.status === 'administrator') return ctx.reply(notice('info', 'SUDAH ADMIN', `${nameOf(target)} sudah menjadi admin.`), TXT);

		try {
			await ctx.telegram.promoteChatMember(ctx.chat.id, target.id, { ...config.group?.promoteRights });
		} catch (e) {
			return ctx.reply(failCard('GAGAL MENJADIKAN ADMIN', e), TXT);
		}
		forgetMember(ctx.chat.id, target.id);

		const title = target.rest.replace(/\s+/g, ' ').trim().slice(0, 16);
		let titled = false;
		if (title) titled = await ctx.telegram.setChatAdministratorCustomTitle(ctx.chat.id, target.id, title).then(() => true, () => false);

		await ctx.reply(
			notice('ok', 'ADMIN BARU', `${nameOf(target)} sekarang menjadi <b>admin</b>${titled ? ` dengan gelar <b>${esc(title)}</b>` : ''}.`),
			TXT
		);
	},
};

import { resolveTarget, targetHelp, nameOf, failCard, memberOf, forgetMember } from '../../../lib/tele/group.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

const NO_RIGHTS = {
	is_anonymous: false,
	can_manage_chat: false,
	can_delete_messages: false,
	can_manage_video_chats: false,
	can_restrict_members: false,
	can_promote_members: false,
	can_change_info: false,
	can_invite_users: false,
	can_pin_messages: false,
};

export default {
	command: ['demote', 'turunadmin'],
	description: 'Turunkan jabatan admin jadi member',
	usage: '[balas pesan | ID]',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'demote'), TXT);
		if (target.id === ctx.botInfo.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Bot tidak menurunkan dirinya sendiri.'), TXT);

		forgetMember(ctx.chat.id, target.id);
		const member = await memberOf(ctx, target.id);
		if (member?.status === 'creator') return ctx.reply(notice('warn', 'PEMILIK GRUP', 'Pemilik grup tidak bisa diturunkan.'), TXT);
		if (member?.status !== 'administrator') return ctx.reply(notice('info', 'BUKAN ADMIN', `${nameOf(target)} bukan admin.`), TXT);

		try {
			await ctx.telegram.promoteChatMember(ctx.chat.id, target.id, NO_RIGHTS);
		} catch (e) {
			return ctx.reply(failCard('GAGAL MENURUNKAN ADMIN', e), TXT);
		}
		forgetMember(ctx.chat.id, target.id);
		await ctx.reply(notice('ok', 'ADMIN DITURUNKAN', `${nameOf(target)} sekarang kembali menjadi <b>member biasa</b>.`), TXT);
	},
};

import { failCard } from '../../../lib/tele/group.js';
import { TXT, btn, keyboard, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['link', 'linkgrup', 'grouplink'],
	description: 'Ambil link undangan grup',
	category: 'group',
	admin: true,
	botAdmin: true,
	noPrefix: false,
	cooldown: 10,

	async run(ctx) {
		try {
			const chat = await ctx.telegram.getChat(ctx.chat.id);
			const link = chat.username ? `https://t.me/${chat.username}` : chat.invite_link || (await ctx.telegram.exportChatInviteLink(ctx.chat.id));
			await ctx.reply(notice('ok', 'LINK GRUP', `<code>${esc(link)}</code>`), {
				...TXT,
				reply_markup: keyboard([[btn.url('🔗 Buka Link', link, 'primary')]]),
			});
		} catch (e) {
			await ctx.reply(failCard('GAGAL MENGAMBIL LINK', e), TXT);
		}
	},
};

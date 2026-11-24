import { TXT, bq, stack, esc, mention } from '../../../lib/tele/ui.js';

export default {
	command: ['admins', 'adminlist', 'listadmin'],
	description: 'Daftar admin grup',
	category: 'group',
	group: true,
	cooldown: 10,

	async run(ctx) {
		const list = await ctx.telegram.getChatAdministrators(ctx.chat.id);
		const humans = list.filter((a) => !a.user.is_bot).sort((a, b) => (a.status === 'creator' ? -1 : b.status === 'creator' ? 1 : 0));
		const bots = list.filter((a) => a.user.is_bot);

		const line = (a) => `${a.status === 'creator' ? '👑' : '🛡️'} ${mention(a.user)}${a.custom_title ? ` — <i>${esc(a.custom_title)}</i>` : ''}`;
		await ctx.reply(
			stack(
				bq(`<b>👮 ADMIN GRUP</b>\n<i>${esc(ctx.chat.title || '')}</i>`),
				bq(humans.map(line).join('\n') || 'Tidak ada admin manusia.'),
				bots.length && bq(`<b>🤖 Bot</b>\n${bots.map((a) => `• ${mention(a.user)}`).join('\n')}`, { expandable: true })
			),
			TXT
		);
	},
};

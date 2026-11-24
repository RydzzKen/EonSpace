import { callApi } from '../../../lib/tele/botapi.js';
import { TXT, panel, esc, bq, stack } from '../../../lib/tele/ui.js';
import { fmtNumber } from '../../../lib/format.js';
import { group } from '../../../lib/tele/db.js';

export default {
	command: ['groupinfo', 'infogrup', 'gcinfo'],
	description: 'Info lengkap grup ini',
	category: 'group',
	group: true,
	cooldown: 10,

	async run(ctx) {
		const [chat, count, admins] = await Promise.all([
			ctx.telegram.getChat(ctx.chat.id),
			callApi(ctx, 'getChatMemberCount', { chat_id: ctx.chat.id }).catch(() => null),
			ctx.telegram.getChatAdministrators(ctx.chat.id).catch(() => []),
		]);
		const g = group(ctx.chat.id);

		await ctx.reply(
			stack(
				panel('👥', chat.title || 'GRUP', [
					['ID', `<code>${esc(chat.id)}</code>`],
					['Tipe', esc(chat.type)],
					chat.username && ['Username', '@' + esc(chat.username)],
					count != null && ['Member', fmtNumber(count)],
					['Admin', fmtNumber(admins.filter((a) => !a.user.is_bot).length)],
					chat.is_forum && ['Forum', 'Ya (mode topik)'],
					chat.slow_mode_delay && ['Slow mode', `${chat.slow_mode_delay} detik`],
					['Welcome', g.welcome.on ? '✅ Aktif' : '❌ Mati'],
					['Anti-link', g.antilink.on ? `✅ Aktif (${esc(g.antilink.action)})` : '❌ Mati'],
				]),
				chat.description && bq(`<b>📝 Deskripsi</b>\n${esc(chat.description)}`, { expandable: true })
			),
			TXT
		);
	},
};

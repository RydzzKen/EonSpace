import { syncCommandMenu, buildLists } from '../../../core/tele/commandMenu.js';
import { TXT, bq, stack, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['setcmd', 'refreshmenu'],
	description: 'Perbarui daftar command Telegram (yang muncul saat ketik "/") dan lihat isinya',
	category: 'owner',
	owner: true,
	cooldown: 10,

	async run(ctx, { bot }) {
		const lists = buildLists(bot.context.plugins);
		const res = await syncCommandMenu(bot, { force: true });
		const row = (title, list) => `<b>${title}</b>\n${list.map((c) => `/${esc(c.command)} — ${esc(c.description)}`).join('\n') || '-'}`;

		await ctx.reply(
			stack(
				notice(res.failed?.some((k) => !k.startsWith('owner:')) ? 'warn' : 'ok', 'DAFTAR COMMAND DIPERBARUI', `Terpasang: ${esc((res.applied || []).join(', ') || '-')}${res.failed?.length ? `\nGagal: ${esc(res.failed.join(', '))} <i>(PM owner butuh /start ke bot dulu)</i>` : ''}`),
				bq(row('💬 Chat pribadi', lists.private), { expandable: true }),
				bq(row('👥 Member grup', lists.group), { expandable: true }),
				bq(row('🛡️ Admin grup', lists.admin), { expandable: true }),
				bq(row('👑 PM owner', lists.owner), { expandable: true })
			),
			TXT
		);
	},
};

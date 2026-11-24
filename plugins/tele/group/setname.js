import { failCard } from '../../../lib/tele/group.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['setname', 'setgrouptitle', 'gantinama'],
	description: 'Ganti nama grup',
	usage: '<nama baru>',
	example: '/setname Komunitas Coding',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const name = (ctx.text || ctx.message.reply_to_message?.text || '').trim();
		if (!name) return ctx.reply(notice('warn', 'NAMA KOSONG', `Contoh: <code>${esc(ctx.p)}setname Komunitas Coding</code>`), TXT);
		try {
			await ctx.telegram.setChatTitle(ctx.chat.id, name.slice(0, 128));
		} catch (e) {
			return ctx.reply(failCard('GAGAL MENGGANTI NAMA', e), TXT);
		}
		await ctx.reply(notice('ok', 'NAMA GRUP DIGANTI', `<b>${esc(name.slice(0, 128))}</b>`), TXT);
	},
};

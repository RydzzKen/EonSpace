import { failCard } from '../../../lib/tele/group.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['setdesc', 'setdeskripsi'],
	description: 'Ganti deskripsi grup (kosongkan untuk menghapus)',
	usage: '<deskripsi>',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const text = (ctx.text || ctx.message.reply_to_message?.text || '').trim();
		try {
			await ctx.telegram.setChatDescription(ctx.chat.id, text.slice(0, 255));
		} catch (e) {
			return ctx.reply(failCard('GAGAL MENGGANTI DESKRIPSI', e), TXT);
		}
		await ctx.reply(notice('ok', text ? 'DESKRIPSI DIGANTI' : 'DESKRIPSI DIHAPUS', esc(text.slice(0, 255))), TXT);
	},
};

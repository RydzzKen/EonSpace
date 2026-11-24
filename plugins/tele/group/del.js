import { TXT, notice } from '../../../lib/tele/ui.js';

export default {
	command: ['del', 'delete', 'hapus'],
	description: 'Hapus pesan yang dibalas',
	usage: '(balas pesan)',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = ctx.message.reply_to_message;
		if (!target) return ctx.reply(notice('warn', 'BALAS PESAN', `Balas pesan yang mau dihapus lalu ketik <code>${ctx.p}del</code>.`), TXT);
		const ok = await ctx.telegram.deleteMessage(ctx.chat.id, target.message_id).then(() => true, () => false);
		await ctx.deleteMessage().catch(() => {}); // pesan perintahnya ikut dihapus
		if (!ok) await ctx.reply(notice('err', 'GAGAL MENGHAPUS', 'Pesan terlalu lama atau bot tidak punya hak menghapus.'), TXT);
	},
};

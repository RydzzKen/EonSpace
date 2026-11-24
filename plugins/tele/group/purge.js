import { deleteMany } from '../../../lib/tele/group.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

const MAX = 200;

export default {
	command: ['purge', 'bersihkan'],
	description: 'Hapus banyak pesan sekaligus, dari pesan yang dibalas sampai pesan terbaru',
	usage: '(balas pesan paling atas yang mau dihapus)',
	category: 'group',
	admin: true,
	botAdmin: true,
	cooldown: 10,

	async run(ctx) {
		const from = ctx.message.reply_to_message?.message_id;
		if (!from) return ctx.reply(notice('warn', 'BALAS PESAN', `Balas pesan <b>paling atas</b> yang mau dihapus lalu ketik <code>${ctx.p}purge</code>. Semua pesan dari situ sampai sekarang ikut terhapus (maks. ${MAX}).`), TXT);

		const to = ctx.message.message_id;
		const ids = [];
		for (let id = Math.max(from, to - MAX + 1); id <= to; id++) ids.push(id);
		const deleted = await deleteMany(ctx, ids);

		const done = await ctx.reply(notice('ok', 'PESAN DIBERSIHKAN', `Sekitar <b>${deleted}</b> pesan terhapus.`), TXT).catch(() => null);
		if (done) setTimeout(() => ctx.telegram.deleteMessage(ctx.chat.id, done.message_id).catch(() => {}), 5000).unref?.();
	},
};

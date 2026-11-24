import { failCard } from '../../../lib/tele/group.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

export default {
	command: ['pinmsg', 'sematkan'],
	description: 'Sematkan pesan yang dibalas',
	usage: '(balas pesan) [silent]',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = ctx.message.reply_to_message;
		if (!target) return ctx.reply(notice('warn', 'BALAS PESAN', `Balas pesan yang mau disematkan lalu ketik <code>${ctx.p}pinmsg</code>.`), TXT);
		try {
			await ctx.telegram.pinChatMessage(ctx.chat.id, target.message_id, { disable_notification: /silent|senyap/i.test(ctx.text) });
		} catch (e) {
			return ctx.reply(failCard('GAGAL MENYEMATKAN', e), TXT);
		}
		await ctx.reply(notice('ok', 'PESAN DISEMATKAN'), TXT);
	},
};

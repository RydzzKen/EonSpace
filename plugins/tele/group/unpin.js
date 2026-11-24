import { failCard } from '../../../lib/tele/group.js';
import { TXT, notice } from '../../../lib/tele/ui.js';

export default {
	command: ['unpin', 'lepassemat'],
	description: 'Lepas sematan pesan (balas pesan, atau "all" untuk semua)',
	usage: '[balas pesan | all]',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const target = ctx.message.reply_to_message;
		try {
			if (/^all$/i.test(ctx.text)) await ctx.telegram.unpinAllChatMessages(ctx.chat.id);
			else await ctx.telegram.unpinChatMessage(ctx.chat.id, target?.message_id);
		} catch (e) {
			return ctx.reply(failCard('GAGAL MELEPAS SEMATAN', e), TXT);
		}
		await ctx.reply(notice('ok', /^all$/i.test(ctx.text) ? 'SEMUA SEMATAN DILEPAS' : 'SEMATAN DILEPAS'), TXT);
	},
};

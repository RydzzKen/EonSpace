import { resolveTarget, nameOf } from '../../../lib/tele/group.js';
import { getWarns, warnLimit } from '../../../lib/tele/warn.js';
import { TXT, notice, mention } from '../../../lib/tele/ui.js';

export default {
	command: ['warns', 'cekwarn'],
	description: 'Cek jumlah peringatan member',
	usage: '[balas pesan | ID]',
	category: 'group',
	group: true,

	async run(ctx) {
		const target = (await resolveTarget(ctx)) || { id: ctx.from.id, user: ctx.from };
		const n = getWarns(ctx.chat.id, target.id);
		await ctx.reply(notice('info', 'PERINGATAN', `${target.user ? mention(target.user) : nameOf(target)}: <b>${n}/${warnLimit()}</b>`), TXT);
	},
};

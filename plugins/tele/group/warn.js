import config from '../../../config.js';
import { resolveTarget, targetHelp, nameOf, memberOf } from '../../../lib/tele/group.js';
import { addWarn, ACTION_LABEL } from '../../../lib/tele/warn.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['warn', 'peringatan'],
	description: 'Beri peringatan ke member (batas tercapai = dikenai tindakan)',
	usage: '[balas pesan | ID] [alasan]',
	category: 'group',
	admin: true,

	async run(ctx) {
		const target = await resolveTarget(ctx);
		if (!target) return ctx.reply(targetHelp(ctx, 'warn'), TXT);
		if (target.id === ctx.botInfo.id) return ctx.reply(notice('warn', 'TIDAK BISA', 'Bot tidak bisa diperingatkan.'), TXT);

		const member = await memberOf(ctx, target.id);
		if (member?.status === 'creator' || member?.status === 'administrator') {
			return ctx.reply(notice('warn', 'DIA ADMIN', 'Admin tidak bisa diberi peringatan.'), TXT);
		}

		const res = await addWarn(ctx, target.id);
		const reason = target.rest ? `\n<b>Alasan:</b> ${esc(target.rest)}` : '';

		if (res.punished) {
			const done = res.error
				? `Batas peringatan tercapai tetapi tindakan gagal: ${esc(res.error.description || res.error.message)}`
				: `Batas peringatan tercapai, ${nameOf(target)} <b>${ACTION_LABEL[res.punished]}</b>.`;
			return ctx.reply(notice(res.error ? 'warn' : 'ok', 'BATAS PERINGATAN', done + reason), TXT);
		}
		await ctx.reply(
			notice('warn', 'PERINGATAN', `${nameOf(target)} mendapat peringatan <b>${res.count}/${res.limit}</b>.${reason}\n<i>Di ${res.limit}/${res.limit} akan ${config.group?.warnAction === 'ban' ? 'diblokir' : config.group?.warnAction === 'mute' ? 'dibisukan' : 'dikeluarkan'}.</i>`),
			TXT
		);
	},
};

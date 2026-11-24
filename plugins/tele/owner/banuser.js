import { db, save } from '../../../lib/tele/db.js';
import { resolveFromText } from '../../../lib/tele/targetUser.js';
import { TXT, notice, esc } from '../../../lib/tele/ui.js';
import { isOwnerId } from '../../../core/tele/guards.js';

export default {
	command: ['banuser', 'blokirbot'],
	description: 'Blokir pengguna dari memakai bot',
	usage: '[balas pesan | ID] [alasan]',
	category: 'owner',
	owner: true,

	async run(ctx) {
		const t = resolveFromText(ctx);
		if (!t) return ctx.reply(notice('warn', 'TARGET BELUM JELAS', `Balas pesan orangnya, atau tulis ID: <code>${esc(ctx.p)}banuser 123456789 spam</code>`), TXT);
		if (isOwnerId(t.id)) return ctx.reply(notice('warn', 'TIDAK BISA', 'Owner tidak bisa diblokir.'), TXT);

		db.banned[String(t.id)] = { reason: t.rest || '', at: Date.now() };
		save();
		await ctx.reply(notice('ok', 'PENGGUNA DIBLOKIR', `<code>${esc(t.id)}</code> tidak akan dilayani bot lagi.${t.rest ? `\n<b>Alasan:</b> ${esc(t.rest)}` : ''}`), TXT);
	},
};

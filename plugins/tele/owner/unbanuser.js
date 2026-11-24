import { db, save } from '../../../lib/tele/db.js';
import { resolveFromText } from '../../../lib/tele/targetUser.js';
import { TXT, bq, stack, notice, esc } from '../../../lib/tele/ui.js';
import { fmtShort } from '../../../lib/format.js';

export default {
	command: ['unbanuser', 'bukablokir', 'banlist'],
	description: 'Buka blokir pengguna bot / lihat daftar yang diblokir',
	usage: '[balas pesan | ID]',
	category: 'owner',
	owner: true,

	async run(ctx) {
		const t = ctx.command === 'banlist' ? null : resolveFromText(ctx);
		if (t) {
			if (!db.banned[String(t.id)]) return ctx.reply(notice('info', 'TIDAK DIBLOKIR', `<code>${esc(t.id)}</code> tidak ada di daftar blokir.`), TXT);
			delete db.banned[String(t.id)];
			save();
			return ctx.reply(notice('ok', 'BLOKIR DIBUKA', `<code>${esc(t.id)}</code> boleh memakai bot lagi.`), TXT);
		}

		const entries = Object.entries(db.banned);
		await ctx.reply(
			stack(
				bq(`<b>🚫 DAFTAR BLOKIR BOT</b>\n<i>${entries.length} pengguna</i>`),
				bq(entries.length ? entries.map(([id, v]) => `• <code>${esc(id)}</code> · ${esc(fmtShort(v.at))}${v.reason ? ` — ${esc(v.reason)}` : ''}`).join('\n') : 'Belum ada.', { expandable: entries.length > 8 }),
				bq(`Buka blokir: <code>${esc(ctx.p)}unbanuser &lt;ID&gt;</code>`, { expandable: true })
			),
			TXT
		);
	},
};

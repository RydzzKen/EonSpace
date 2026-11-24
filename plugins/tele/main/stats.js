import os from 'os';
import { TXT, panel, stack, bq, esc } from '../../../lib/tele/ui.js';
import { db, topCommands } from '../../../lib/tele/db.js';
import { counts } from '../../../lib/tele/users.js';
import { fmtUptime, fmtNumber, fmtShort, mb } from '../../../lib/format.js';

export default {
	command: ['stats', 'statistik', 'botstat'],
	description: 'Statistik pemakaian bot',
	category: 'utama',
	cooldown: 5,

	async run(ctx, { plugins }) {
		const c = counts();
		const top = topCommands(5);
		const total = db.stats.total || 0;
		const days = Math.max(1, (Date.now() - (db.stats.since || Date.now())) / 86400e3);

		await ctx.reply(
			stack(
				panel('📊', 'STATISTIK BOT', [
					['Pengguna', fmtNumber(c.users)],
					['Grup', fmtNumber(c.groups)],
					['Aktif 24 jam', fmtNumber(c.active24h)],
					['Command dijalankan', `${fmtNumber(total)} <i>(±${fmtNumber(Math.round(total / days))}/hari)</i>`],
					['Plugin', `${plugins.size} file`],
					['Dihitung sejak', esc(fmtShort(db.stats.since || Date.now()))],
				]),
				top.length &&
					bq(`<b>🔥 Paling sering dipakai</b>\n${top.map(([name, n], i) => `${i + 1}. <code>${esc(ctx.p + name)}</code> — ${fmtNumber(n)}×`).join('\n')}`),
				bq(`⏱️ Uptime ${fmtUptime(process.uptime())} · 💾 RAM ${mb(process.memoryUsage().rss)} MB · 🖥️ ${os.cpus().length} core`, { expandable: true })
			),
			TXT
		);
	},
};

import { commandsOf, describe, isGroupOnly } from '../../../core/tele/plugins.js';
import { TXT, esc, notice, panel, stack, bq, withPrefix } from '../../../lib/tele/ui.js';
import { db } from '../../../lib/tele/db.js';

const similar = (registry, word) =>
	[...registry.keys()].filter((c) => c.includes(word) || word.includes(c) || c.startsWith(word.slice(0, 3))).slice(0, 5);

function who(plugin) {
	const parts = [];
	if (plugin.owner) parts.push('👑 Owner bot');
	if (plugin.admin) parts.push('🛡️ Admin grup');
	else if (plugin.group) parts.push('👥 Hanya di grup');
	if (plugin.botAdmin) parts.push('🤖 Bot harus admin');
	if (plugin.private) parts.push('👤 Hanya chat pribadi');
	return parts.length ? parts.join(' · ') : '🌐 Semua orang';
}

export default {
	command: ['help', 'bantuan', 'cmd'],
	description: 'Lihat cara pakai sebuah command. Contoh: /help play',
	category: 'utama',

	async run(ctx, { bot, plugins }) {
		const word = (ctx.args[0] || '').replace(/^[^\w]+/, '').toLowerCase();
		if (!word) return plugins.get('main/menu.js').run(ctx, { bot, plugins });

		const entry = bot.context.registry.get(word);
		if (!entry) {
			const near = similar(bot.context.registry, word);
			return ctx.reply(
				stack(
					notice('warn', 'COMMAND TIDAK DITEMUKAN', `Tidak ada command <code>${esc(word)}</code>.`),
					near.length && bq(`Maksud kamu?\n${near.map((c) => `• <code>${esc(ctx.p + c)}</code>`).join('\n')}`)
				),
				TXT
			);
		}

		const { plugin, primary } = entry;
		const cmds = commandsOf(plugin);
		const { text, example } = describe(plugin);
		const aliases = cmds.filter((c) => c !== primary);
		const used = cmds.reduce((n, c) => n + (db.stats.commands[c] || 0), 0);

		const usageLine = plugin.usage ? `<code>${esc(ctx.p + primary)} ${esc(plugin.usage)}</code>` : `<code>${esc(ctx.p + primary)}</code>`;
		await ctx.reply(
			panel(
				'📖',
				`${ctx.p}${primary}`.toUpperCase(),
				[
					['Fungsi', esc(text)],
					['Cara pakai', usageLine],
					example && ['Contoh', `<code>${esc(withPrefix(example, ctx.p))}</code>`],
					aliases.length && ['Alias', aliases.map((a) => `<code>${esc(ctx.p + a)}</code>`).join(' ')],
					['Kategori', esc(plugin.category || 'lainnya')],
					['Bisa dipakai', who(plugin)],
					isGroupOnly(plugin) && ['Catatan', 'Jalankan di dalam grup'],
					['Dipakai', `${used}×`],
				],
				{ sub: 'Detail command' }
			),
			TXT
		);
	},
};

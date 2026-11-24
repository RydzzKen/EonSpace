// /users — statistik pengguna bot + export daftar (JSON).

import config from '../../../config.js';
import { btn, keyboard, esc, bq, stack, truncate } from '../../../lib/tele/ui.js';
import { counts, all, storagePath } from '../../../lib/tele/users.js';

const TXT = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };

const tz = () => config.timezone || 'Asia/Jakarta';
const fmtWhen = (ms) =>
	new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz() }).format(new Date(ms));

function card() {
	const c = counts();
	const newest = all()
		.filter((r) => r.type === 'private')
		.sort((a, b) => b.first - a.first)
		.slice(0, 5);

	return stack(
		bq(`<b>📊 STATISTIK PENGGUNA</b>\n<i>Dihitung dari yang pernah memakai bot</i>`),
		bq(
			`👤 <b>Pengguna aktif</b>: ${c.users}\n` +
				`👥 <b>Grup aktif</b>: ${c.groups}\n` +
				`🚫 <b>Nonaktif</b>: ${c.blocked}\n` +
				`🔥 <b>Aktif 24 jam</b>: ${c.active24h}\n` +
				`📅 <b>Aktif 7 hari</b>: ${c.active7d}\n` +
				`🕒 <b>Terakhir tercatat</b>: ${c.lastSeen ? esc(fmtWhen(c.lastSeen)) : '-'}`
		),
		newest.length > 0 &&
			bq(
				`🆕 <b>Pengguna terbaru</b>\n` +
					newest.map((r) => `• ${esc(truncate(r.name || 'Tanpa nama', 28))}${r.username ? ` (@${esc(r.username)})` : ''}`).join('\n'),
				{ expandable: true }
			),
		c.total === 0 &&
			bq(`ℹ️ Belum ada data. Pengguna tercatat otomatis saat mereka mengirim pesan atau menekan tombol di bot.`)
	);
}

const keys = () =>
	keyboard([
		[btn.primary('🔄 Refresh', 'users:stats'), btn.success('📤 Export JSON', 'users:export')],
		[btn.primary('📢 Broadcast', 'bc:new')],
	]);

export default {
	command: ['users', 'pengguna'],
	description: 'Statistik pengguna bot dan export daftar pengguna',
	category: 'owner',
	owner: true,

	async run(ctx) {
		await ctx.reply(card(), { ...TXT, reply_markup: keys() });
	},

	action: /^users:/,
	async onAction(ctx) {
		const act = ctx.callbackQuery.data.split(':')[1];

		// dari kartu lain (mis. laporan broadcast): kirim kartu statistik BARU, jangan menimpa pesan itu
		if (act === 'show') {
			await ctx.answerCbQuery();
			return ctx.reply(card(), { ...TXT, reply_markup: keys() });
		}

		if (act === 'export') {
			const data = all();
			if (!data.length) return ctx.answerCbQuery('Belum ada data untuk diexport.', { show_alert: true });
			await ctx.answerCbQuery('📤 Menyiapkan file…');
			const payload = Buffer.from(JSON.stringify({ exportedAt: new Date().toISOString(), chats: data }, null, 2));
			return ctx.replyWithDocument(
				{ source: payload, filename: 'users.json' },
				{ caption: bq(`<b>📤 EXPORT PENGGUNA</b>\n${data.length} chat · lokasi file asli: <code>${esc(storagePath())}</code>`), parse_mode: 'HTML' }
			);
		}

		// refresh / statistik (juga dipanggil dari kartu hasil broadcast)
		await ctx.answerCbQuery('🔄 Diperbarui');
		const text = card();
		try {
			await ctx.telegram.editMessageText(ctx.callbackQuery.message.chat.id, ctx.callbackQuery.message.message_id, undefined, text, { ...TXT, reply_markup: keys() });
		} catch (e) {
			if (!/not modified/i.test(e.message || '')) await ctx.reply(text, { ...TXT, reply_markup: keys() });
		}
	},
};

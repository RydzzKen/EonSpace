import { TXT, usage, notice, panel, bq, esc, truncate } from '../../../lib/tele/ui.js';
import { parseSpan } from '../../../lib/utils.js';
import { fmtDuration, fmtShort, zoneName, timeAgo, fullName } from '../../../lib/format.js';
import { repliedMessage } from '../../../lib/tele/telegram.js';
import { addReminder, listReminders, removeReminder } from '../../../lib/tele/reminders.js';

const LIST = ['list', 'daftar', 'ls'];
const DEL = ['del', 'hapus', 'rm', 'batal'];

const help = (ctx) =>
	usage(ctx, {
		title: 'PENGINGAT',
		cmd: 'remind',
		args: '<waktu> <pesan>',
		desc: 'Bot mengirim pesan itu lagi setelah waktunya tiba',
		examples: ['remind 30m minum obat', 'remind 1h30m rapat dimulai', 'remind 2 jam jemput adik'],
		notes: [
			'Satuan: <code>s</code> detik, <code>m</code> menit, <code>h</code> jam, <code>d</code> hari, <code>w</code> minggu (boleh ditulis lengkap: menit, jam, hari).',
			'Bisa juga membalas sebuah pesan lalu ketik <code>remind 1h</code>, pesan itu yang akan diingatkan.',
			`Lihat daftar: <code>${ctx.p}remind list</code> • Batalkan: <code>${ctx.p}remind del 1</code>`,
		],
	});

export default {
	command: ['remind', 'ingatkan', 'reminder'],
	description: 'Pengingat: bot membalas setelah waktu yang kamu tentukan. Contoh: /remind 30m minum obat',
	usage: '<waktu> <pesan> | list | del <nomor>',
	category: 'tools',
	cooldown: 3,

	async run(ctx) {
		const sub = (ctx.args[0] || '').toLowerCase();
		const userId = ctx.from.id;

		if (LIST.includes(sub)) {
			const mine = listReminders(userId);
			if (!mine.length) return ctx.reply(notice('info', 'BELUM ADA PENGINGAT', `Buat dengan <code>${esc(ctx.p)}remind 30m minum obat</code>`), TXT);
			const lines = mine.map((r, i) => `${i + 1}. ${esc(truncate(r.text, 50))} — <i>${esc(timeAgo(r.at))}</i>`);
			return ctx.reply(bq(`<b>⏰ PENGINGAT AKTIF</b> (${mine.length})\n${lines.join('\n')}`) + '\n' + bq(`Batalkan: <code>${esc(ctx.p)}remind del &lt;nomor&gt;</code>`, { expandable: true }), TXT);
		}

		if (DEL.includes(sub)) {
			const n = Number(ctx.args[1]);
			if (!Number.isInteger(n) || n < 1) return ctx.reply(notice('warn', 'NOMOR TIDAK VALID', `Contoh: <code>${esc(ctx.p)}remind del 1</code> (lihat nomor di <code>${esc(ctx.p)}remind list</code>)`), TXT);
			const removed = removeReminder(userId, n);
			if (!removed) return ctx.reply(notice('err', 'TIDAK DITEMUKAN', `Kamu tidak punya pengingat nomor ${n}.`), TXT);
			return ctx.reply(notice('ok', 'PENGINGAT DIBATALKAN', esc(truncate(removed.text, 80))), TXT);
		}

		const parsed = parseSpan(ctx.text);
		if (!parsed) return ctx.reply(help(ctx), TXT);

		const replied = repliedMessage(ctx);
		const text = parsed.rest || replied?.text || replied?.caption || '';
		if (!text) return ctx.reply(notice('warn', 'ISI PENGINGAT KOSONG', `Tulis pesannya setelah waktu, contoh: <code>${esc(ctx.p)}remind ${esc(ctx.args[0])} minum obat</code>`), TXT);

		try {
			const reminder = addReminder({
				chatId: ctx.chat.id,
				userId,
				name: fullName(ctx.from),
				text,
				seconds: parsed.seconds,
				replyToId: replied?.message_id || ctx.message.message_id,
				thread: ctx.message.is_topic_message ? ctx.message.message_thread_id : null,
			});
			await ctx.reply(
				panel('⏰', 'PENGINGAT DISIMPAN', [
					['Pesan', esc(truncate(reminder.text, 100))],
					['Berbunyi', `${esc(fmtShort(reminder.at))} ${zoneName()}`],
					['Dalam', esc(fmtDuration(parsed.seconds))],
				], { note: `Lihat: <code>${esc(ctx.p)}remind list</code> • Batalkan: <code>${esc(ctx.p)}remind del 1</code>` }),
				TXT
			);
		} catch (e) {
			await ctx.reply(notice('err', 'GAGAL MEMBUAT PENGINGAT', esc(e.message)), TXT);
		}
	},
};

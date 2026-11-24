import { TXT, usage, notice, bq, esc } from '../../../lib/tele/ui.js';
import { db, save } from '../../../lib/tele/db.js';
import { slugify } from '../../../lib/utils.js';
import { splitFirst } from '../../../lib/args.js';
import { senderIsAdmin } from '../../../lib/tele/group.js';
import { repliedMessage } from '../../../lib/tele/telegram.js';
import { fullName, timeAgo } from '../../../lib/format.js';

const MAX_NOTES = 50;
const MAX_TEXT = 3000;
const LIST = ['list', 'daftar', 'ls'];
const DEL = ['del', 'hapus', 'rm'];

const notesOf = (ctx) => (db.notes[String(ctx.chat.id)] ||= {});

// Di grup, hanya admin (atau owner) yang boleh menyimpan / menghapus. Membaca boleh semua orang.
const canWrite = async (ctx) => ctx.chat.type === 'private' || ctx.isOwner || (await senderIsAdmin(ctx));

const help = (ctx) =>
	usage(ctx, {
		title: 'CATATAN',
		cmd: 'note',
		args: '<nama> [isi]',
		desc: 'Simpan teks pendek di chat ini lalu buka lagi kapan saja',
		examples: ['note wifi password123', 'note wifi', 'note list', 'note del wifi'],
		notes: ['Balas sebuah pesan lalu ketik <code>note nama</code> untuk menyimpan isi pesan itu.', 'Di grup, hanya admin yang bisa menyimpan dan menghapus. Semua orang bisa membuka.'],
	});

export default {
	command: ['note', 'notes', 'catatan'],
	description: 'Simpan dan buka catatan per chat. Contoh: /note wifi password123',
	usage: '<nama> [isi] | list | del <nama>',
	category: 'tools',
	cooldown: 2,

	async run(ctx) {
		const notes = notesOf(ctx);
		const [first, rest] = splitFirst(ctx.text);
		const sub = first.toLowerCase();

		if (!first || LIST.includes(sub)) {
			const names = Object.keys(notes).sort();
			if (!names.length) return ctx.reply(notice('info', 'BELUM ADA CATATAN', `Simpan dengan <code>${esc(ctx.p)}note wifi password123</code>`), TXT);
			return ctx.reply(bq(`<b>📝 CATATAN</b> (${names.length})\n${names.map((n) => `• <code>${esc(n)}</code>`).join('\n')}`) + '\n' + bq(`Buka: <code>${esc(ctx.p)}note &lt;nama&gt;</code>`, { expandable: true }), TXT);
		}

		if (DEL.includes(sub)) {
			if (!(await canWrite(ctx))) return ctx.reply(notice('err', 'KHUSUS ADMIN', 'Hanya admin grup yang boleh menghapus catatan.'), TXT);
			const key = slugify(rest);
			if (!key) return ctx.reply(help(ctx), TXT);
			if (!notes[key]) return ctx.reply(notice('err', 'TIDAK DITEMUKAN', `Tidak ada catatan <code>${esc(key)}</code>.`), TXT);
			delete notes[key];
			save();
			return ctx.reply(notice('ok', 'CATATAN DIHAPUS', `<code>${esc(key)}</code>`), TXT);
		}

		const key = slugify(first);
		if (!key) return ctx.reply(notice('warn', 'NAMA TIDAK VALID', 'Pakai huruf, angka, atau tanda hubung. Contoh: <code>wifi-rumah</code>'), TXT);

		// simpan: ada isi di perintah, atau membalas pesan
		const replied = repliedMessage(ctx);
		const text = (rest || replied?.text || replied?.caption || '').trim();
		if (text) {
			if (!(await canWrite(ctx))) return ctx.reply(notice('err', 'KHUSUS ADMIN', 'Hanya admin grup yang boleh menyimpan catatan.'), TXT);
			if (text.length > MAX_TEXT) return ctx.reply(notice('err', 'TERLALU PANJANG', `Isi catatan maksimal ${MAX_TEXT} karakter.`), TXT);
			if (!notes[key] && Object.keys(notes).length >= MAX_NOTES) return ctx.reply(notice('err', 'CATATAN PENUH', `Satu chat maksimal ${MAX_NOTES} catatan. Hapus yang tidak dipakai.`), TXT);
			const updated = Boolean(notes[key]);
			notes[key] = { text, by: fullName(ctx.from), at: Date.now() };
			save();
			return ctx.reply(notice('ok', updated ? 'CATATAN DIPERBARUI' : 'CATATAN DISIMPAN', `<code>${esc(key)}</code> • buka dengan <code>${esc(ctx.p)}note ${esc(key)}</code>`), TXT);
		}

		// buka
		const note = notes[key];
		if (!note) return ctx.reply(notice('err', 'TIDAK DITEMUKAN', `Tidak ada catatan <code>${esc(key)}</code>. Lihat daftar: <code>${esc(ctx.p)}note list</code>`), TXT);
		await ctx.reply(bq(`<b>📝 ${esc(key)}</b>\n${esc(note.text)}`) + '\n' + bq(`<i>Disimpan ${esc(note.by)} • ${esc(timeAgo(note.at))}</i>`, { expandable: true }), TXT);
	},
};

import config from '../../../config.js';
import { getPrefixes, setPrefixes, resetPrefixes, normalizePrefixes, getNoPrefixMode } from '../../../core/tele/prefix.js';
import { TXT, bq, stack, notice, esc } from '../../../lib/tele/ui.js';
import { db } from '../../../lib/tele/db.js';

const show = (list) => list.map((p) => `<code>${esc(p)}</code>`).join('  ');

export default {
	command: ['prefix', 'setprefix'],
	description: 'Lihat / ubah prefix bot',
	usage: 'set <daftar> | add <x> | del <x> | reset',
	example: '/prefix set . , ! #',
	category: 'owner',
	owner: true,
	noPrefix: false,

	async run(ctx) {
		const [sub = '', ...rest] = ctx.args;
		const current = getPrefixes();

		if (sub === 'set') {
			if (!rest.length) return ctx.reply(notice('warn', 'DAFTAR KOSONG', `Contoh: <code>${esc(ctx.p)}prefix set . ! #</code>`), TXT);
			const list = setPrefixes(rest);
			return ctx.reply(notice('ok', 'PREFIX DIUBAH', `Prefix aktif: ${show(list)}\n<i>Prefix utama (tampil di menu): <code>${esc(list[0])}</code></i>`), TXT);
		}
		if (sub === 'add') {
			if (!rest.length) return ctx.reply(notice('warn', 'PREFIX KOSONG', `Contoh: <code>${esc(ctx.p)}prefix add #</code>`), TXT);
			const list = setPrefixes([...current, ...rest]);
			return ctx.reply(notice('ok', 'PREFIX DITAMBAH', `Prefix aktif: ${show(list)}`), TXT);
		}
		if (sub === 'del' || sub === 'remove') {
			const drop = new Set(rest.map((x) => x.toLowerCase()));
			if (drop.has('/')) return ctx.reply(notice('warn', 'TIDAK BISA', 'Prefix <code>/</code> selalu aktif karena daftar command dan tombol Telegram memakainya.'), TXT);
			const list = setPrefixes(current.filter((p) => !drop.has(p.toLowerCase())));
			return ctx.reply(notice('ok', 'PREFIX DIHAPUS', `Prefix aktif: ${show(list)}`), TXT);
		}
		if (sub === 'reset') {
			return ctx.reply(notice('ok', 'PREFIX DIKEMBALIKAN', `Memakai pengaturan config.js: ${show(resetPrefixes())}`), TXT);
		}

		await ctx.reply(
			stack(
				bq(`<b>⌨️ PREFIX BOT</b>\nAktif: ${show(current)}\nUtama: <code>${esc(current[0])}</code>\nTanpa prefix: <b>${getNoPrefixMode()}</b>\nSumber: ${db.settings.prefix ? 'diubah lewat chat' : 'config.js'} <i>(${esc(normalizePrefixes(config.prefix).join(' '))})</i>`),
				bq(
					`<code>${esc(ctx.p)}prefix set . , ! #</code> — ganti semua\n<code>${esc(ctx.p)}prefix add x</code> — tambah\n<code>${esc(ctx.p)}prefix del x</code> — hapus\n<code>${esc(ctx.p)}prefix reset</code> — kembali ke config.js\n<code>${esc(ctx.p)}noprefix off|private|all</code> — mode tanpa prefix\n\n<i>Maks. 3 karakter per prefix. Prefix pertama = prefix utama. "/" selalu aktif.</i>`,
					{ expandable: true }
				)
			),
			TXT
		);
	},
};

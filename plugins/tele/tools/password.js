import crypto from 'crypto';
import { TXT, bq, esc } from '../../../lib/tele/ui.js';

const SETS = {
	lower: 'abcdefghijkmnopqrstuvwxyz',
	upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
	digit: '23456789',
	symbol: '!@#$%^&*-_=+?',
};

export function generate(length) {
	const all = Object.values(SETS).join('');
	// minimal satu karakter dari tiap jenis, sisanya acak, lalu diacak ulang
	const chars = Object.values(SETS).map((set) => set[crypto.randomInt(set.length)]);
	while (chars.length < length) chars.push(all[crypto.randomInt(all.length)]);
	for (let i = chars.length - 1; i > 0; i--) {
		const j = crypto.randomInt(i + 1);
		[chars[i], chars[j]] = [chars[j], chars[i]];
	}
	return chars.join('');
}

export default {
	command: ['password', 'genpass', 'pass'],
	description: 'Buat password acak yang kuat. Contoh: /password 20',
	usage: '[panjang 8-64]',
	category: 'tools',

	async run(ctx) {
		const length = Math.min(64, Math.max(8, parseInt(ctx.args[0], 10) || 16));
		const list = Array.from({ length: 3 }, () => `<code>${esc(generate(length))}</code>`);
		await ctx.reply(
			bq(`<b>🔑 PASSWORD ACAK</b> <i>(${length} karakter)</i>\n${list.join('\n')}`) +
				'\n' +
				bq(ctx.chat.type === 'private' ? 'Dibuat acak dengan generator kriptografi. Tidak disimpan bot.' : '⚠️ Kamu di grup, password bisa dilihat semua orang. Pakai di chat pribadi bot ya.', { expandable: true }),
			TXT
		);
	},
};

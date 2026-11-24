import crypto from 'crypto';
import { TXT, usage, bq, esc } from '../../../lib/tele/ui.js';

const ALGOS = ['md5', 'sha1', 'sha256', 'sha512'];

export default {
	command: ['hash', 'checksum'],
	description: 'Hitung hash teks (MD5, SHA-1, SHA-256, SHA-512). Contoh: /hash halo',
	usage: '[md5|sha1|sha256|sha512] <teks>',
	category: 'tools',

	async run(ctx) {
		let args = ctx.args;
		const algo = ALGOS.includes((args[0] || '').toLowerCase()) ? args.shift().toLowerCase() : null;
		const text = (args.join(' ') || ctx.message.reply_to_message?.text || '').trim();
		if (!text) {
			return ctx.reply(usage(ctx, { title: 'HASH', cmd: 'hash', args: '[algoritma] <teks>', desc: 'Hitung hash dari teks', examples: ['hash halo dunia', 'hash sha512 halo dunia'], notes: [`Algoritma: ${ALGOS.map((a) => `<code>${a}</code>`).join(' ')}. Tanpa algoritma, ditampilkan MD5, SHA-1 dan SHA-256.`] }), TXT);
		}
		const list = algo ? [algo] : ALGOS.slice(0, 3);
		const lines = list.map((a) => `<b>${a.toUpperCase()}</b>\n<code>${crypto.createHash(a).update(text).digest('hex')}</code>`);
		await ctx.reply(bq(`<b>#️⃣ HASH</b>\n${lines.join('\n')}`), TXT);
	},
};

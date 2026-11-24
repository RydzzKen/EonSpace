import { getNoPrefixMode, setNoPrefixMode } from '../../../core/tele/prefix.js';
import { TXT, bq, stack, notice, esc } from '../../../lib/tele/ui.js';

const LABEL = {
	off: 'Mati — selalu pakai prefix',
	private: 'Chat pribadi saja',
	all: 'Semua chat (grup juga)',
};
const ALIAS = { on: 'all', true: 'all', yes: 'all', no: 'off', false: 'off', pm: 'private', pribadi: 'private', grup: 'all' };

export default {
	command: ['noprefix', 'tanpaprefix'],
	description: 'Aktifkan / matikan mode tanpa prefix',
	usage: 'off | private | all',
	category: 'owner',
	owner: true,
	noPrefix: false,

	async run(ctx) {
		const input = (ctx.args[0] || '').toLowerCase();
		const mode = ALIAS[input] || input;

		if (!LABEL[mode]) {
			return ctx.reply(
				stack(
					bq(`<b>🔤 MODE TANPA PREFIX</b>\nSaat ini: <b>${esc(LABEL[getNoPrefixMode()])}</b>`),
					bq(
						`<code>${esc(ctx.p)}noprefix off</code> — ${LABEL.off}\n<code>${esc(ctx.p)}noprefix private</code> — ${LABEL.private}\n<code>${esc(ctx.p)}noprefix all</code> — ${LABEL.all}`
					),
					bq('Di grup, mode tanpa prefix butuh bot sebagai admin atau privacy mode dimatikan lewat @BotFather (/setprivacy → Disable) supaya bot bisa membaca semua pesan.', { expandable: true })
				),
				TXT
			);
		}

		setNoPrefixMode(mode);
		await ctx.reply(notice('ok', 'MODE TANPA PREFIX', `<b>${esc(LABEL[mode])}</b>${mode === 'off' ? '' : '\nCukup ketik <code>menu</code>, <code>ping</code>, dst tanpa tanda apa pun.'}`), TXT);
	},
};

import { group, save } from '../../../lib/tele/db.js';
import { isGroupChat, senderIsAdmin } from '../../../lib/tele/group.js';
import { addWarn, kickMember, ACTION_LABEL } from '../../../lib/tele/warn.js';
import { TXT, bq, stack, notice, mention, esc } from '../../../lib/tele/ui.js';

const ACTIONS = { delete: 'hapus pesan', warn: 'hapus + beri peringatan', kick: 'hapus + keluarkan' };
const LINK_TYPES = new Set(['url', 'text_link']);

const hasLink = (m) => (m.entities || m.caption_entities || []).some((e) => LINK_TYPES.has(e.type));
const autoDelete = (ctx, msg, ms = 6000) => msg && setTimeout(() => ctx.telegram.deleteMessage(ctx.chat.id, msg.message_id).catch(() => {}), ms).unref?.();

export default {
	command: ['antilink', 'nolink'],
	description: 'Hapus otomatis pesan berisi link dari member',
	usage: 'on [delete|warn|kick] | off',
	category: 'group',
	admin: true,
	botAdmin: true,

	async run(ctx) {
		const g = group(ctx.chat.id).antilink;
		const [a = '', b = ''] = ctx.args.map((x) => x.toLowerCase());

		if (a === 'off') {
			g.on = false;
			save();
			return ctx.reply(notice('ok', 'ANTI-LINK MATI'), TXT);
		}
		const action = [a, b].find((x) => ACTIONS[x]);
		if (a === 'on' || action) {
			g.on = true;
			if (action) g.action = action;
			save();
			return ctx.reply(notice('ok', 'ANTI-LINK AKTIF', `Tindakan: <b>${ACTIONS[g.action]}</b>.\n<i>Admin bebas kirim link. Di grup, bot harus admin dan privacy mode dimatikan lewat @BotFather agar bisa membaca semua pesan.</i>`), TXT);
		}

		await ctx.reply(
			stack(
				bq(`<b>🔗 ANTI-LINK</b> — ${g.on ? '✅ aktif' : '❌ mati'}\nTindakan: <b>${ACTIONS[g.action]}</b>`),
				bq(`<code>${esc(ctx.p)}antilink on</code> / <code>off</code>\n<code>${esc(ctx.p)}antilink on delete</code> — hapus saja\n<code>${esc(ctx.p)}antilink on warn</code> — hapus + peringatan\n<code>${esc(ctx.p)}antilink on kick</code> — hapus + keluarkan`, { expandable: true })
			),
			TXT
		);
	},

	async onMessage(ctx) {
		const m = ctx.message;
		if (!isGroupChat(ctx) || !m || !ctx.from) return false;
		const g = group(ctx.chat.id).antilink;
		if (!g.on || !hasLink(m)) return false;
		if (ctx.isOwner || (await senderIsAdmin(ctx))) return false;

		const deleted = await ctx.deleteMessage().then(() => true, () => false);
		if (!deleted) return false; // bot bukan admin / tidak punya hak hapus

		const who = mention(ctx.from);
		if (g.action === 'warn') {
			const res = await addWarn(ctx, ctx.from.id);
			const text = res.punished
				? `${who} ${res.error ? 'mencapai batas peringatan' : `<b>${ACTION_LABEL[res.punished]}</b>`} karena mengirim link.`
				: `${who} dilarang kirim link. Peringatan <b>${res.count}/${res.limit}</b>.`;
			autoDelete(ctx, await ctx.reply(notice('warn', 'ANTI-LINK', text), TXT).catch(() => null));
		} else if (g.action === 'kick') {
			await kickMember(ctx, ctx.from.id).catch(() => {});
			autoDelete(ctx, await ctx.reply(notice('warn', 'ANTI-LINK', `${who} dikeluarkan karena mengirim link.`), TXT).catch(() => null));
		} else {
			autoDelete(ctx, await ctx.reply(notice('warn', 'ANTI-LINK', `${who}, dilarang mengirim link di grup ini.`), TXT).catch(() => null));
		}
		return true;
	},
};

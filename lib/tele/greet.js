import config from '../../config.js';
import { callApi } from './botapi.js';
import { group, save } from './db.js';
import { isGroupChat } from './group.js';
import { TXT, bq, stack, notice, esc, mention } from './ui.js';

const KINDS = {
	welcome: {
		title: 'WELCOME',
		icon: '👋',
		fallback: () => config.group?.welcomeText || 'Selamat datang @user di @subject 👋',
		event: (m) => (m.new_chat_members || []).filter((u) => !u.is_bot),
	},
	bye: {
		title: 'GOODBYE',
		icon: '🚪',
		fallback: () => config.group?.byeText || 'Sampai jumpa @user 👋',
		event: (m) => (m.left_chat_member && !m.left_chat_member.is_bot ? [m.left_chat_member] : []),
	},
};

const MAX_TEXT = 500;
const PLACEHOLDERS = '<code>@user</code> (mention) · <code>@subject</code> (nama grup) · <code>@desc</code> (deskripsi) · <code>@count</code> (jumlah member)';

async function render(ctx, kind, user) {
	const spec = KINDS[kind];
	const raw = group(ctx.chat.id)[kind].text || spec.fallback();
	let chat = ctx.chat;
	let count = '?';

	if (/@desc\b/i.test(raw)) chat = await ctx.telegram.getChat(ctx.chat.id).catch(() => ctx.chat);
	if (/@count\b/i.test(raw)) count = await callApi(ctx, 'getChatMemberCount', { chat_id: ctx.chat.id }).catch(() => '?');

	return esc(raw)
		.replace(/@user\b/gi, () => mention(user))
		.replace(/@subject\b/gi, () => esc(chat.title || ''))
		.replace(/@desc\b/gi, () => esc(chat.description || '-'))
		.replace(/@count\b/gi, () => String(count));
}

export function greetPlugin(kind, { command, description }) {
	const spec = KINDS[kind];

	return {
		command,
		description,
		usage: 'on | off | set <teks> | reset | test',
		category: 'group',
		admin: true,

		async run(ctx) {
			const g = group(ctx.chat.id)[kind];
			const sub = (ctx.args[0] || '').toLowerCase();
			const main = ctx.primary;

			if (sub === 'on' || sub === 'off') {
				g.on = sub === 'on';
				save();
				return ctx.reply(notice('ok', `${spec.title} ${g.on ? 'AKTIF' : 'MATI'}`, g.on ? `Atur teksnya dengan <code>${esc(ctx.p + main)} set &lt;teks&gt;</code>.` : ''), TXT);
			}
			if (sub === 'set') {
				const text = (ctx.text.replace(/^set\s*/i, '') || ctx.message.reply_to_message?.text || '').trim();
				if (!text) return ctx.reply(notice('warn', 'TEKS KOSONG', `Contoh: <code>${esc(ctx.p + main)} set Halo @user, selamat datang di @subject!</code>\nPlaceholder: ${PLACEHOLDERS}`), TXT);
				g.text = text.slice(0, MAX_TEXT);
				g.on = true;
				save();
				return ctx.reply(notice('ok', `${spec.title} DISIMPAN`, 'Pesan aktif. Coba dengan <code>' + esc(ctx.p + main) + ' test</code>.'), TXT);
			}
			if (sub === 'reset') {
				g.text = null;
				save();
				return ctx.reply(notice('ok', `${spec.title} DIKEMBALIKAN`, 'Memakai teks bawaan dari config.js.'), TXT);
			}
			if (sub === 'test') {
				return ctx.reply(bq(await render(ctx, kind, ctx.from)), TXT);
			}

			await ctx.reply(
				stack(
					bq(`<b>${spec.icon} ${spec.title}</b> — ${g.on ? '✅ aktif' : '❌ mati'}`),
					bq(`<b>Teks saat ini</b>\n${esc(g.text || spec.fallback())}${g.text ? '' : '\n<i>(bawaan)</i>'}`),
					bq(
						`<code>${esc(ctx.p + main)} on</code> / <code>off</code>\n<code>${esc(ctx.p + main)} set &lt;teks&gt;</code>\n<code>${esc(ctx.p + main)} reset</code>\n<code>${esc(ctx.p + main)} test</code>\n\n<b>Placeholder</b>\n${PLACEHOLDERS}`,
						{ expandable: true }
					)
				),
				TXT
			);
		},

		async onMessage(ctx) {
			if (!isGroupChat(ctx)) return false;
			const users = spec.event(ctx.message);
			if (!users.length) return false;
			if (!group(ctx.chat.id)[kind].on) return false;
			for (const user of users.slice(0, 5)) {
				await ctx.reply(bq(await render(ctx, kind, user)), TXT).catch(() => {});
			}
			return false;
		},
	};
}

import { TXT, panel, stack, esc } from '../../../lib/tele/ui.js';
import { fullName } from '../../../lib/format.js';

const code = (v) => `<code>${esc(v)}</code>`;

export default {
	command: ['id', 'getid', 'whoami'],
	description: 'Lihat ID kamu, ID chat, dan ID orang yang dibalas',
	category: 'utama',

	async run(ctx) {
		const m = ctx.message;
		const me = ctx.from;
		const other = m.reply_to_message?.from;
		const forwarded = m.reply_to_message?.forward_origin;

		await ctx.reply(
			stack(
				panel('🪪', 'INFO ID', [
					['Nama', esc(fullName(me))],
					['User ID', code(me.id)],
					me.username && ['Username', '@' + esc(me.username)],
					['Chat ID', code(ctx.chat.id)],
					['Tipe chat', esc(ctx.chat.type)],
					m.is_topic_message && ['Topic ID', code(m.message_thread_id)],
				]),
				other &&
					panel('↩️', 'ORANG YANG DIBALAS', [
						['Nama', esc(fullName(other))],
						['User ID', code(other.id)],
						other.username && ['Username', '@' + esc(other.username)],
					]),
				forwarded?.sender_user &&
					panel('📨', 'PENGIRIM ASLI (FORWARD)', [
						['Nama', esc(fullName(forwarded.sender_user))],
						['User ID', code(forwarded.sender_user.id)],
					])
			),
			TXT
		);
	},
};

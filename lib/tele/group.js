import { callApi } from './botapi.js';
import { db } from './db.js';
import { esc, mention, notice } from './ui.js';

export const GROUP_TYPES = new Set(['group', 'supergroup']);
export const isGroupChat = (ctx) => GROUP_TYPES.has(ctx.chat?.type);

const cache = new Map();
const TTL = 30_000;

export const forgetMember = (chatId, userId) => cache.delete(`${chatId}:${userId}`);

export async function memberOf(ctx, userId) {
	const key = `${ctx.chat.id}:${userId}`;
	const hit = cache.get(key);
	if (hit && hit.exp > Date.now()) return hit.member;
	const member = await ctx.telegram.getChatMember(ctx.chat.id, Number(userId)).catch(() => null);
	if (member) cache.set(key, { member, exp: Date.now() + TTL });
	return member;
}

export const isAdminStatus = (member) => member?.status === 'creator' || member?.status === 'administrator';

export async function senderIsAdmin(ctx) {
	if (!isGroupChat(ctx)) return false;
	if (ctx.message?.sender_chat?.id === ctx.chat.id) return true;
	return isAdminStatus(await memberOf(ctx, ctx.from.id));
}

export async function botMember(ctx) {
	return memberOf(ctx, ctx.botInfo.id);
}

export async function resolveTarget(ctx) {
	const m = ctx.message;
	const text = ctx.text || '';

	const replied = m?.reply_to_message;
	if (replied?.from && !replied.forum_topic_created) {
		const u = replied.from;
		if (!(u.is_bot && u.id === 1087)) return { id: u.id, user: u, rest: text };
	}

	const full = m?.text ?? m?.caption ?? '';
	const mentioned = (m?.entities || m?.caption_entities || []).find(
		(e) => e.type === 'text_mention' && e.user && e.offset >= (ctx.argsOffset ?? 0)
	);
	if (mentioned) {
		const rest = (full.slice(ctx.argsOffset ?? 0, mentioned.offset) + full.slice(mentioned.offset + mentioned.length)).trim();
		return { id: mentioned.user.id, user: mentioned.user, rest };
	}

	const [first = '', ...others] = text.split(/\s+/);
	const rest = others.join(' ').trim();

	if (/^\d{5,}$/.test(first)) {
		const member = await ctx.telegram.getChatMember(ctx.chat.id, Number(first)).catch(() => null);
		return { id: Number(first), user: member?.user || null, rest };
	}
	if (/^@\w{3,}$/.test(first)) {
		const name = first.slice(1).toLowerCase();
		let id = db.known?.[name];
		if (!id) {
			const admins = await ctx.telegram.getChatAdministrators(ctx.chat.id).catch(() => []);
			id = admins.find((a) => a.user.username?.toLowerCase() === name)?.user.id;
		}
		if (id) {
			const member = await ctx.telegram.getChatMember(ctx.chat.id, Number(id)).catch(() => null);
			return { id: Number(id), user: member?.user || null, rest };
		}
	}
	return null;
}

export const targetHelp = (ctx, cmd) =>
	notice(
		'warn',
		'TARGET BELUM JELAS',
		`Balas pesan orangnya lalu ketik <code>${esc(ctx.p)}${esc(cmd)}</code>,\natau tulis ID-nya: <code>${esc(ctx.p)}${esc(cmd)} 123456789</code>`
	);

const UNIT = { s: 1, m: 60, h: 3600, d: 86400, w: 604800 };
export function parseDuration(input) {
	const m = String(input || '').trim().toLowerCase().match(/^(\d+)\s*([smhdw]?)$/);
	if (!m) return null;
	return Number(m[1]) * (m[2] ? UNIT[m[2]] : 60);
}

export { fmtDuration } from '../format.js';
export const nameOf = (target) => (target.user ? mention(target.user) : `<code>${esc(target.id)}</code>`);


const ERROR_MAP = [
	[/not enough rights|CHAT_ADMIN_REQUIRED|have no rights|need administrator rights/i, 'Bot belum punya hak yang dibutuhkan. Jadikan bot admin lalu aktifkan izinnya.'],
	[/can't remove chat owner|can't (restrict|ban|demote|promote) (the )?(chat )?owner|creator/i, 'Pemilik grup tidak bisa dikenai tindakan ini.'],
	[/user is an administrator|can't demote|CHAT_ADMIN_INVITE_REQUIRED|can_be_edited/i, 'Dia admin yang diangkat orang lain atau punya hak lebih tinggi dari bot, jadi bot tidak bisa mengubahnya.'],
	[/user not found|USER_ID_INVALID|PARTICIPANT_ID_INVALID/i, 'User tidak ditemukan.'],
	[/USER_NOT_PARTICIPANT|user is not a member|participant/i, 'Dia bukan anggota grup ini.'],
	[/message to delete not found|message can't be deleted/i, 'Pesan tidak bisa dihapus (sudah terhapus atau terlalu lama).'],
	[/message to pin not found|message to unpin not found/i, 'Pesan tidak ditemukan.'],
	[/CHAT_NOT_MODIFIED|not modified/i, 'Tidak ada yang berubah.'],
	[/can't be used in private|method is available only for supergroups/i, 'Fitur ini hanya untuk supergroup.'],
	[/bot is not a member|chat not found/i, 'Bot tidak ada di grup tersebut.'],
	[/too many requests/i, 'Terlalu banyak permintaan, coba lagi sebentar.'],
];

export function explain(e) {
	const raw = e?.description || e?.message || String(e);
	for (const [re, text] of ERROR_MAP) if (re.test(raw)) return text;
	return raw.replace(/^\d+:\s*/, '').replace(/^Bad Request:\s*/i, '');
}

export const failCard = (title, e) => notice('err', title, esc(explain(e)));

export async function liftRestrictions(ctx, userId) {
	const chat = await ctx.telegram.getChat(ctx.chat.id).catch(() => null);
	const permissions = chat?.permissions || {
		can_send_messages: true,
		can_send_audios: true,
		can_send_documents: true,
		can_send_photos: true,
		can_send_videos: true,
		can_send_video_notes: true,
		can_send_voice_notes: true,
		can_send_polls: true,
		can_send_other_messages: true,
		can_add_web_page_previews: true,
		can_invite_users: true,
		can_pin_messages: false,
		can_change_info: false,
	};
	return ctx.telegram.restrictChatMember(ctx.chat.id, Number(userId), {
		permissions,
		use_independent_chat_permissions: true,
	});
}

export const NO_PERMISSIONS = {
	can_send_messages: false,
	can_send_audios: false,
	can_send_documents: false,
	can_send_photos: false,
	can_send_videos: false,
	can_send_video_notes: false,
	can_send_voice_notes: false,
	can_send_polls: false,
	can_send_other_messages: false,
	can_add_web_page_previews: false,
	can_change_info: false,
	can_invite_users: false,
	can_pin_messages: false,
};

export async function deleteMany(ctx, ids) {
	const list = [...new Set(ids)].filter(Boolean);
	let deleted = 0;
	for (let i = 0; i < list.length; i += 100) {
		const batch = list.slice(i, i + 100);
		try {
			await callApi(ctx, 'deleteMessages', { chat_id: ctx.chat.id, message_ids: batch });
			deleted += batch.length;
		} catch {
			for (const id of batch) {
				if (await ctx.telegram.deleteMessage(ctx.chat.id, id).then(() => true, () => false)) deleted++;
			}
		}
	}
	return deleted;
}

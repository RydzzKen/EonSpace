import config from '../../config.js';
import { group, save } from './db.js';
import { NO_PERMISSIONS } from './group.js';

export const warnLimit = () => Math.max(1, Number(config.group?.warnLimit) || 3);
export const warnAction = () => (['kick', 'ban', 'mute'].includes(config.group?.warnAction) ? config.group.warnAction : 'kick');

export const getWarns = (chatId, userId) => group(chatId).warns[String(userId)] || 0;

export function setWarns(chatId, userId, count) {
	const g = group(chatId);
	if (count > 0) g.warns[String(userId)] = count;
	else delete g.warns[String(userId)];
	save();
}

export async function kickMember(ctx, userId) {
	await ctx.telegram.banChatMember(ctx.chat.id, Number(userId));
	await ctx.telegram.unbanChatMember(ctx.chat.id, Number(userId), { only_if_banned: true }).catch(() => {});
}

export async function addWarn(ctx, userId) {
	const limit = warnLimit();
	const count = getWarns(ctx.chat.id, userId) + 1;
	if (count < limit) {
		setWarns(ctx.chat.id, userId, count);
		return { count, limit, punished: null };
	}

	setWarns(ctx.chat.id, userId, 0);
	const action = warnAction();
	try {
		if (action === 'ban') await ctx.telegram.banChatMember(ctx.chat.id, Number(userId));
		else if (action === 'mute') {
			const minutes = Math.max(1, Number(config.group?.muteMinutesOnWarn) || 60);
			await ctx.telegram.restrictChatMember(ctx.chat.id, Number(userId), {
				permissions: NO_PERMISSIONS,
				until_date: Math.floor(Date.now() / 1000) + minutes * 60,
				use_independent_chat_permissions: true,
			});
		} else await kickMember(ctx, userId);
		return { count: limit, limit, punished: action };
	} catch (error) {
		return { count: limit, limit, punished: action, error };
	}
}

export const ACTION_LABEL = { kick: 'dikeluarkan dari grup', ban: 'diblokir dari grup', mute: 'dibisukan' };

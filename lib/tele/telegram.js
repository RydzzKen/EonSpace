import { TXT } from './ui.js';
import { splitText } from '../format.js';
import { getBuffer } from '../http.js';
import { sleep } from '../utils.js';

export const replyTo = (messageId) => ({ reply_parameters: { message_id: messageId, allow_sending_without_reply: true } });

export const repliedMessage = (ctx) => ctx.message?.reply_to_message;
export const textOrReply = (ctx) => (ctx.text || '').trim() || (repliedMessage(ctx)?.text ?? repliedMessage(ctx)?.caption ?? '').trim();

export const typing = (ctx, action = 'typing') => ctx.sendChatAction(action).catch(() => {});

export function keepTyping(ctx, action = 'typing') {
	typing(ctx, action);
	const timer = setInterval(() => typing(ctx, action), 4000);
	timer.unref?.();
	return () => clearInterval(timer);
}

export async function safeEdit(ctx, message, html, extra = TXT) {
	try {
		const res = await ctx.telegram.editMessageText(message.chat?.id ?? ctx.chat.id, message.message_id, undefined, html, extra);
		return res === true ? message : res;
	} catch (e) {
		if (/not modified/i.test(e?.description || e?.message || '')) return message;
		return ctx.reply(html, extra);
	}
}

export const safeDelete = (ctx, messageId, chatId = ctx.chat?.id) => ctx.telegram.deleteMessage(chatId, messageId).then(() => true, () => false);

export function autoDelete(ctx, message, ms = 6000) {
	if (!message) return;
	setTimeout(() => safeDelete(ctx, message.message_id, message.chat?.id ?? ctx.chat?.id), ms).unref?.();
}

export async function sendLong(ctx, html, extra = TXT, { max = 3500, pause = 400 } = {}) {
	const sent = [];
	for (const part of splitText(html, max)) {
		sent.push(await ctx.reply(part, extra));
		if (pause) await sleep(pause);
	}
	return sent;
}

export function mediaOf(message) {
	if (!message) return null;
	if (message.photo?.length) {
		const best = message.photo[message.photo.length - 1];
		return { kind: 'photo', fileId: best.file_id, size: best.file_size || 0, name: 'photo.jpg', mime: 'image/jpeg' };
	}
	for (const kind of ['video', 'animation', 'document', 'audio', 'voice', 'video_note', 'sticker']) {
		const f = message[kind];
		if (f) return { kind, fileId: f.file_id, size: f.file_size || 0, name: f.file_name || `${kind}`, mime: f.mime_type || '' };
	}
	return null;
}

export async function downloadFile(ctx, fileId, { maxBytes = 20 * 1024 * 1024 } = {}) {
	const link = await ctx.telegram.getFileLink(fileId);
	return (await getBuffer(String(link), { maxBytes })).buffer;
}

export const isPrivateChat = (ctx) => ctx.chat?.type === 'private';

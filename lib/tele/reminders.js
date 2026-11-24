import { db, save } from './db.js';
import { isGone, errText } from './broadcast.js';
import { TXT, bq, esc } from './ui.js';
import { fmtDuration } from '../format.js';
import { replyTo } from './telegram.js';
import { createLogger } from '../logger.js';

const log = createLogger('remind');

export const LIMITS = { perUser: 10, minSeconds: 5, maxSeconds: 30 * 86400, maxText: 500, tick: 5000, maxTries: 5 };

let timer = null;
let botRef = null;
let ticking = false;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

export const listReminders = (userId) => db.reminders.filter((r) => r.user === userId).sort((a, b) => a.at - b.at);

export function addReminder({ chatId, userId, name, text, seconds, replyToId, thread }) {
	if (!text?.trim()) throw new Error('Isi pengingat kosong.');
	if (text.length > LIMITS.maxText) throw new Error(`Isi pengingat maksimal ${LIMITS.maxText} karakter.`);
	if (seconds < LIMITS.minSeconds) throw new Error(`Waktu minimal ${LIMITS.minSeconds} detik.`);
	if (seconds > LIMITS.maxSeconds) throw new Error(`Waktu maksimal ${LIMITS.maxSeconds / 86400} hari.`);
	if (listReminders(userId).length >= LIMITS.perUser) throw new Error(`Pengingat aktif maksimal ${LIMITS.perUser}. Hapus dulu yang lama.`);

	const reminder = { id: newId(), chat: chatId, user: userId, name: name || 'kamu', text: text.trim(), at: Date.now() + seconds * 1000, replyTo: replyToId || null, thread: thread || null, tries: 0 };
	db.reminders.push(reminder);
	save();
	return reminder;
}

export function removeReminder(userId, index) {
	const target = listReminders(userId)[index - 1];
	if (!target) return null;
	db.reminders.splice(db.reminders.indexOf(target), 1);
	save();
	return target;
}

async function fire(reminder) {
	const late = Math.round((Date.now() - reminder.at) / 1000);
	const who = `<a href="tg://user?id=${reminder.user}">${esc(reminder.name)}</a>`;
	const html =
		bq(`<b>⏰ PENGINGAT</b>\n${who}, ini pengingatmu:`) + '\n' + bq(esc(reminder.text)) + (late > 60 ? '\n' + bq(`<i>Terlambat ${fmtDuration(late)} karena bot sempat mati.</i>`) : '');
	await botRef.telegram.sendMessage(reminder.chat, html, { ...TXT, ...(reminder.replyTo ? replyTo(reminder.replyTo) : {}), ...(reminder.thread ? { message_thread_id: reminder.thread } : {}) });
}

async function tick() {
	if (ticking || !botRef) return;
	ticking = true;
	try {
		const due = db.reminders.filter((r) => r.at <= Date.now());
		for (const reminder of due) {
			try {
				await fire(reminder);
				db.reminders.splice(db.reminders.indexOf(reminder), 1);
			} catch (e) {
				reminder.tries = (reminder.tries || 0) + 1;
				if (isGone(e) || reminder.tries >= LIMITS.maxTries) {
					log.warn(`pengingat ${reminder.id} dibuang: ${errText(e)}`);
					db.reminders.splice(db.reminders.indexOf(reminder), 1);
				} else reminder.at = Date.now() + 30_000;
			}
			save();
		}
	} finally {
		ticking = false;
	}
}

export function startReminders(bot) {
	botRef = bot;
	clearInterval(timer);
	timer = setInterval(() => tick().catch((e) => log.error('tick gagal:', e)), LIMITS.tick);
	timer.unref?.();
	tick().catch(() => {});
}

export const stopReminders = () => clearInterval(timer);
export const pendingCount = () => db.reminders.length;

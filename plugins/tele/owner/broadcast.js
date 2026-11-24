import config from '../../../config.js';
import { btn, keyboard, esc, bq, stack, truncate } from '../../../lib/tele/ui.js';
import { sessions } from '../../../lib/tele/session.js';
import { list as listChats, counts, setBlocked } from '../../../lib/tele/users.js';
import { runBroadcast, broadcastState, errText } from '../../../lib/tele/broadcast.js';

const TXT = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
const COMPOSE_TTL = 15 * 60_000;
const SEND_TTL = 6 * 60 * 60_000;
const ALBUM_WAIT_MS = 1200;
const MAX_BUTTONS = 6;

const TARGETS = {
	users: { icon: '👤', label: 'Pengguna' },
	groups: { icon: '👥', label: 'Grup' },
	custom: { icon: '🎯', label: 'Spesifik' },
	all: { icon: '🌐', label: 'Semua' },
};

const TYPES = [
	['photo', '🖼️', 'Foto'],
	['video', '🎬', 'Video'],
	['animation', '🎞️', 'GIF'],
	['audio', '🎵', 'Audio'],
	['voice', '🎙️', 'Voice note'],
	['video_note', '⭕', 'Video bulat'],
	['document', '📄', 'Dokumen'],
	['sticker', '🏷️', 'Stiker'],
	['poll', '📊', 'Polling'],
	['location', '📍', 'Lokasi'],
	['contact', '👤', 'Kontak'],
	['dice', '🎲', 'Dadu'],
	['text', '💬', 'Teks'],
];
const MEDIA_KEYS = TYPES.filter(([k]) => k !== 'text').map(([k]) => k);

const opt = () => ({
	perSecond: config.broadcast?.perSecond ?? 20,
	progressMs: (config.broadcast?.progressSeconds ?? 3) * 1000,
});
const isOwner = (ctx) => (global.teleOwner || []).includes(String(ctx.from?.id));
const keyOf = (chatId, userId) => `bc:${chatId}:${userId}`;
const sig = () => `<i>— ${esc(config.watermark || config.botName || 'Bot')}</i>`;
const mmss = (ms) => {
	const s = Math.max(0, Math.round(ms / 1000));
	return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const bar = (pct) => {
	const filled = Math.round(pct / 10);
	return '▰'.repeat(filled) + '▱'.repeat(10 - filled);
};

function enqueue(s, fn) {
	const job = (s.queue || Promise.resolve()).then(fn);
	s.queue = job.catch(() => {});
	return job;
}

function describe(m) {
	for (const [key, icon, label] of TYPES) if (m[key]) return { icon, label };
	return { icon: '✉️', label: 'Pesan' };
}

const hasMedia = (m) => MEDIA_KEYS.some((k) => m[k]);

function stripCommand(raw, entities, cut = 0) {
	return {
		text: String(raw).slice(cut),
		entities: (entities || [])
			.filter((e) => e.offset >= cut && e.type !== 'bot_command')
			.map((e) => ({ ...e, offset: e.offset - cut })),
	};
}

/** Baca "Teks - link" per baris → { rows, bad } */
function parseButtons(input) {
	const rows = [];
	const bad = [];
	for (const line of String(input).split('\n').map((l) => l.trim()).filter(Boolean)) {
		// Mendukung pemisah: |, -, – (en-dash), — (em-dash)
		const m = line.match(/^(.+?)\s*[|\-–—]\s*(.+)$/);
		let ok = false;
		if (m) {
			const label = m[1].trim();
			let rawUrl = m[2].trim();

			// Jika link tidak memiliki protokol, otomatis tambahkan https://
			if (!/^([a-z][a-z0-9+.-]*:)?\/\//i.test(rawUrl)) {
				rawUrl = 'https://' + rawUrl;
			}

			try {
				const u = new URL(rawUrl);
				if (['http:', 'https:', 'tg:'].includes(u.protocol) && label && Array.from(label).length <= 40) {
					rows.push({ label, url: u.href });
					ok = true;
				}
			} catch {
				// url rusak
			}
		}
		if (!ok) bad.push(line);
	}
	return { rows, bad };
}

/** Parse ID atau Username spesifik dari input teks/array baris */
function parseCustomTargets(input) {
	const allChats = listChats();
	const targets = [];
	const notFound = [];

	const tokens = String(input)
		.split(/[\n, ]+/)
		.map((t) => t.trim())
		.filter(Boolean);

	for (const token of tokens) {
		const clean = token.replace(/^@/, '');
		const isId = /^-?\d+$/.test(clean);

		let found = null;
		if (isId) {
			found = allChats.find((c) => String(c.id) === clean);
		} else {
			found = allChats.find((c) => c.username && c.username.toLowerCase() === clean.toLowerCase());
		}

		if (found) {
			if (!targets.some((t) => t.id === found.id)) {
				targets.push(found);
			}
		} else {
			// Jika ID langsung tetapi tidak ditemukan di database, tetap izinkan jika itu angka ID valid
			if (isId) {
				const rawId = Number(clean);
				if (!targets.some((t) => t.id === rawId)) {
					targets.push({ id: rawId, type: rawId < 0 ? 'group' : 'user' });
				}
			} else {
				notFound.push(token);
			}
		}
	}
	return { targets, notFound };
}

const markupOf = (buttons) =>
	buttons.length ? { inline_keyboard: buttons.map((b) => [btn.url(b.label, b.url, 'primary')]) } : undefined;

const messageIdOf = (res) => (Array.isArray(res) ? res[0]?.message_id : res?.message_id);

/** Kirim draft ke satu chat. Dipakai untuk pratinjau (ke owner) dan broadcast (ke semua). */
function deliver(telegram, chatId, draft, { silent = false, buttons = [] } = {}) {
	const markup = markupOf(buttons);
	if (draft.kind === 'text') {
		return telegram.callApi('sendMessage', {
			chat_id: chatId,
			text: draft.text,
			...(draft.entities?.length && { entities: draft.entities }),
			...(markup && { reply_markup: markup }),
			...(silent && { disable_notification: true }),
		});
	}
	if (draft.ids.length > 1) {
		return telegram.callApi('copyMessages', {
			chat_id: chatId,
			from_chat_id: draft.fromChatId,
			message_ids: draft.ids,
			...(silent && { disable_notification: true }),
		});
	}
	return telegram.callApi('copyMessage', {
		chat_id: chatId,
		from_chat_id: draft.fromChatId,
		message_id: draft.ids[0],
		...(draft.caption !== undefined && { caption: draft.caption, ...(draft.captionEntities?.length && { caption_entities: draft.captionEntities }) }),
		...(markup && { reply_markup: markup }),
		...(silent && { disable_notification: true }),
	});
}

const reachOf = (s) => {
	if (s.target === 'custom') {
		return (s.customTargets || []).filter((t) => String(t.id) !== String(s.owner));
	}
	return listChats({ type: s.target, exclude: [s.owner] });
};

// ───────────────────────── Kartu (semua pakai blockquote) ─────────────────────────

const stepper = (active) =>
	['Pesan', 'Cek &amp; Kirim'].map((label, i) => `${i < active ? '✅' : i === active ? '▶️' : '⚪'} ${label}`).join('   ');

function cardCompose(s, error) {
	const c = counts();
	const reach = reachOf(s).length;
	return stack(
		bq(`<b>📢 BROADCAST</b>\n<i>Kirim notifikasi ke pengguna bot</i>\n\n${stepper(0)}`),
		error && bq(`⚠️ <b>${esc(error.title)}</b>\n${esc(error.text)}`),
		bq(
			`✉️ <b>Kirim pesan yang mau disiarkan</b>\n` +
				`Bisa <b>teks, foto, video, GIF, audio, voice, dokumen, stiker, polling</b>, atau <b>album</b>. ` +
				`Format (tebal, link, spoiler) dan caption ikut terbawa.\n\n` +
				`🎯 Tercatat: <b>${c.users}</b> pengguna · <b>${c.groups}</b> grup` +
				(c.blocked ? ` · ${c.blocked} nonaktif` : '')
		),
		reach === 0 &&
			bq(
				`⚠️ <b>Belum ada target</b>\nPengguna baru tercatat saat mereka memakai bot (kirim pesan / tekan tombol). ` +
					`Pengguna lama muncul setelah berinteraksi lagi.`
			),
		bq(
			`💡 <b>Cara cepat</b>\n` +
				`• Reply pesan apa saja lalu ketik <code>/broadcast</code>\n` +
				`• <code>/broadcast teks pengumuman</code>\n` +
				`• Foto/video dengan caption <code>/broadcast caption kamu</code>\n` +
				`• Album: kirim setelah <code>/broadcast</code> (bukan lewat reply)\n` +
				`• Ketik <code>batal</code> untuk berhenti`,
			{ expandable: true }
		)
	);
}

function cardPreview(s, notice) {
	const t = TARGETS[s.target];
	const n = reachOf(s).length;
	return stack(
		bq(`<b>📢 SIAP DIKIRIM?</b>\nCek pratinjau di atas, atur opsi, lalu tekan <b>Kirim Sekarang</b>.\n\n${stepper(1)}`),
		notice && bq(notice),
		bq(
			`📦 <b>Isi</b>: ${s.draft.icon} ${esc(s.draft.label)}\n` +
				`🎯 <b>Target</b>: ${t.icon} ${t.label} — <b>${n}</b> chat\n` +
				`🔔 <b>Notifikasi</b>: ${s.silent ? '🔕 Senyap' : 'Bunyi'}\n` +
				`🔗 <b>Tombol link</b>: ${s.buttons.length ? `${s.buttons.length} tombol` : 'tidak ada'}`
		),
		n === 0 && bq(`⚠️ <b>Tidak ada target</b> untuk pilihan ini. Coba pilih target lain atau atur penerima khusus.`)
	);
}

const cardButtonsPrompt = (s, error) =>
	stack(
		bq(`<b>🔗 TOMBOL LINK</b>\n<i>Tombol muncul di bawah pesan broadcast</i>`),
		error && bq(`⚠️ <b>Format belum benar</b>\n${error}`),
		bq(
			`Kirim satu tombol per baris dengan format:\n` +
				`<code>Teks Tombol - https://link.com</code>\n\n` +
				`Contoh:\n<code>Buka Website - situskamu.com\nGabung Channel - t.me/channelkamu</code>\n\n` +
				`Maksimal ${MAX_BUTTONS} tombol. Kirim <code>hapus</code> untuk menghapus semua tombol.`
		)
	);

const cardTargetPrompt = (s, error) =>
	stack(
		bq(`<b>🎯 TARGET SPESIFIK</b>\n<i>Kirim broadcast hanya ke user/grup tertentu</i>`),
		error && bq(`⚠️ <b>Ada masalah</b>\n${error}`),
		bq(
			`Kirim daftar **User ID** atau **@username** penerima (dipisahkan baris baru, koma, atau spasi).\n\n` +
				`Contoh:\n<code>123456789\n@username1\n@username2</code>`
		)
	);

function cardProgress(s, st, startedAt) {
	const pct = st.total ? Math.floor((st.done / st.total) * 100) : 0;
	const elapsed = Date.now() - startedAt;
	const eta = st.done ? (elapsed / st.done) * (st.total - st.done) : null;
	const t = TARGETS[s.target];
	return stack(
		bq(`<b>📢 MENGIRIM BROADCAST…</b>\n🎯 ${t.icon} ${t.label} — ${st.total} chat`),
		bq(
			`${bar(pct)} <b>${pct}%</b>  (${st.done}/${st.total})\n\n` +
				`✅ Terkirim: <b>${st.sent}</b>\n🚫 Diblokir/keluar: <b>${st.blocked}</b>\n⚠️ Gagal: <b>${st.failed}</b>\n\n` +
				`⏱️ ${mmss(elapsed)}${eta !== null ? ` · sisa ±${mmss(eta)}` : ''}`
		),
		bq(`<i>Jangan matikan bot sampai selesai. Tekan Hentikan kalau ingin berhenti.</i>`, { expandable: true })
	);
}

function cardFinal(s, st, durationMs) {
	const rate = st.done ? Math.round((st.sent / st.done) * 100) : 0;
	const t = TARGETS[s.target];
	return stack(
		bq(`<b>${st.stopped ? '⏹️ BROADCAST DIHENTIKAN' : '✅ BROADCAST SELESAI'}</b>`),
		bq(
			`🎯 <b>Target</b>: ${t.icon} ${t.label} — ${st.total} chat\n` +
				`✅ <b>Terkirim</b>: ${st.sent}\n` +
				`🚫 <b>Diblokir/keluar</b>: ${st.blocked}\n` +
				`⚠️ <b>Gagal</b>: ${st.failed}\n` +
				(st.stopped ? `⏭️ <b>Belum terkirim</b>: ${st.total - st.done}\n` : '') +
				`⏱️ <b>Durasi</b>: ${mmss(durationMs)}\n` +
				`📈 <b>Sukses</b>: ${rate}%`
		),
		st.blocked > 0 &&
			bq(
				`🧹 ${st.blocked} chat otomatis ditandai nonaktif dan dilewati di broadcast berikutnya ` +
					`(aktif lagi kalau mereka memakai bot).`,
				{ expandable: true }
			),
		st.errors.length > 0 &&
			bq(`⚠️ <b>Contoh error</b>\n${st.errors.map((e) => esc(truncate(e, 120))).join('\n')}`, { expandable: true }),
		sig()
	);
}

const cardCancelled = () => bq(`<b>🛑 BROADCAST DIBATALKAN</b>\nTidak ada pesan yang dikirim. Ketik /broadcast untuk mulai lagi.`);

function controls(s) {
	const pick = (key) => {
		const on = s.target === key;
		return btn.cb(`${on ? '✅ ' : ''}${TARGETS[key].icon} ${TARGETS[key].label}`, `bc:t:${key}`, on ? 'success' : 'primary');
	};
	return keyboard([
		[pick('users'), pick('groups'), pick('custom'), pick('all')],
		[btn.primary(s.silent ? '🔕 Senyap' : '🔔 Bunyi', 'bc:silent'), btn.primary('🔗 Tombol Link', 'bc:btn')],
		[btn.success('🚀 Kirim Sekarang', 'bc:go'), btn.danger('❌ Batal', 'bc:cancel')],
	]);
}
const cancelOnly = () => keyboard([[btn.danger('❌ Batal', 'bc:cancel')]]);
const buttonsKb = () => keyboard([[btn.primary('↩️ Kembali', 'bc:back'), btn.danger('🗑️ Hapus Tombol', 'bc:clearbtn')]]);
const targetKb = () => keyboard([[btn.primary('↩️ Kembali', 'bc:back')]]);
const stopKb = () => keyboard([[btn.danger('⏹️ Hentikan', 'bc:stop')]]);
const doneKb = () =>
	keyboard([[btn.primary('📢 Broadcast Lagi', 'bc:new'), btn.success('📊 Statistik', 'users:show')]]);

async function editCard(ctx, ref, text, markup) {
	if (!ref) return;
	try {
		await ctx.telegram.editMessageText(ref.chatId, ref.id, undefined, text, { ...TXT, reply_markup: markup });
	} catch (e) {
		if (!/not modified/i.test(e.message || '')) console.warn('[broadcast] edit kartu gagal:', e.message);
	}
}

async function clearCard(ctx, s) {
	if (!s.card) return;
	await ctx.telegram
		.editMessageReplyMarkup(s.card.chatId, s.card.id, undefined, { inline_keyboard: [] })
		.catch(() => {});
	s.card = null;
}

async function sendCard(ctx, s, text, markup) {
	await clearCard(ctx, s);
	const sent = await ctx.reply(text, { ...TXT, reply_markup: markup });
	s.card = { chatId: sent.chat.id, id: sent.message_id };
}

async function startSession(ctx, argsFromMessage) {
	if (ctx.chat.type !== 'private') {
		return ctx.reply(
			bq(`<b>📢 BROADCAST</b>\nGunakan perintah ini di <b>chat pribadi</b> dengan bot supaya pesan tidak bocor ke grup.`),
			TXT
		);
	}
	if (broadcastState.running) {
		return ctx.reply(
			bq(`<b>⏳ MASIH ADA BROADCAST BERJALAN</b>\nTunggu sampai selesai (atau hentikan dulu) sebelum membuat yang baru.`),
			TXT
		);
	}

	const key = keyOf(ctx.chat.id, ctx.from.id);
	const old = sessions.get(key);
	if (old) {
		clearTimeout(old.album?.timer);
		await clearCard(ctx, old);
	}

	const s = {
		owner: ctx.from.id,
		step: 'compose',
		target: 'users',
		customTargets: [],
		silent: false,
		buttons: [],
		draft: null,
		card: null,
		preview: null,
		album: null,
		queue: null,
	};
	sessions.set(key, s, COMPOSE_TTL);

	if (argsFromMessage) {
		const m = ctx.message;
		const raw = m.text ?? m.caption ?? '';
		const { text, entities } = stripCommand(raw, m.text !== undefined ? m.entities : m.caption_entities, ctx.argsOffset ?? 0);

		if (m.reply_to_message) {
			const r = m.reply_to_message;
			s.draft = { kind: 'copy', fromChatId: ctx.chat.id, ids: [r.message_id], ...describe(r) };
		} else if (hasMedia(m)) {
			s.draft = { kind: 'copy', fromChatId: ctx.chat.id, ids: [m.message_id], caption: text, captionEntities: entities, ...describe(m) };
		} else if (text.trim()) {
			s.draft = { kind: 'text', text, entities, icon: '💬', label: 'Teks' };
		}
		if (s.draft) return showPreview(ctx, s);
	}
	return sendCard(ctx, s, cardCompose(s), cancelOnly());
}

async function showPreview(ctx, s, notice) {
	let res;
	try {
		res = await deliver(ctx.telegram, ctx.chat.id, s.draft, { silent: false, buttons: s.buttons });
	} catch (e) {
		// jenis pesan yang tidak bisa disalin / ditolak Telegram
		s.step = 'compose';
		s.draft = null;
		return sendCard(
			ctx,
			s,
			cardCompose(s, { title: 'Pesan ini tidak bisa disiarkan', text: truncate(errText(e), 160) }),
			cancelOnly()
		);
	}
	s.preview = { chatId: ctx.chat.id, id: messageIdOf(res) };
	s.step = 'preview';
	await sendCard(ctx, s, cardPreview(s, notice), controls(s));
}

async function handleMessage(ctx, s, key) {
	if (sessions.get(key) !== s) return;
	const m = ctx.message;
	const text = (m.text || '').trim();
	sessions.touch(key, COMPOSE_TTL);

	if (/^(batal|cancel)$/i.test(text)) {
		sessions.delete(key);
		await clearCard(ctx, s);
		return ctx.reply(cardCancelled(), TXT);
	}

	if (s.step === 'target_custom') {
		const { targets, notFound } = parseCustomTargets(text);
		if (!targets.length) {
			return sendCard(
				ctx,
				s,
				cardTargetPrompt(s, `Tidak ada user/grup yang ditemukan.\n<code>${notFound.map(esc).join(', ')}</code>`),
				targetKb()
			);
		}
		s.customTargets = targets;
		s.target = 'custom';
		s.step = 'preview';
		const note = `🎯 Ditemukan <b>${targets.length}</b> target.` + (notFound.length ? `\n⚠️ Tidak ditemukan: ${notFound.map(esc).join(', ')}` : '');
		return sendCard(ctx, s, cardPreview(s, note), controls(s));
	}

	if (s.step === 'buttons') {
		if (/^hapus$/i.test(text)) {
			s.buttons = [];
		} else {
			const { rows, bad } = text ? parseButtons(text) : { rows: [], bad: ['(bukan teks)'] };
			if (bad.length || !rows.length || rows.length > MAX_BUTTONS) {
				const why = !rows.length && !bad.length ? 'Tidak ada tombol.' : rows.length > MAX_BUTTONS ? `Maksimal ${MAX_BUTTONS} tombol.` : `Baris ini tidak valid:\n<code>${bad.map(esc).join('\n')}</code>`;
				return sendCard(ctx, s, cardButtonsPrompt(s, why), buttonsKb());
			}
			s.buttons = rows;
		}
		await applyButtonsToPreview(ctx, s);
		s.step = 'preview';
		return sendCard(ctx, s, cardPreview(s, s.buttons.length ? `✅ ${s.buttons.length} tombol dipasang.` : '🗑️ Tombol dihapus.'), controls(s));
	}

	// ── compose / preview: pesan apa pun = isi broadcast ──
	if (m.media_group_id) {
		// album: kumpulkan semua itemnya dulu, baru buat pratinjau
		if (s.album?.gid !== m.media_group_id) s.album = { gid: m.media_group_id, ids: [], timer: null };
		s.album.ids.push(m.message_id);
		clearTimeout(s.album.timer);
		s.album.timer = setTimeout(() => {
			const ids = [...new Set(s.album.ids)].sort((a, b) => a - b);
			s.album = null;
			enqueue(s, async () => {
				if (sessions.get(key) !== s) return;
				s.draft = { kind: 'copy', fromChatId: ctx.chat.id, ids, icon: '🗂️', label: `Album (${ids.length} item)` };
				s.buttons = []; // album tidak bisa diberi tombol
				await showPreview(ctx, s, ids.length > 1 ? '🗂️ Album diterima. Tombol link tidak tersedia untuk album.' : undefined);
			}).catch((e) => console.error('[broadcast] album:', e));
		}, ALBUM_WAIT_MS);
		return;
	}

	const replacing = s.step === 'preview';
	s.draft = { kind: 'copy', fromChatId: ctx.chat.id, ids: [m.message_id], ...describe(m) };
	s.buttons = []; // isi baru = mulai bersih (tombol link lama tidak ikut)
	return showPreview(ctx, s, replacing ? '🔄 Isi pesan diganti.' : undefined);
}

async function applyButtonsToPreview(ctx, s) {
	if (!s.preview) return;
	await ctx.telegram
		.editMessageReplyMarkup(s.preview.chatId, s.preview.id, undefined, markupOf(s.buttons) || { inline_keyboard: [] })
		.catch((e) => {
			if (!/not modified/i.test(e.message || '')) console.warn('[broadcast] gagal ubah tombol pratinjau:', e.message);
		});
}

async function startSending(ctx, s, key) {
	const targets = reachOf(s);
	const ref = s.card;
	s.step = 'sending';
	s.stop = false;
	sessions.touch(key, SEND_TTL);
	broadcastState.running = true;

	const startedAt = Date.now();
	let lastEdit = 0;
	let inflight = Promise.resolve(); // edit progres yang sedang berjalan
	const o = opt();
	const live = { total: targets.length, sent: 0, blocked: 0, failed: 0, done: 0, errors: [] };
	await editCard(ctx, ref, cardProgress(s, live, startedAt), stopKb());

	try {
		const stats = await runBroadcast({
			targets,
			perSecond: o.perSecond,
			shouldStop: () => s.stop,
			send: (t) => deliver(ctx.telegram, t.id, s.draft, { silent: s.silent, buttons: s.buttons }),
			onBlocked: (t) => setBlocked(t.id, true),
			onProgress: (st) => {
				if (Date.now() - lastEdit < o.progressMs) return;
				lastEdit = Date.now();
				inflight = inflight.then(() => editCard(ctx, ref, cardProgress(s, { ...st }, startedAt), stopKb()));
			},
		});
		// tunggu edit progres terakhir selesai dulu, supaya tidak menimpa kartu laporan
		await inflight;
		await editCard(ctx, ref, cardFinal(s, stats, Date.now() - startedAt), doneKb());
		console.log(`[broadcast] selesai: ${stats.sent}/${stats.total} terkirim, ${stats.blocked} diblokir, ${stats.failed} gagal`);
	} catch (e) {
		console.error('[broadcast] error:', e);
		await editCard(ctx, ref, bq(`<b>❌ BROADCAST BERHENTI</b>\n${esc(truncate(e.message, 200))}`), doneKb());
	} finally {
		broadcastState.running = false;
		sessions.delete(key);
	}
}


export default {
	command: ['broadcast', 'bc'],
	description: 'Kirim notifikasi ke semua atau pengguna tertentu (teks, foto, video, dll). Contoh: reply pesan lalu /broadcast',
	category: 'owner',
	owner: true,

	async run(ctx) {
		const m = ctx.message;
		const hasArgs = !!m.reply_to_message || hasMedia(m) || Boolean(ctx.text);
		await startSession(ctx, hasArgs);
	},

	// Pesan biasa dari owner saat sesi broadcast aktif.
	async onMessage(ctx) {
		const m = ctx.message;
		if (!m || !ctx.from || !isOwner(ctx) || ctx.chat?.type !== 'private') return false;
		const key = keyOf(ctx.chat.id, ctx.from.id);
		const s = sessions.get(key);
		if (!s || s.step === 'sending') return false;
		await enqueue(s, () => handleMessage(ctx, s, key));
		return true;
	},

	action: /^bc:/,
	async onAction(ctx) {
		const [, act, arg] = ctx.callbackQuery.data.split(':');
		const key = keyOf(ctx.chat.id, ctx.from.id);
		const s = sessions.get(key);

		if (act === 'new') {
			await ctx.answerCbQuery();
			return startSession(ctx, false);
		}
		if (!s) {
			await ctx.answerCbQuery('Sesi sudah berakhir. Ketik /broadcast untuk mulai lagi.', { show_alert: true });
			return ctx.telegram
				.editMessageReplyMarkup(ctx.callbackQuery.message.chat.id, ctx.callbackQuery.message.message_id, undefined, { inline_keyboard: [] })
				.catch(() => {});
		}

		const msg = ctx.callbackQuery.message;
		const here = { chatId: msg.chat.id, id: msg.message_id };

		if (act === 'cancel') {
			if (s.step === 'sending') return ctx.answerCbQuery('Sedang mengirim, tekan Hentikan.');
			sessions.delete(key);
			clearTimeout(s.album?.timer);
			await ctx.answerCbQuery('Dibatalkan');
			return editCard(ctx, here, cardCancelled());
		}

		if (act === 'stop') {
			if (s.step !== 'sending') return ctx.answerCbQuery();
			s.stop = true;
			return ctx.answerCbQuery('⏹️ Menghentikan setelah gelombang ini selesai…');
		}

		if (s.step === 'sending') return ctx.answerCbQuery('Broadcast sedang berjalan.');
		if (!s.draft) return ctx.answerCbQuery('Kirim dulu pesan yang mau disiarkan.', { show_alert: true });
		s.card = here;
		sessions.touch(key, COMPOSE_TTL);

		if (act === 't' && TARGETS[arg]) {
			if (arg === 'custom') {
				s.step = 'target_custom';
				await ctx.answerCbQuery();
				return editCard(ctx, here, cardTargetPrompt(s), targetKb());
			}
			s.target = arg;
			await ctx.answerCbQuery(`${TARGETS[arg].icon} ${TARGETS[arg].label}`);
			return editCard(ctx, here, cardPreview(s), controls(s));
		}
		if (act === 'silent') {
			s.silent = !s.silent;
			await ctx.answerCbQuery(s.silent ? '🔕 Notifikasi senyap' : '🔔 Notifikasi berbunyi');
			return editCard(ctx, here, cardPreview(s), controls(s));
		}
		if (act === 'btn') {
			if (s.draft.ids?.length > 1) {
				return ctx.answerCbQuery('Tombol link tidak tersedia untuk album.', { show_alert: true });
			}
			s.step = 'buttons';
			await ctx.answerCbQuery();
			return editCard(ctx, here, cardButtonsPrompt(s), buttonsKb());
		}
		if (act === 'back') {
			s.step = 'preview';
			await ctx.answerCbQuery();
			return editCard(ctx, here, cardPreview(s), controls(s));
		}
		if (act === 'clearbtn') {
			s.buttons = [];
			s.step = 'preview';
			await ctx.answerCbQuery('🗑️ Tombol dihapus');
			await applyButtonsToPreview(ctx, s);
			return editCard(ctx, here, cardPreview(s, '🗑️ Tombol dihapus.'), controls(s));
		}
		if (act === 'go') {
			if (s.step !== 'preview') return ctx.answerCbQuery();
			if (broadcastState.running) return ctx.answerCbQuery('Ada broadcast lain yang sedang berjalan.', { show_alert: true });
			if (!reachOf(s).length) return ctx.answerCbQuery('Tidak ada target untuk pilihan ini.', { show_alert: true });
			await ctx.answerCbQuery('🚀 Memulai broadcast…');
			// jalan di belakang layar (tidak di-await) supaya polling bot tidak tertahan
			startSending(ctx, s, key).catch((e) => console.error('[broadcast] startSending:', e));
			return;
		}
		return ctx.answerCbQuery();
	},
};

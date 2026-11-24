// /webtoapk (alias /web2apk) — ubah website jadi aplikasi Android (.apk)
//
// Alur (wizard 3 langkah, semua balasan pakai <blockquote>):
//   /webtoapk  →  kirim link  →  kirim gambar (icon)  →  kirim nama aplikasi
//   →  bot build  →  bot kirim kartu hasil + file .apk
//
// Pesan biasa (link / gambar / nama) ditangkap lewat onMessage() yang dipanggil
// router di index.js. Sesi disimpan di lib/session.js (aman dari /reload plugin).

import axios from 'axios';
import config from '../../../config.js';
import { btn, keyboard, esc, bq, stack, truncate } from '../../../lib/tele/ui.js';
import { sessions } from '../../../lib/tele/session.js';
import { WebAppBuilder, normalizeUrl } from '../../../lib/scraper/webtoapk.js';

const TXT = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } }; // pesan teks
const CAP = { parse_mode: 'HTML' }; // caption foto / dokumen

const MAX_APK_BYTES = 49 * 1024 * 1024; // batas upload bot Telegram ±50 MB
const PROGRESS_EVERY_MS = 5000; // seberapa sering kartu progres di-update
const BUILD_SESSION_MS = 15 * 60 * 1000; // sesi tetap hidup selama build berjalan

// Dibaca saat dipakai (bukan saat import) supaya perubahan config ikut terbaca.
const opt = () => {
	const c = config.webToApk || {};
	return {
		baseUrl: c.baseUrl || undefined,
		ttl: (c.sessionMinutes ?? 5) * 60_000,
		maxIcon: (c.maxIconMB ?? 5) * 1024 * 1024,
		maxName: c.maxNameLength ?? 30,
	};
};

// ───────────────────────── Helper kecil ─────────────────────────

const keyOf = (chatId, userId) => `w2a:${chatId}:${userId}`;
const isPrivate = (ctx) => ctx.chat?.type === 'private';
const sig = () => `<i>— ${esc(config.watermark || config.botName || 'Bot')}</i>`;
const code = (v) => `<code>${esc(v)}</code>`;

const mmss = (ms) => {
	const s = Math.floor(ms / 1000);
	return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const fmtSize = (bytes) =>
	bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const STEPS = ['Link', 'Icon', 'Nama'];
/** active: 0..2 = langkah yang sedang berjalan, 3 = semua selesai. */
const stepper = (active) =>
	STEPS.map((label, i) => `${i < active ? '✅' : i === active ? '▶️' : '⚪'} ${label}`).join('   ');

const cancelRow = (uid) => [btn.danger('❌ Batal', `w2a:cancel:${uid}`)];
const triggerId = (ctx) => ctx.message?.message_id ?? ctx.callbackQuery?.message?.message_id;
const replyExtra = (ctx) =>
	isPrivate(ctx) || !triggerId(ctx)
		? {}
		: { reply_parameters: { message_id: triggerId(ctx), allow_sending_without_reply: true } };

function enqueue(s, fn) {
	// pesan dari satu sesi diproses satu-satu sesuai urutan datang
	const job = (s.queue || Promise.resolve()).then(fn);
	s.queue = job.catch(() => {});
	return job;
}

// ───────────────────────── Kartu (semua pakai blockquote) ─────────────────────────

const header = (step) =>
	bq(`<b>🌐 WEB → APK</b>\n<i>Ubah website jadi aplikasi Android</i>\n\n${stepper(step)}`);

const tips = () =>
	bq(
		`💡 <b>Tips</b>\n` +
			`• Pastikan website bisa dibuka publik &amp; nyaman di HP\n` +
			`• Icon paling bagus persegi, ±512×512 (kirim sebagai <i>File</i> biar PNG tetap tajam)\n` +
			`• Ketik <code>batal</code> kapan saja untuk berhenti\n` +
			`• Sesi hangus otomatis kalau didiamkan ${Math.round(opt().ttl / 60000)} menit`,
		{ expandable: true }
	);

const groupHint = (ctx) => (isPrivate(ctx) ? '' : `\n<i>↩️ Di grup: balas (reply) pesan bot ini.</i>`);

function cardUrl(ctx, s, error) {
	const err = error
		? bq(
				`⚠️ <b>${error === 'notext' ? 'Kirim berupa teks ya' : 'Link tidak valid'}</b>\n` +
					`Kirim link lengkap, contoh: ${code('https://situskamu.com')}`
		  )
		: '';
	return {
		text: stack(
			header(0),
			err,
			bq(
				`🔗 <b>Langkah 1 dari 3</b>\nKirim <b>link website</b> yang mau dijadikan aplikasi.\n\n` +
					`Contoh: ${code('https://situskamu.com')}${groupHint(ctx)}`
			),
			tips()
		),
	};
}

function cardIcon(ctx, s, error) {
	const errors = {
		noimg: 'Kirim berupa <b>gambar</b> ya (foto atau file PNG/JPG).',
		format: 'Format gambar belum didukung. Pakai <b>PNG, JPG, atau WEBP</b>.',
		big: `Gambarnya terlalu besar. Maksimal <b>${opt().maxIcon / 1024 / 1024} MB</b>.`,
		dl: 'Gagal mengambil gambar dari Telegram. Coba kirim ulang.',
	};
	const err = error ? bq(`⚠️ <b>Gambar belum bisa dipakai</b>\n${errors[error] || errors.noimg}`) : '';
	return {
		text: stack(
			header(1),
			err,
			bq(
				`✅ Link: ${code(truncate(s.url, 48))}\n\n` +
					`🖼️ <b>Langkah 2 dari 3</b>\nKirim <b>gambar</b> untuk icon aplikasi.${groupHint(ctx)}`
			),
			tips()
		),
	};
}

function cardName(ctx, s, error) {
	const o = opt();
	const errors = {
		notext: 'Kirim nama aplikasi berupa <b>teks</b> ya.',
		empty: 'Namanya kosong. Kirim nama aplikasi, contoh: <code>Toko Saya</code>',
		long: `Nama terlalu panjang. Maksimal <b>${o.maxName}</b> karakter.`,
	};
	const err = error ? bq(`⚠️ <b>Nama belum bisa dipakai</b>\n${errors[error] || errors.notext}`) : '';
	return {
		photo: s.icon,
		text: stack(
			header(2),
			err,
			bq(
				`✅ Link: ${code(truncate(s.url, 48))}\n` +
					`✅ Icon: diterima (${fmtSize(s.icon.length)})\n\n` +
					`✏️ <b>Langkah 3 dari 3</b>\nKirim <b>nama aplikasi</b> — setelah itu bot langsung build.\n\n` +
					`Contoh: ${code('Toko Saya')}${groupHint(ctx)}`
			)
		),
	};
}

function cardProgress(s, stage, elapsedMs) {
	const line = (i, label, extra = '') => `${stage > i ? '✅' : stage === i ? '⏳' : '⚪'} ${label}${extra}`;
	return stack(
		bq(`<b>🔨 MEMBUAT APK</b>\n📱 <b>${esc(truncate(s.name, 40))}</b>\n🌐 ${code(truncate(s.url, 46))}`),
		bq(
			`✅ Link diterima\n✅ Icon diterima\n✅ Nama diterima\n` +
				`${line(0, 'Membangun APK', stage === 0 ? `  ${code(mmss(elapsedMs))}` : '')}\n` +
				`${line(1, 'Mengunduh file APK')}\n` +
				`${line(2, 'Mengirim ke kamu')}`
		),
		bq(`<i>Build biasanya 30–120 detik. Santai dulu, nanti dikirim otomatis ☕</i>`, { expandable: true })
	);
}

function cardFail(s, reason) {
	return stack(
		bq(`<b>❌ BUILD GAGAL</b>\n${esc(truncate(reason, 300))}`),
		bq(`📱 <b>${esc(truncate(s.name, 40))}</b>\n🌐 ${code(truncate(s.url, 46))}`),
		bq(
			`💡 <b>Kemungkinan penyebab</b>\n` +
				`• Server pembuat APK lagi sibuk atau down\n` +
				`• Website tidak bisa diakses publik\n` +
				`• Gambar icon bermasalah\n` +
				`Tekan <b>Coba Lagi</b> untuk mengulang dengan data yang sama.`,
			{ expandable: true }
		)
	);
}

const cardCancelled = () =>
	bq(`<b>🛑 DIBATALKAN</b>\nSesi Web → APK dihentikan.\nKetik /webtoapk kapan saja untuk mulai lagi.`);

function cardResult(s, r, { apkSize, note }) {
	const sec = Number(r.buildTime) > 0 ? `${(Number(r.buildTime) / 1000).toFixed(1)} detik` : null;
	const rows = [
		`📱 <b>Nama</b>: ${esc(truncate(s.name, 40))}`,
		`🌐 <b>Website</b>: ${code(truncate(s.url, 46))}`,
		`🏷️ <b>Package</b>: ${code(r.packageName)}`,
		`🔖 <b>Versi</b>: ${esc(r.versionName)}`,
		sec && `⏱️ <b>Waktu build</b>: ${sec}`,
		apkSize && `📦 <b>Ukuran</b>: ${fmtSize(apkSize)}`,
	].filter(Boolean);

	return stack(
		bq(`<b>✅ BUILD APK BERHASIL</b>`),
		bq(rows.join('\n')),
		note && bq(`⚠️ ${note}`),
		bq(
			`📲 <b>Cara pasang</b>\n` +
				`1. Buka file .apk yang dikirim bot\n` +
				`2. Izinkan <i>install dari sumber tidak dikenal</i> kalau diminta\n` +
				`3. Tekan Install, selesai`,
			{ expandable: true }
		),
		sig()
	);
}

// ───────────────────────── Telegram helpers ─────────────────────────

async function clearPrompt(ctx, s) {
	if (!s.prompt) return;
	await ctx.telegram
		.editMessageReplyMarkup(s.prompt.chatId, s.prompt.id, undefined, { inline_keyboard: [] })
		.catch(() => {});
	s.prompt = null;
}

/** Kirim kartu langkah (teks, atau foto icon + caption) dengan tombol Batal. Tombol di kartu lama dihapus. */
async function sendCard(ctx, s, card) {
	const extra = { reply_markup: keyboard([cancelRow(s.owner)]), ...replyExtra(ctx) };
	let sent;
	if (card.photo) {
		try {
			sent = await ctx.replyWithPhoto({ source: card.photo }, { caption: card.text, ...CAP, ...extra });
		} catch (e) {
			console.warn('[webtoapk] preview icon gagal, pakai teks:', e.message);
		}
	}
	if (!sent) sent = await ctx.reply(card.text, { ...TXT, ...extra });

	const old = s.prompt;
	s.prompt = { chatId: sent.chat.id, id: sent.message_id };
	if (old) {
		await ctx.telegram
			.editMessageReplyMarkup(old.chatId, old.id, undefined, { inline_keyboard: [] })
			.catch(() => {});
	}
}

async function safeEdit(ctx, ref, text, markup) {
	try {
		await ctx.telegram.editMessageText(ref.chatId, ref.id, undefined, text, { ...TXT, reply_markup: markup });
	} catch (e) {
		if (!/not modified/i.test(e.message || '')) console.warn('[webtoapk] edit pesan gagal:', e.message);
	}
}

/** Edit pesan hasil callback (bisa pesan teks atau foto) jadi `text` tanpa tombol. */
async function editFromCallback(ctx, text) {
	const msg = ctx.callbackQuery.message;
	try {
		if (msg.photo) {
			await ctx.telegram.editMessageCaption(msg.chat.id, msg.message_id, undefined, text, CAP);
		} else {
			await ctx.telegram.editMessageText(msg.chat.id, msg.message_id, undefined, text, TXT);
		}
	} catch (e) {
		if (!/not modified/i.test(e.message || '')) console.warn('[webtoapk] edit gagal:', e.message);
	}
}

async function downloadFile(ctx, fileId, maxBytes) {
	const link = await ctx.telegram.getFileLink(fileId);
	const res = await axios.get(link.href, {
		responseType: 'arraybuffer',
		timeout: 30_000,
		maxContentLength: maxBytes,
		maxBodyLength: maxBytes,
	});
	return Buffer.from(res.data);
}

function pickImage(m) {
	if (m.photo?.length) {
		const p = m.photo[m.photo.length - 1]; // resolusi terbesar
		return { id: p.file_id, size: p.file_size, mime: 'image/jpeg' };
	}
	const d = m.document;
	if (d?.mime_type?.startsWith('image/')) {
		return /^image\/(png|jpe?g|webp)$/i.test(d.mime_type)
			? { id: d.file_id, size: d.file_size, mime: d.mime_type }
			: { unsupported: true };
	}
	return null;
}

async function downloadApk(url) {
	const res = await axios.get(url, {
		responseType: 'arraybuffer',
		timeout: 120_000,
		maxContentLength: MAX_APK_BYTES,
		maxBodyLength: MAX_APK_BYTES,
		headers: { 'User-Agent': 'Mozilla/5.0' },
	});
	const buf = Buffer.from(res.data);
	if (buf.length < 4 || buf.subarray(0, 2).toString() !== 'PK') throw new Error('isi file bukan APK yang valid');
	return buf;
}

const apkFileName = (name) => `${String(name).replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'app'}.apk`;

// ───────────────────────── Alur sesi ─────────────────────────

async function startSession(ctx, argText = '') {
	const uid = ctx.from.id;
	const key = keyOf(ctx.chat.id, uid);
	const o = opt();

	const old = sessions.get(key);
	if (old?.step === 'building') {
		return ctx.reply(
			bq(`<b>⏳ MASIH DIPROSES</b>\nAPK sebelumnya masih dibuat, tunggu sebentar ya.`),
			{ ...TXT, ...replyExtra(ctx) }
		);
	}
	if (old) await clearPrompt(ctx, old);

	const s = { owner: uid, step: 'url', prompt: null, queue: null };
	sessions.set(key, s, o.ttl);

	if (argText) {
		const url = normalizeUrl(argText);
		if (!url) return sendCard(ctx, s, cardUrl(ctx, s, 'bad'));
		s.url = url;
		s.step = 'icon';
		return sendCard(ctx, s, cardIcon(ctx, s));
	}
	return sendCard(ctx, s, cardUrl(ctx, s));
}

async function cancelSession(ctx, s, key) {
	sessions.delete(key);
	await clearPrompt(ctx, s);
	await ctx.reply(cardCancelled(), { ...TXT, ...replyExtra(ctx) });
}

async function handleStep(ctx, s, key) {
	if (sessions.get(key) !== s) return; // sudah dibatalkan / selesai selagi antre
	const m = ctx.message;
	const text = (m.text || '').trim();
	const o = opt();

	// sisa foto dari album yang sama dengan icon yang sudah diterima
	if (m.media_group_id && m.media_group_id === s.groupId) return;

	if (/^(batal|cancel)$/i.test(text)) return cancelSession(ctx, s, key);

	if (s.step === 'building') {
		if (Date.now() - (s.busyAt || 0) > 15_000) {
			s.busyAt = Date.now();
			await ctx.reply(bq(`<b>⏳ Lagi dibuild</b>\nAPK-mu masih diproses, hasilnya dikirim otomatis.`), {
				...TXT,
				...replyExtra(ctx),
			});
		}
		return;
	}

	sessions.touch(key, o.ttl);

	if (s.step === 'url') {
		const url = text ? normalizeUrl(text) : null;
		if (!url) return sendCard(ctx, s, cardUrl(ctx, s, text ? 'bad' : 'notext'));
		s.url = url;
		s.step = 'icon';
		return sendCard(ctx, s, cardIcon(ctx, s));
	}

	if (s.step === 'icon') {
		const file = pickImage(m);
		if (!file) return sendCard(ctx, s, cardIcon(ctx, s, 'noimg'));
		if (file.unsupported) return sendCard(ctx, s, cardIcon(ctx, s, 'format'));
		if (file.size && file.size > o.maxIcon) return sendCard(ctx, s, cardIcon(ctx, s, 'big'));

		let buffer;
		try {
			buffer = await downloadFile(ctx, file.id, o.maxIcon);
		} catch (e) {
			console.warn('[webtoapk] download icon gagal:', e.message);
			return sendCard(ctx, s, cardIcon(ctx, s, /maxContentLength/i.test(e.message) ? 'big' : 'dl'));
		}
		s.icon = buffer;
		s.groupId = m.media_group_id;
		s.step = 'name';
		return sendCard(ctx, s, cardName(ctx, s));
	}

	if (s.step === 'name') {
		if (!text) return sendCard(ctx, s, cardName(ctx, s, 'notext'));
		const name = text.replace(/\s+/g, ' ');
		if (!name) return sendCard(ctx, s, cardName(ctx, s, 'empty'));
		if (Array.from(name).length > o.maxName) return sendCard(ctx, s, cardName(ctx, s, 'long'));

		s.name = name;
		await clearPrompt(ctx, s);
		// build jalan di belakang layar (gak di-await) supaya polling bot gak ketahan 1–2 menit
		runBuild(ctx, s, key).catch((e) => console.error('[webtoapk] runBuild:', e));
	}
}

async function runBuild(ctx, s, key, reuse) {
	s.step = 'building';
	sessions.touch(key, BUILD_SESSION_MS);
	const started = Date.now();

	let ref;
	if (reuse) {
		ref = reuse;
		await safeEdit(ctx, ref, cardProgress(s, 0, 0));
	} else {
		const sent = await ctx.reply(cardProgress(s, 0, 0), { ...TXT, ...replyExtra(ctx) });
		ref = { chatId: sent.chat.id, id: sent.message_id };
	}

	let stage = 0;
	let live = true;
	let editing = false;
	const render = async () => {
		if (!live || editing) return;
		editing = true;
		await safeEdit(ctx, ref, cardProgress(s, stage, Date.now() - started));
		editing = false;
	};
	const timer = setInterval(render, PROGRESS_EVERY_MS);

	try {
		const builder = new WebAppBuilder({ baseUrl: opt().baseUrl });
		const result = await builder.buildApk(s.icon, s.url, s.name);

		// unduh APK supaya bisa dikirim sebagai file (kalau gagal, tetap ada tombol link)
		stage = 1;
		await render();
		let apk = null;
		let note = null;
		try {
			apk = await downloadApk(result.fullDownloadUrl);
		} catch (e) {
			note = /maxContentLength/i.test(e.message)
				? 'File APK lebih dari 50 MB, melebihi batas kirim Telegram. Pakai tombol <b>Download Link</b>.'
				: `File APK tidak bisa dikirim langsung (${esc(truncate(e.message, 80))}). Pakai tombol <b>Download Link</b>.`;
			console.warn('[webtoapk] unduh APK gagal:', e.message);
		}

		stage = 2;
		await render();
		live = false;
		clearInterval(timer);

		await sendResult(ctx, s, result, apk, note);
		await ctx.telegram.deleteMessage(ref.chatId, ref.id).catch(() => {});
		sessions.delete(key);
	} catch (e) {
		live = false;
		clearInterval(timer);
		console.error('[webtoapk] build gagal:', e.message);
		s.step = 'failed';
		sessions.touch(key, opt().ttl);
		const markup = keyboard([
			[btn.success('🔁 Coba Lagi', `w2a:retry:${s.owner}`), btn.danger('✖️ Tutup', `w2a:cancel:${s.owner}`)],
		]);
		await safeEdit(ctx, ref, cardFail(s, e.message), markup);
	}
}

async function sendResult(ctx, s, r, apk, note) {
	const caption = cardResult(s, r, { apkSize: apk?.length, note });
	const markup = keyboard([
		[btn.url('⬇️ Download Link', r.fullDownloadUrl, 'success'), btn.url('🌐 Buka Website', s.url, 'primary')],
		[btn.cb('🔁 Buat APK Lagi', `w2a:new:${s.owner}`, 'primary')],
	]);

	// kartu hasil: icon + info + tombol
	try {
		await ctx.replyWithPhoto({ source: s.icon }, { caption, ...CAP, reply_markup: markup, ...replyExtra(ctx) });
	} catch (e) {
		console.warn('[webtoapk] kartu foto gagal, pakai teks:', e.message);
		await ctx.reply(caption, { ...TXT, reply_markup: markup, ...replyExtra(ctx) });
	}

	// file .apk
	if (apk) {
		const docCaption = stack(
			bq(`📱 <b>${esc(truncate(s.name, 40))}</b>  •  v${esc(r.versionName)}\n📦 ${fmtSize(apk.length)}`),
			sig()
		);
		try {
			await ctx.replyWithDocument(
				{ source: apk, filename: apkFileName(s.name) },
				{ caption: docCaption, ...CAP, ...replyExtra(ctx) }
			);
		} catch (e) {
			console.warn('[webtoapk] kirim APK gagal:', e.message);
			await ctx.reply(
				bq(`⚠️ <b>File APK gagal dikirim</b>\nPakai tombol <b>Download Link</b> di kartu hasil ya.`),
				TXT
			);
		}
	}
}

// ───────────────────────── Plugin ─────────────────────────

export default {
	command: ['webtoapk', 'web2apk'],
	description: 'Ubah website jadi aplikasi APK. Contoh: /webtoapk https://situskamu.com',
	category: 'tools',

	async run(ctx) {
		await startSession(ctx, ctx.text);
	},

	// Dipanggil router untuk pesan biasa (bukan command). true = pesan ini milik wizard.
	async onMessage(ctx) {
		const m = ctx.message;
		if (!m || !ctx.from || ctx.from.is_bot || !ctx.chat) return false;

		const key = keyOf(ctx.chat.id, ctx.from.id);
		const s = sessions.get(key);
		if (!s) return false;
		if (s.step === 'failed') return false; // nunggu tombol Coba Lagi / Tutup
		// di grup, jawaban harus berupa reply ke pesan bot (privacy mode Telegram juga begini)
		if (!isPrivate(ctx) && m.reply_to_message?.from?.id !== ctx.botInfo?.id) return false;

		await enqueue(s, () => handleStep(ctx, s, key));
		return true;
	},

	action: /^w2a:/,
	async onAction(ctx) {
		const [, act, uid] = ctx.callbackQuery.data.split(':');
		if (String(ctx.from.id) !== uid) {
			return ctx.answerCbQuery('Tombol ini bukan untukmu 🙅');
		}
		const key = keyOf(ctx.chat.id, uid);
		const s = sessions.get(key);

		if (act === 'cancel') {
			if (s?.step === 'building') return ctx.answerCbQuery('Lagi dibuild, tunggu sebentar ya ⏳');
			sessions.delete(key);
			await ctx.answerCbQuery('Dibatalkan');
			return editFromCallback(ctx, cardCancelled());
		}

		if (act === 'retry') {
			if (!s || s.step !== 'failed') {
				await ctx.answerCbQuery('Sesi sudah berakhir. Ketik /webtoapk untuk mulai lagi.', { show_alert: true });
				return editFromCallback(ctx, cardCancelled());
			}
			await ctx.answerCbQuery('🔁 Mengulang build…');
			const msg = ctx.callbackQuery.message;
			runBuild(ctx, s, key, { chatId: msg.chat.id, id: msg.message_id }).catch((e) =>
				console.error('[webtoapk] retry:', e)
			);
			return;
		}

		if (act === 'new') {
			await ctx.answerCbQuery('🆕 Sesi baru dimulai');
			return startSession(ctx);
		}

		return ctx.answerCbQuery();
	},
};

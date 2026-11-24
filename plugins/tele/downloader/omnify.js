// Scraper Omnify (omdown.site): downloader All-in-One (TikTok, Instagram, YouTube, dll).
//
// Situsnya memakai Next.js Server Action. Kita panggil action "resolveMediaAction" langsung
// lalu membaca jawabannya (format React Flight). Action ID bisa berganti kalau situsnya
// di-deploy ulang, jadi kalau jawabannya gagal dibaca, ID dicari ulang otomatis.

import axios from 'axios';

const BASE = 'https://www.omdown.site';
const KNOWN_ACTION_ID = '70fe8fea45b688241b80ac22216712ce589fb80dc7';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36';

let actionId = KNOWN_ACTION_ID;

// ───────────────────────── Cari Action ID terbaru ─────────────────────────
async function discoverActionId(lang) {
	const home = await axios.get(`${BASE}/${lang}`, { timeout: 20000, headers: { 'User-Agent': UA } });
	const html = String(home.data || '');
	const chunks = [...new Set(html.match(/static\/[^"' \\]+\.js/g) || [])];
	const re = /createServerReference\)?\("([0-9a-f]{20,})",[^)]*?"resolveMediaAction"\)/;
	const found = await Promise.all(
		chunks.map(async (c) => {
			try {
				const r = await axios.get(`${BASE}/_next/${c}`, { timeout: 20000, headers: { 'User-Agent': UA }, responseType: 'text', transformResponse: (d) => d });
				const m = String(r.data).match(re);
				return m ? m[1] : null;
			} catch {
				return null;
			}
		})
	);
	return found.find(Boolean) || null;
}

// ───────────────────────── Baca jawaban (React Flight) ─────────────────────────
function parseFlight(buf) {
	const rows = {};
	let i = 0;
	while (i < buf.length) {
		const colon = buf.indexOf(0x3a, i);
		if (colon < 0) break;
		const id = buf.toString('utf8', i, colon);
		const j = colon + 1;
		if (buf[j] === 0x54) {
			// baris teks: <id>:T<panjang hex>,<isi>
			const comma = buf.indexOf(0x2c, j);
			if (comma < 0) break;
			const len = parseInt(buf.toString('utf8', j + 1, comma), 16);
			rows[id] = { type: 'T', value: buf.toString('utf8', comma + 1, comma + 1 + len) };
			i = comma + 1 + len;
		} else {
			let nl = buf.indexOf(0x0a, j);
			if (nl < 0) nl = buf.length;
			rows[id] = { type: 'J', value: buf.toString('utf8', j, nl) };
			i = nl + 1;
		}
	}
	return rows;
}

function deref(node, rows) {
	if (typeof node === 'string') {
		if (node === '$undefined') return null;
		if (node.startsWith('$$')) return node.slice(1);
		const m = node.match(/^\$([0-9a-f]+)$/);
		if (m && rows[m[1]]?.type === 'T') {
			const v = rows[m[1]].value;
			return v.startsWith('/api/media/') ? BASE + v : v;
		}
		if (node.startsWith('/api/media/')) return BASE + node;
		return node;
	}
	if (Array.isArray(node)) return node.map((v) => deref(v, rows));
	if (node && typeof node === 'object') {
		const out = {};
		for (const [k, v] of Object.entries(node)) out[k] = deref(v, rows);
		return out;
	}
	return node;
}

function extractResult(rows) {
	for (const row of Object.values(rows)) {
		if (row.type !== 'J') continue;
		let j;
		try {
			j = JSON.parse(row.value);
		} catch {
			continue;
		}
		if (j && typeof j === 'object' && 'success' in j) return deref(j, rows);
	}
	return null;
}

async function callAction(id, url, lang) {
	const r = await axios.post(`${BASE}/${lang}`, JSON.stringify([url, lang]), {
		timeout: 45000,
		responseType: 'arraybuffer',
		validateStatus: () => true,
		transformResponse: (d) => d,
		headers: {
			'User-Agent': UA,
			'Next-Action': id,
			'Content-Type': 'text/plain;charset=UTF-8',
			Accept: 'text/x-component',
		},
	});
	return { status: r.status, rows: parseFlight(Buffer.from(r.data)) };
}

// ───────────────────────── Rapikan hasil ─────────────────────────
const safeName = (s) =>
	String(s || 'media')
		.replace(/[^\w\d-]/g, '_')
		.replace(/_+/g, '_')
		.replace(/^_|_$/g, '')
		.slice(0, 60) || 'media';

const authorName = (a) => (a && typeof a === 'object' ? a.nickname || a.name || a.username || a.uniqueId || '' : a || '');

/** 'video' | 'audio' | 'image' — dari `kind`, kalau tidak jelas dari ekstensi file. */
function mediaType(f) {
	if (['video', 'audio', 'image'].includes(f.kind)) return f.kind;
	const ext = String(f.ext || '').toLowerCase();
	if (/^(mp3|m4a|aac|ogg|opus|wav|flac)$/.test(ext)) return 'audio';
	if (/^(jpe?g|png|webp|gif|heic)$/.test(ext)) return 'image';
	return 'video';
}

/**
 * Ambil info + link unduhan dari sebuah URL.
 * Melempar Error (pesan siap tampil) kalau gagal.
 *
 * @returns {{platform, title, author, duration, thumbnail, sourceUrl, isCarousel, formats, allFormats}}
 *   formats    = pilihan terbaik (tanpa watermark, video diutamakan); allFormats = semuanya.
 *   tiap format: { id, label, kind, type, quality, ext, watermark, slideIndex, url, downloadUrl, jobKey, filename }
 */
export async function resolveMedia(url, { lang = 'id' } = {}) {
	url = String(url || '').trim();
	if (!/^https?:\/\//i.test(url)) throw new Error('URL harus diawali http:// atau https://');
	lang = lang === 'en' ? 'en' : 'id';

	let out = await callAction(actionId, url, lang);
	let result = out.status === 200 ? extractResult(out.rows) : null;

	if (!result) {
		// Action ID mungkin sudah basi → cari yang baru lalu coba sekali lagi
		const fresh = await discoverActionId(lang).catch(() => null);
		if (fresh && fresh !== actionId) {
			actionId = fresh;
			out = await callAction(actionId, url, lang);
			result = out.status === 200 ? extractResult(out.rows) : null;
		}
	}

	if (!result) throw new Error(`Gagal membaca jawaban omdown (HTTP ${out.status})`);
	if (!result.success) throw new Error(result.error || 'Tautan tidak didukung atau tidak valid');

	const d = result.data || {};
	const base = `omdown_${safeName(d.platform)}_${safeName(d.title)}`;

	const allFormats = (d.formats || []).map((f) => {
		const link = f.downloadUrl || null;
		const filename = `${base}${f.slideIndex != null ? '_' + f.slideIndex : ''}.${f.ext || 'mp4'}`;
		return {
			id: f.id,
			label: f.label,
			description: f.description,
			kind: f.kind,
			type: mediaType(f),
			quality: f.quality,
			ext: f.ext,
			watermark: !!f.hasWatermark,
			slideIndex: f.slideIndex ?? null,
			thumbnail: f.thumbnailUrl || null,
			url: link,
			downloadUrl: link ? `${link}${link.includes('?') ? '&' : '?'}download=1&filename=${encodeURIComponent(filename)}` : null,
			jobKey: f.jobKey || null,
			filename,
		};
	});

	// Pilihan terbaik: tanpa watermark, video diutamakan. Kalau semuanya ber-watermark, pakai apa adanya.
	const usable = allFormats.filter((f) => f.url);
	const clean = usable.filter((f) => !f.watermark);
	const videos = clean.filter((f) => f.kind === 'video');
	const formats = videos.length ? videos : clean.length ? clean : usable;

	return {
		platform: d.platform || '',
		title: d.title || '',
		author: authorName(d.author),
		duration: d.durationLabel || '',
		thumbnail: d.thumbnailUrl || null,
		sourceUrl: d.rawUrl || url,
		isCarousel: !!d.isCarousel,
		formats,
		allFormats,
	};
}

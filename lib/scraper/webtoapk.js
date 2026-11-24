// Web → APK builder (webappcreator.amethystlab.org).
// Port dari plugin WhatsApp `buildapp`, dengan beberapa perbaikan:
//  - nama package selalu valid (nama non-latin / diawali angka / kata kunci Java)
//  - link divalidasi & dirapikan (web.com -> https://web.com/)
//  - error server dijelaskan dengan bahasa manusia, ada timeout

import axios from 'axios';
import FormData from 'form-data';

export const DEFAULT_BASE_URL = 'https://webappcreator.amethystlab.org';

const JAVA_KEYWORDS = new Set(
	(
		'abstract assert boolean break byte case catch char class const continue default do double else enum ' +
		'extends final finally float for goto if implements import instanceof int interface long native new ' +
		'package private protected public return short static strictfp super switch synchronized this throw ' +
		'throws transient try void volatile while true false null'
	).split(' ')
);

/** "Toko Saya!" -> com.tokosaya.app  (selalu valid buat Android). */
export function generatePackageName(appName) {
	let id = String(appName || '')
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '')
		.slice(0, 24);
	if (!id) id = 'webapp' + Math.random().toString(36).slice(2, 8); // nama cuma emoji / huruf non-latin
	if (/^\d/.test(id) || JAVA_KEYWORDS.has(id)) id = 'app' + id; // segmen package gak boleh diawali angka / keyword
	return `com.${id}.app`;
}

/**
 * Ambil link valid dari teks bebas. Return URL lengkap (https://...) atau null.
 * "web.com" -> "https://web.com/"   |   "tolong https://x.com ya" -> "https://x.com/"
 */
export function normalizeUrl(input) {
	for (const token of String(input || '').trim().split(/\s+/)) {
		if (!token) continue;
		const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(token);
		try {
			const u = new URL(hasScheme ? token : `https://${token}`);
			if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
			// "a@b.com" / "mailto:a@b.com" / "user:pass@host" bukan link website (kalau dibiarkan, "a" dibaca sebagai user)
			if (u.username || u.password) continue;
			const host = u.hostname;
			const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
			// tanpa skema harus berbentuk domain sungguhan (ada TLD huruf), biar kata biasa gak lolos
			const looksDomain = /\.[a-z][a-z0-9-]+$/i.test(host);
			if (!looksDomain && !(hasScheme && isIp)) continue;
			return u.href;
		} catch {
			// bukan URL, coba token berikutnya
		}
	}
	return null;
}

function explain(e) {
	if (e.code === 'ERR_CANCELED') return 'Build dibatalkan.';
	if (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT') return 'Server pembuat APK terlalu lama merespons (timeout).';
	if (e.response) {
		const d = e.response.data;
		const msg = d && typeof d === 'object' ? d.error || d.message : null;
		return `Server membalas HTTP ${e.response.status}${msg ? `: ${msg}` : ''}`;
	}
	if (['ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN'].includes(e.code)) {
		return 'Tidak bisa terhubung ke server pembuat APK.';
	}
	return e.message || 'Terjadi kesalahan yang tidak dikenal.';
}

export class WebAppBuilder {
	constructor({ baseUrl = DEFAULT_BASE_URL, timeout = 5 * 60_000 } = {}) {
		this.baseUrl = String(baseUrl).replace(/\/+$/, '');
		this.timeout = timeout;
		this.headers = {
			'User-Agent': 'Mozilla/5.0',
			Accept: 'application/json, text/plain, */*',
			Origin: this.baseUrl,
			Referer: this.baseUrl + '/',
		};
	}

	generatePackageName(appName) {
		return generatePackageName(appName);
	}

	/**
	 * @param {Buffer} buffer      gambar icon
	 * @param {string} websiteUrl  link website
	 * @param {string} appName     nama aplikasi
	 * @returns {Promise<object>}  { success, downloadUrl, fullDownloadUrl, buildTime, packageName, versionName, ... }
	 */
	async buildApk(buffer, websiteUrl, appName, { versionName = '1.0.0', versionCode = 1, signal } = {}) {
		const packageName = this.generatePackageName(appName);

		const form = new FormData();
		form.append('websiteUrl', websiteUrl);
		form.append('appName', appName);
		form.append('icon', buffer, 'icon.png');
		form.append('packageName', packageName);
		form.append('versionName', versionName);
		form.append('versionCode', versionCode);

		let res;
		try {
			res = await axios.post(`${this.baseUrl}/api/build-apk`, form, {
				headers: { ...this.headers, ...form.getHeaders() },
				maxContentLength: Infinity,
				maxBodyLength: Infinity,
				timeout: this.timeout,
				signal,
			});
		} catch (e) {
			throw new Error(explain(e));
		}

		const data = res.data;
		if (!data || typeof data !== 'object') throw new Error('Respons server tidak dikenali.');
		if (!data.success) throw new Error(String(data.error || data.message || 'Server menolak permintaan build.'));
		if (!data.downloadUrl) throw new Error('Server tidak mengembalikan link download.');

		const fullDownloadUrl = /^https?:\/\//i.test(data.downloadUrl)
			? data.downloadUrl
			: this.baseUrl + (String(data.downloadUrl).startsWith('/') ? '' : '/') + data.downloadUrl;

		return { ...data, packageName, versionName, versionCode, fullDownloadUrl };
	}
}

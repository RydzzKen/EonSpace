// Remove background lewat Pixelcut (pixa.com).
// Versi awal membaca file dari path; sekarang bisa Buffer langsung (lebih cocok buat bot).

import fs from 'fs';

const API = 'https://api2.pixelcut.app/image/matte/v1';

/**
 * @param {Buffer|string} input  Buffer gambar, atau path file
 * @param {{ mime?: string, timeout?: number }} [opts]
 * @returns {Promise<Buffer>} PNG transparan
 */
async function pixa(input, { mime = 'image/jpeg', timeout = 60_000 } = {}) {
	const isBuffer = Buffer.isBuffer(input);
	const buffer = isBuffer ? input : fs.readFileSync(input);
	const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
	const filename = isBuffer ? `image.${ext}` : String(input).split('/').pop();

	const form = new FormData();
	form.append('image', new Blob([buffer], { type: mime }), filename);
	form.append('format', 'png');
	form.append('model', 'v1');

	const res = await fetch(API, {
		method: 'POST',
		headers: {
			'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
			'Accept': 'application/json, text/plain, */*',
			'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
			'x-locale': 'en',
			'x-client-version': 'web:pixa.com:4a5b0af2',
			'sec-ch-ua-mobile': '?1',
			'sec-ch-ua-platform': '"Android"',
			'origin': 'https://www.pixa.com',
			'sec-fetch-site': 'cross-site',
			'sec-fetch-mode': 'cors',
			'sec-fetch-dest': 'empty',
			'referer': 'https://www.pixa.com/',
			'accept-language': 'id-ID,id;q=0.9,en-AU;q=0.8,en;q=0.7,en-US;q=0.6',
		},
		body: form,
		signal: AbortSignal.timeout(timeout),
	});

	const out = Buffer.from(await res.arrayBuffer());
	const type = res.headers.get('content-type') || '';
	if (!res.ok || !type.startsWith('image/')) {
		let reason = `HTTP ${res.status}`;
		try {
			const j = JSON.parse(out.toString('utf8'));
			reason = j.error || j.message || reason;
		} catch {
			// bukan JSON
		}
		throw new Error(`Server remove background menolak: ${reason}`);
	}
	return out;
}

export { pixa };

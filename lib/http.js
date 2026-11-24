import axios from 'axios';

const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

export const http = axios.create({
	timeout: 20_000,
	headers: { 'User-Agent': UA, 'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8' },
});

export async function getBuffer(url, { timeout = 30_000, maxBytes = 20 * 1024 * 1024, headers } = {}) {
	const res = await http.get(url, { responseType: 'arraybuffer', timeout, maxContentLength: maxBytes, maxBodyLength: maxBytes, headers });
	return { buffer: Buffer.from(res.data), type: String(res.headers['content-type'] || '') };
}

export function httpError(e) {
	if (e.code === 'ECONNABORTED' || e.name === 'TimeoutError') return 'Server terlalu lama merespons.';
	if (e.response) return `Server membalas HTTP ${e.response.status}.`;
	if (e.code === 'ENOTFOUND' || e.code === 'ECONNREFUSED') return 'Tidak bisa terhubung ke server.';
	return e.message || String(e);
}

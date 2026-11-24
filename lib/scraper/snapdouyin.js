import fs from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const BASE = 'https://snapdouyin.app';
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

function calculateHash(url, salt) {
	return Buffer.from(url).toString('base64') + (url.length + 1000) + Buffer.from(salt).toString('base64');
}

function parseCookies(setCookieHeaders) {
	if (!setCookieHeaders) return '';
	return setCookieHeaders.map((c) => c.split(';')[0]).join('; ');
}

async function getSessionAndToken() {
	const res = await fetch(BASE + '/', { headers: { 'User-Agent': UA } });
	const html = await res.text();
	const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
	const cookie = parseCookies(setCookie);
	const match = html.match(/id="token"[^>]*value="([^"]+)"/);
	if (!match) throw new Error('Token tidak ditemukan di halaman');
	return { cookie, token: match[1] };
}

export async function getVideoData(videoUrl, retries = 2) {
	for (let attempt = 0; attempt <= retries; attempt++) {
		try {
			const { cookie: initialCookie, token } = await getSessionAndToken();
			const hash = calculateHash(videoUrl, 'aio-dl');

			const body = new URLSearchParams();
			body.append('url', videoUrl);
			body.append('token', token);
			body.append('hash', hash);

			const res = await fetch(BASE + '/wp-json/mx-downloader/video-data/', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded',
					Origin: BASE,
					Referer: BASE + '/',
					Cookie: initialCookie,
					'User-Agent': UA
				},
				body
			});

			if (!res.ok) throw new Error(`video-data gagal dengan status ${res.status}`);

			const newSetCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
			const newCookie = parseCookies(newSetCookie);
			const cookie = newCookie || initialCookie;

			const data = await res.json();
			if (data.error) throw new Error(data.error);
			data._cookie = cookie;
			return data;
		} catch (err) {
			if (attempt === retries) throw err;
		}
	}
}

export async function downloadMediaBuffer(mediaUrl, cookie) {
	const res = await fetch(mediaUrl + '&bandwidth_saving=1', {
		headers: {
			accept: '*/*',
			'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
			'sec-fetch-dest': 'empty',
			'sec-fetch-mode': 'cors',
			'sec-fetch-site': 'same-origin',
			Cookie: cookie,
			'User-Agent': UA
		},
		signal: AbortSignal.timeout(60000)
	});

	if (!res.ok) throw new Error(`download gagal dengan status ${res.status}`);
	const arrayBuffer = await res.arrayBuffer();
	return Buffer.from(arrayBuffer);
}

export async function snapDouyin(videoUrl) {
	const data = await getVideoData(videoUrl);
	if (!data.medias || !data.medias.length) {
		throw new Error('Tidak ada media yang ditemukan untuk video ini.');
	}

	const cookie = data._cookie;

	const audioMedia = data.medias.find((m) => m.extension === 'mp3' || m.audioAvailable === false || /audio/i.test(m.quality));

	const videoCandidates = data.medias.filter((m) => m.extension === 'mp4' || /video|hd|watermark|no-watermark/i.test(m.quality));

	let videoBuffer = null;
	let selectedVideoMeta = null;

	for (const vMedia of videoCandidates) {
		try {
			videoBuffer = await downloadMediaBuffer(vMedia.url, cookie);
			selectedVideoMeta = vMedia;
			if (videoBuffer && videoBuffer.length > 0) break;
		} catch (e) {
			console.warn('[SNAPDOUYIN VIDEO DOWNLOAD RETRY]', vMedia.quality, e.message);
		}
	}

	let audioBuffer = null;
	if (audioMedia) {
		try {
			audioBuffer = await downloadMediaBuffer(audioMedia.url, cookie);
		} catch (e) {
			console.warn('[SNAPDOUYIN AUDIO DOWNLOAD FAIL]', e.message);
		}
	}

	return {
		title: data.title || 'Douyin Video',
		thumbnail: data.thumbnail,
		duration: data.duration,
		source: data.source,
		video: videoBuffer,
		audio: audioBuffer,
		videoMeta: selectedVideoMeta,
		audioMeta: audioMedia
	};
}

export default snapDouyin;
import fetch from 'node-fetch';

const igexport = 'https://igexport.com';

export async function getBuffer(url) {
	const res = await fetch(url, {
		headers: {
			'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
			Referer: 'https://www.instagram.com/'
		}
	});

	if (!res.ok) {
		throw new Error(`Gagal mengunduh media (${res.status})`);
	}

	return Buffer.from(await res.arrayBuffer());
}

export async function getInstagram(url) {
	const isReel = /instagram\.com\/(?:reel|reels|tv)\//i.test(url);
	
	const endpoint = isReel
		? `${igexport}/api/ig-reels/?url=`
		: `${igexport}/api/ig-photo/?url=`;

	const response = await fetch(endpoint + encodeURIComponent(url), {
		headers: {
			'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
			Accept: 'application/json',
			Referer: `${igexport}/id/video-download/`
		}
	});

	if (!response.ok) {
		throw new Error(`API Instagram HTTP ${response.status}`);
	}

	const data = await response.json();

	if (!data || !data.ok) {
		throw new Error('Media Instagram tidak ditemukan.');
	}

	if (isReel) {
		const videoUrl = data.media && data.media.videoUrl;

		if (!videoUrl) {
			throw new Error('Video Instagram tidak ditemukan.');
		}

		return {
			type: 'reel',
			media: [{ type: 'video', url: videoUrl }]
		};
	}

	const items = ((data.media && data.media.items) || [])
		.filter(item => item && item.url)
		.slice(0, 10)
		.map(item => ({
			type: item.type === 'video' ? 'video' : 'image',
			url: item.url
		}));

	if (!items.length) {
		throw new Error('Media Instagram tidak ditemukan.');
	}

	return {
		type: 'post',
		media: items
	};
}

export default getInstagram;

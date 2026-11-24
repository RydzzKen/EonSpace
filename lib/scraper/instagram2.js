import axios from 'axios';
import FormData from 'form-data';
import * as cheerio from 'cheerio';

export const igdlHeaders = {
	'user-agent':
		'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36',
	accept: '*/*',
};

/**
 * Scraper tier 2: snapinsta.top
 */
export async function igdlPrimary(url) {
	try {
		const form = new FormData();
		form.append('url', url);
		form.append('action', 'post');

		const res = await axios.post('https://snapinsta.top/action.php', form, {
			headers: {
				...form.getHeaders(),
				origin: 'https://snapinsta.top',
				referer: 'https://snapinsta.top/',
				...igdlHeaders,
			},
			timeout: 15000,
		});

		const $ = cheerio.load(res.data);
		const downloads = [];
		$('.download-items__btn a').each((_, el) => {
			let path = $(el).attr('href');
			if (!path) return;
			if (!path.startsWith('http')) path = 'https://snapinsta.top' + path;
			downloads.push(path);
		});

		return downloads.length ? downloads : null;
	} catch {
		return null;
	}
}

/**
 * Scraper tier 3: saveig.app
 */
export async function igdlBackup(url) {
	try {
		const form = new FormData();
		form.append('url', url);
		form.append('host', 'instagram');

		const res = await axios.post('https://saveig.app/api/ajaxSearch', form, {
			headers: { ...form.getHeaders(), ...igdlHeaders },
			timeout: 15000,
		});

		if (!res.data || !res.data.html) return null;
		const $ = cheerio.load(res.data.html);
		const downloads = [];
		$('.download-items__btn a').each((_, el) => {
			const path = $(el).attr('href');
			if (path) downloads.push(path);
		});

		return downloads.length ? downloads : null;
	} catch {
		return null;
	}
}

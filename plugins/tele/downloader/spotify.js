import { bq, esc } from '../../../lib/tele/ui.js';

const ORIGIN = 'https://spotsaver.net';
const APP = `${ORIGIN}`;
const API = `${APP}/api`;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36';

async function fetchJson(url, options = {}) {
	let response;
	for (let attempt = 0; attempt < 3; attempt++) {
		try {
			response = await fetch(url, {
				signal: AbortSignal.timeout(options.timeout || 45000),
				method: options.method || 'GET',
				headers: {
					'user-agent': USER_AGENT,
					accept: 'application/json, text/plain, */*',
					referer: `${APP}/`,
					origin: APP,
					...(options.body ? { 'content-type': 'application/json' } : {}),
					...(options.headers || {}),
				},
				...(options.body ? { body: JSON.stringify(options.body) } : {}),
			});
			break;
		} catch (error) {
			if (attempt === 2) throw error;
			await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
		}
	}
	const text = await response.text();
	let body;
	try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
	if (!response.ok) {
		const error = new Error(body?.error || `HTTP ${response.status} for ${url}`);
		error.status = response.status;
		throw error;
	}
	return body;
}

function normalizeItem(it) {
	if (!it) return null;
	return {
		id: it.id || null,
		title: it.title || null,
		artist: it.artist || null,
		album: it.album || null,
		duration: it.duration ?? null,
		thumbnail: it.thumbnail || null,
		preview_url: it.previewUrl || null,
	};
}

async function spotSaver(opts = {}) {
	const params = new URLSearchParams();
	if (opts.url) params.set('url', opts.url);
	else if (opts.q) params.set('q', opts.q);
	else throw new Error('Butuh link Spotify atau kata kunci pencarian.');
	const data = await fetchJson(`${API}/spotify?${params.toString()}`);
	const items = (data.items || []).map(normalizeItem).filter(Boolean);
	return {
		type: data.type || (opts.url ? 'detail' : 'search'),
		items,
	};
}

function mmss(ms) {
	if (!ms) return '0:00';
	const s = Math.round(ms / 1000);
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default {
	command: ['spotify', 'spot', 'spoti', 'spotsaver'],
	description: 'Mencari atau mendownload preview lagu, album, dan playlist Spotify via spotsaver.net.',
	category: 'downloader',

	async run(ctx) {
		const text = ctx.message?.text || '';
		const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
		const args = text.split(/\s+/).slice(1);
		const queryOrUrl = (args.join(' ') || quotedText || '').trim();

		if (!queryOrUrl) {
			return ctx.reply(
				bq(
					`<b>🎵 SPOTIFY DOWNLOADER / SEARCH</b>\n\n` +
					`Silakan masukkan judul lagu atau link Spotify!\n\n` +
					`<b>Contoh Pencarian:</b>\n<code>/spotify JKT48 Heavy Rotation</code>\n\n` +
					`<b>Contoh Link:</b>\n<code>/spotify https://open.spotify.com/track/...</code>`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const statusMsg = await ctx.reply('⏳ <i>Sedang mengambil data dari Spotify...</i>', { parse_mode: 'HTML' });

		try {
			const isUrl = /open\.spotify\.com\//i.test(queryOrUrl);
			const result = isUrl ? await spotSaver({ url: queryOrUrl }) : await spotSaver({ q: queryOrUrl });

			if (!result.items || result.items.length === 0) {
				await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
				return ctx.reply(bq('❌ Tidak ditemukan lagu atau trek yang sesuai dari query tersebut.'), { parse_mode: 'HTML' });
			}

			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			// Ambil maksimal 5 item pertama jika berupa hasil pencarian / playlist besar agar tidak spam
			const tracks = result.items.slice(0, 5);

			for (const track of tracks) {
				const title = esc(track.title || 'Unknown Title');
				const artist = esc(track.artist || 'Unknown Artist');
				const album = esc(track.album || '-');
				const duration = track.duration ? mmss(track.duration * 1000) : '-';

				const caption = [
					'🎵 <b>SPOTIFY TRACK FOUND</b>',
					'',
					`👤 <b>Artis:</b> ${artist}`,
					`🎧 <b>Judul:</b> ${title}`,
					`💿 <b>Album:</b> ${album}`,
					`⏱️ <b>Durasi:</b> ${duration}`,
					track.preview_url ? `🔗 <a href="${track.preview_url}">Link Audio Preview</a>` : ''
				].filter(Boolean).join('\n');

				if (track.thumbnail) {
					try {
						if (track.preview_url) {
							// Kirim sebagai audio/voice preview lengkap dengan cover thumbnail jika ada
							await ctx.replyWithAudio(track.preview_url, {
								caption: bq(caption),
								parse_mode: 'HTML',
								title: track.title,
								performer: track.artist,
								thumb: { url: track.thumbnail }
							});
						} else {
							await ctx.replyWithPhoto(track.thumbnail, {
								caption: bq(caption),
								parse_mode: 'HTML'
							});
						}
					} catch {
						// Fallback jika kirim media gagal
						await ctx.reply(bq(caption), { parse_mode: 'HTML', disable_web_page_preview: true });
					}
				} else if (track.preview_url) {
					await ctx.replyWithAudio(track.preview_url, {
						caption: bq(caption),
						parse_mode: 'HTML',
						title: track.title,
						performer: track.artist
					});
				} else {
					await ctx.reply(bq(caption), { parse_mode: 'HTML', disable_web_page_preview: true });
				}
			}

			if (result.items.length > 5) {
				await ctx.reply(bq(`ℹ️ <i>Menampilkan 5 dari total ${result.items.length} trek yang ditemukan.</i>`), { parse_mode: 'HTML' });
			}

		} catch (err) {
			console.error('[Spotify Plugin Error]:', err);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Gagal mengambil data Spotify:</b>\n${esc(err.message || String(err))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};

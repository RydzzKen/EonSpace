import path from 'path';
import { bq, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['fetch', 'get', 'downloadurl'],
	description: 'Mengambil konten, data JSON, teks, atau file langsung dari URL.',
	category: 'internet',

	async run(ctx) {
		const text = ctx.message?.text || '';
		const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
		const args = text.split(/\s+/).slice(1);
		
		let targetUrl = (args.join(' ') || quotedText || '').trim();

		// Jika URL menyatu dengan teks lain, ekstrak menggunakan regex
		if (!/^https?:\/\//i.test(targetUrl)) {
			const matched = (text + ' ' + quotedText).match(/https?:\/\/\S+/i);
			targetUrl = matched ? matched[0] : '';
		}

		if (!targetUrl) {
			return ctx.reply(
				bq(
					`<b>🌐 URL FETCHER TOOL</b>\n\n` +
					`Silakan masukkan URL yang ingin di-fetch!\n\n` +
					`<b>Contoh:</b>\n<code>/fetch https://api.ipify.org?format=json</code>`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const statusMsg = await ctx.reply('⏳ <i>Sedang mengambil data dari URL...</i>', { parse_mode: 'HTML' });

		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 15000);

		let res;
		try {
			res = await fetch(targetUrl, {
				redirect: 'follow',
				headers: {
					'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
				},
				signal: controller.signal,
			});
			clearTimeout(timeout);
		} catch (e) {
			clearTimeout(timeout);
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
			return ctx.reply(bq(`❌ <b>Gagal fetch URL:</b>\n${esc(e.message)}`), { parse_mode: 'HTML' });
		}

		if (!res.ok) {
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
			return ctx.reply(bq(`❌ <b>HTTP Error:</b> Status ${res.status} (${res.statusText})`), { parse_mode: 'HTML' });
		}

		const type = (res.headers.get('content-type') || '').split(';')[0];
		const size = Number(res.headers.get('content-length') || 0);

		if (size > 200 * 1024 * 1024) {
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
			return ctx.reply(bq('❌ <b>File terlalu besar!</b> (Batas maksimal adalah 200MB)'), { parse_mode: 'HTML' });
		}

		const finalUrl = res.url || targetUrl;
		const urlObj = new URL(finalUrl);
		const filename = path.basename(urlObj.pathname) || 'file';

		const buffer = Buffer.from(await res.arrayBuffer());

		// Hapus pesan loading
		await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

		// 1. Jika tipe konten adalah Gambar
		if (type.startsWith('image/')) {
			return ctx.replyWithPhoto(
				{ source: buffer },
				{
					caption: bq(`🖼️ <b>Image Result</b>\n🔗 <b>URL:</b> ${esc(targetUrl)}`),
					parse_mode: 'HTML'
				}
			);
		}

		// 2. Jika tipe konten adalah JSON
		if (type === 'application/json') {
			try {
				const json = JSON.parse(buffer.toString());
				const pretty = JSON.stringify(json, null, 2);

				// Kirim preview JSON teks (dibatasi agar tidak melebihi batas Telegram)
				await ctx.reply(bq(`<pre>${esc(pretty.slice(0, 4000))}</pre>`), { parse_mode: 'HTML' });

				// Kirim file dokumen JSON lengkap
				return ctx.replyWithDocument(
					{ source: Buffer.from(pretty), filename: 'response.json' },
					{
						caption: bq(`📄 <b>JSON File Result</b>`),
						parse_mode: 'HTML'
					}
				);
			} catch {
				return ctx.reply(bq('❌ <b>Gagal memparsing format JSON</b> (Invalid JSON format)'), { parse_mode: 'HTML' });
			}
		}

		// 3. Jika tipe konten adalah Teks / HTML
		if (type.startsWith('text/')) {
			const txt = buffer.toString('utf8');

			// Kirim preview teks
			await ctx.reply(bq(`<pre>${esc(txt.slice(0, 4000))}</pre>`), { parse_mode: 'HTML' });

			const outName = type === 'text/html' ? 'file.html' : 'file.txt';
			return ctx.replyWithDocument(
				{ source: Buffer.from(txt), filename: outName },
				{
					caption: bq(`📄 <b>Text File Result (${outName})</b>`),
					parse_mode: 'HTML'
				}
			);
		}

		// 4. Default: Kirim sebagai dokumen/file biasa
		return ctx.replyWithDocument(
			{ source: buffer, filename: filename },
			{
				caption: bq(`📦 <b>File Downloaded:</b> ${esc(filename)}\n🔗 <b>URL:</b> ${esc(targetUrl)}`),
				parse_mode: 'HTML'
			}
		);
	}
};

import { bq, esc } from '../../../lib/tele/ui.js';

const ssweb = {
	_static: Object.freeze({
		baseUrl: 'https://www.screenshotmachine.com',
		baseHeaders: { 'content-encoding': 'zstd' },
		maxOutputLength: 200,
	}),
	pretyError(string) {
		if (!string) return '(empty message)';
		let message = '';
		try {
			message = JSON.stringify(string, null, 2);
		} catch {
			message = string;
		}
		return message.length >= this._static.maxOutputLength ? message.substring(0, this._static.maxOutputLength) + ' [trimmed]' : message;
	},
	async getCookie() {
		const r = await fetch(this._static.baseUrl, { headers: this._static.baseHeaders });
		if (!r.ok) throw Error(`${r.status} ${r.statusText} ${this.pretyError(await r.text())}`);
		const cookie =
			r.headers
				.get('set-cookie')
				?.split(',')
				.map((v) => v.split(';')[0])
				.join('; ') || '';
		if (!cookie) throw Error('gagal mendapatkan kuki');
		return { cookie };
	},
	async getBuffer(reqObj, cookie) {
		if (reqObj.status !== 'success') throw Error('status nya gak sukses');
		const { link } = reqObj;
		const r = await fetch(this._static.baseUrl + '/' + link, { headers: { cookie } });
		if (!r.ok) throw Error(`${r.status} ${r.statusText} ${this.pretyError(await r.text())}`);
		const ab = await r.arrayBuffer();
		return { buffer: Buffer.from(ab) };
	},
	async req(url, cookie) {
		const headers = {
			cookie,
			'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
			...this._static.baseHeaders,
		};
		const r = await fetch(this._static.baseUrl + '/capture.php', {
			headers,
			body: 'url=' + encodeURIComponent(url) + '&device=desktop&cacheLimit=0',
			method: 'POST',
		});
		if (!r.ok) throw Error(`${r.status} ${r.statusText} ${this.pretyError(await r.text())}`);
		const reqObj = await r.json();
		return { reqObj };
	},
	async capture(url) {
		if (!url) throw Error('param url gak boleh kosong');
		const { cookie } = await this.getCookie();
		const { reqObj } = await this.req(url, cookie);
		const { buffer } = await this.getBuffer(reqObj, cookie);
		return buffer;
	},
};

export default {
	command: ['ssweb', 'screenshot', 'webcapture'],
	description: 'Mengambil screenshot halaman web secara otomatis.',
	category: 'tools',

	async run(ctx) {
		const text = ctx.message?.text || '';
		const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
		const args = text.split(/\s+/).slice(1);
		const targetUrl = (args[0] || quotedText || '').trim();

		if (!targetUrl) {
			return ctx.reply(
				bq(
					`<b>🌐 SCREENSHOT WEB (SSWEB)</b>\n\n` +
					`Silakan masukkan URL web yang ingin di-screenshot!\n\n` +
					`<b>Contoh:</b>\n<code>/ssweb https://sfile.mobi</code>`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const statusMsg = await ctx.reply('⏳ <i>Sedang mengambil screenshot web...</i>', { parse_mode: 'HTML' });

		try {
			const buffer = await ssweb.capture(targetUrl);

			// Hapus pesan loading
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			// Kirim hasil screenshot sebagai foto
			await ctx.replyWithPhoto(
				{ source: buffer },
				{
					caption: bq(`📸 <b>Screenshot Web Berhasil!</b>\n🔗 <b>URL:</b> ${esc(targetUrl)}`),
					parse_mode: 'HTML',
					disable_web_page_preview: true
				}
			);
		} catch (e) {
			console.error('[SSWeb Plugin Error]:', e);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Gagal mengambil screenshot:</b>\n${esc(e.message || String(e))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};

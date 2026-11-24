import crypto from 'crypto';

function aesEncrypt(data, key) {
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
	const encrypted = Buffer.concat([cipher.update(data, 'utf-8'), cipher.final()]);
	const tag = cipher.getAuthTag();
	return {
		cipher: Buffer.concat([encrypted, tag]).toString('base64'),
		iv: iv.toString('base64'),
	};
}

function buildEncodedHtml(html) {
	const key1 = crypto.randomBytes(32);
	const key2 = crypto.randomBytes(32);

	const hash = crypto.createHash('sha256').update(html).digest('hex');
	const layer1 = aesEncrypt(html, key1);
	const layer2 = aesEncrypt(JSON.stringify(layer1), key2);

	// Catatan: ini cuma obfuscation (nyusahin orang baca source lewat "view source"),
	// BUKAN proteksi keamanan asli. Key ikut kekirim ke browser, jadi siapa pun yang
	// ngerti JS tetep bisa bongkar isinya kalau mau.
	return `
<!-- Encoded HTML -->
<script>
(async () => {
  try {
    const h = "${hash}";
    const iv2 = "${layer2.iv}";
    const c2 = "${layer2.cipher}";
    const key1 = Uint8Array.from("${key1.toString('hex')}".match(/.{1,2}/g).map(x => parseInt(x, 16)));
    const key2 = Uint8Array.from("${key2.toString('hex')}".match(/.{1,2}/g).map(x => parseInt(x, 16)));

    const iv2b = Uint8Array.from(atob(iv2), c => c.charCodeAt(0));
    const c2b = Uint8Array.from(atob(c2), c => c.charCodeAt(0));
    const key2Imp = await crypto.subtle.importKey("raw", key2, "AES-GCM", false, ["decrypt"]);
    const dec1 = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv2b }, key2Imp, c2b);
    const obj = JSON.parse(new TextDecoder().decode(dec1));

    const iv1 = Uint8Array.from(atob(obj.iv), c => c.charCodeAt(0));
    const c1 = Uint8Array.from(atob(obj.cipher), c => c.charCodeAt(0));
    const key1Imp = await crypto.subtle.importKey("raw", key1, "AES-GCM", false, ["decrypt"]);
    const dec2 = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv1 }, key1Imp, c1);

    const hashCheck = await crypto.subtle.digest("SHA-256", dec2);
    const hex = [...new Uint8Array(hashCheck)].map(b => b.toString(16).padStart(2, "0")).join("");
    if (hex !== h) throw new Error("Integrity check failed");

    document.open();
    document.write(new TextDecoder().decode(dec2));
    document.close();
  } catch (e) {
    document.body.innerHTML = "<h2 style='font-family:sans-serif;text-align:center'>Gagal memuat halaman</h2>";
    console.error(e);
  }
})();
<\/script>`.trim();
}

export default {
	command: ['enchtml', 'encweb'],
	description: 'Encode source HTML biar gak gampang dibaca (reply/kirim file .html)',
	category: 'encrypt',

	async run(ctx) {
		const doc = ctx.message.document || ctx.message.reply_to_message?.document;
		if (!doc) {
			return ctx.reply(`Kirim file *.html* dengan caption ${ctx.p}enchtml, atau reply file .html dengan ${ctx.p}enchtml`, {
				parse_mode: 'Markdown',
			});
		}
		if (!doc.file_name.endsWith('.html') && !doc.file_name.endsWith('.htm')) {
			return ctx.reply('❌ File harus berekstensi .html');
		}

		const wait = await ctx.reply('⏳ Sedang encode HTML...');

		try {
			const link = await ctx.telegram.getFileLink(doc.file_id);
			const res = await fetch(link.href);
			const html = await res.text();

			const encoded = buildEncodedHtml(html);
			const outName = doc.file_name.replace(/\.html?$/, '') + '-encoded.html';

			await ctx.replyWithDocument(
				{ source: Buffer.from(encoded), filename: outName },
				{ caption: '✅ HTML berhasil di-encode.' }
			);
			await ctx.deleteMessage(wait.message_id).catch(() => {});
		} catch (e) {
			console.error(e);
			await ctx.telegram
				.editMessageText(ctx.chat.id, wait.message_id, null, `❌ Gagal encode: ${e.message}`)
				.catch(() => ctx.reply(`❌ Gagal encode: ${e.message}`));
		}
	},
};

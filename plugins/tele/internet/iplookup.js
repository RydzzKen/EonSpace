import { http, httpError } from '../../../lib/http.js';
import { bq, esc } from '../../../lib/tele/ui.js';

const DNS_TYPES = ['A', 'AAAA', 'MX', 'NS', 'TXT'];

function normalizeDomain(input) {
	let value = String(input || '').trim().toLowerCase();
	value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
	value = value.split(/[/?#\s]/)[0];
	return value.replace(/\.+$/, '');
}

function vcardValue(entity, key) {
	const fields = entity?.vcardArray?.[1];
	if (!Array.isArray(fields)) return '';
	const field = fields.find((item) => item?.[0] === key);
	return field ? String(field[3] ?? '').trim() : '';
}

function eventDate(events, action) {
	const event = (events || []).find((item) => item?.eventAction === action);
	return event?.eventDate ? String(event.eventDate).slice(0, 10) : '';
}

async function fetchRdap(domain) {
	try {
		const res = await http.get(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
			timeout: 15_000,
			maxRedirects: 5,
			headers: { Accept: 'application/rdap+json, application/json' },
		});
		return res.data;
	} catch (error) {
		if (error.response?.status === 404) {
			throw new Error(`Domain "${domain}" tidak ditemukan (atau TLD tidak mendukung RDAP).`);
		}
		throw new Error(httpError(error));
	}
}

async function fetchDns(domain) {
	const entries = await Promise.all(
		DNS_TYPES.map(async (type) => {
			try {
				const res = await http.get('https://dns.google/resolve', {
					params: { name: domain, type },
					timeout: 12_000,
				});
				const answers = Array.isArray(res.data?.Answer) ? res.data.Answer : [];
				const values = answers.map((answer) => String(answer?.data ?? '')).filter(Boolean);
				const cleaned =
					type === 'TXT'
						? values.map((value) => value.replace(/^"(.*)"$/s, '$1').replace(/"\s+"/g, ''))
						: values;
				return [type, cleaned];
			} catch {
				return [type, []];
			}
		})
	);
	return Object.fromEntries(entries);
}

function formatLookup(domain, rdap, dns) {
	const registrar =
		(rdap.entities || []).find((entity) => (entity.roles || []).includes('registrar')) || {};
	const nameservers = (rdap.nameservers || [])
		.map((server) => server?.ldhName)
		.filter(Boolean);

	const lines = [
		'🌐 DOMAIN LOOKUP',
		'',
		`• Domain: ${esc(rdap.ldhName || domain.toUpperCase())}`,
	];

	if (Array.isArray(rdap.status) && rdap.status.length) {
		lines.push(`• Status: ${esc(rdap.status.join(', '))}`);
	}

	lines.push(
		'',
		'📅 Tanggal',
		`• Registrasi: ${esc(eventDate(rdap.events, 'registration') || '—')}`,
		`• Kedaluwarsa: ${esc(eventDate(rdap.events, 'expiration') || '—')}`,
		`• Update: ${esc(eventDate(rdap.events, 'last changed') || '—')}`,
		'',
		'🏢 Registrar',
		`• Nama: ${esc(vcardValue(registrar, 'fn') || '—')}`,
		`• Email: ${esc(vcardValue(registrar, 'email') || '—')}`,
		`• Telp: ${esc(vcardValue(registrar, 'tel') || '—')}`,
		'',
		'📡 Nameserver',
		...(nameservers.length ? nameservers.map((server) => `  ${esc(server)}`) : ['  —']),
		'',
		'🔎 DNS Record'
	);

	for (const type of DNS_TYPES) {
		const records = dns[type] || [];
		if (records.length) {
			lines.push(`• ${type}`);
			for (const record of records) lines.push(`  ${esc(record)}`);
		} else {
			lines.push(`• ${type}—`);
		}
	}

	return lines.join('\n');
}

export async function lookupDomain(input) {
	const domain = normalizeDomain(input);
	if (!domain || !domain.includes('.')) {
		throw new Error('Domain tidak valid. Contoh: /iplookup rydzz.my.id');
	}

	const [rdap, dns] = await Promise.all([fetchRdap(domain), fetchDns(domain)]);
	return formatLookup(domain, rdap, dns);
}

export default {
	command: ['iplookup', 'whois', 'domain'],
	description: 'Menampilkan informasi WHOIS/RDAP dan DNS record sebuah domain.',
	category: 'internet',

	async run(ctx) {
		const text = ctx.message?.text || '';
		const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
		const args = text.split(/\s+/).slice(1);
		const query = (args.join(' ') || quotedText || '').trim();

		if (!query) {
			return ctx.reply(
				bq(
					`<b>🌐 DOMAIN LOOKUP</b>\n\n` +
					`Silakan masukkan domain yang ingin dicari!\n\n` +
					`<b>Contoh:</b>\n<code>/iplookup rydzz.my.id</code>`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const statusMsg = await ctx.reply('⏳ <i>Sedang mencari informasi domain...</i>', { parse_mode: 'HTML' });

		try {
			const resultText = await lookupDomain(query);

			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			return ctx.reply(bq(resultText), {
				parse_mode: 'HTML',
				link_preview_options: { is_disabled: true },
			});
		} catch (err) {
			console.error('[IPLookup Error]:', err);
			await ctx.telegram
				.editMessageText(
					ctx.chat.id,
					statusMsg.message_id,
					null,
					bq(`❌ <b>Gagal melakukan lookup:</b>\n${esc(err.message || String(err))}`),
					{ parse_mode: 'HTML' }
				)
				.catch(() => {});
		}
	},
};

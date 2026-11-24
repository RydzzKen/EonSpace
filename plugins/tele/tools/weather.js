import config from '../../../config.js';
import { http, httpError } from '../../../lib/http.js';
import { TXT, notice, panel, stack, bq, esc } from '../../../lib/tele/ui.js';

function icon(desc = '') {
	const d = desc.toLowerCase();
	if (/petir|thunder/.test(d)) return '⛈️';
	if (/hujan|rain|shower|gerimis|drizzle/.test(d)) return '🌧️';
	if (/salju|snow|sleet/.test(d)) return '❄️';
	if (/kabut|fog|mist|haze/.test(d)) return '🌫️';
	if (/cerah berawan|berawan sebagian|partly/.test(d)) return '⛅';
	if (/berawan|cloud|overcast|mendung/.test(d)) return '☁️';
	if (/cerah|sunny|clear/.test(d)) return '☀️';
	return '🌤️';
}

const pick = (arr) => arr?.[0]?.value || '';
const WIND = { N: 'utara', NNE: 'utara-timur laut', NE: 'timur laut', ENE: 'timur-timur laut', E: 'timur', ESE: 'timur-tenggara', SE: 'tenggara', SSE: 'selatan-tenggara', S: 'selatan', SSW: 'selatan-barat daya', SW: 'barat daya', WSW: 'barat-barat daya', W: 'barat', WNW: 'barat-barat laut', NW: 'barat laut', NNW: 'utara-barat laut' };

export default {
	command: ['weather', 'cuaca'],
	description: 'Cek cuaca dan prakiraan 3 hari. Contoh: /cuaca Bandung',
	usage: '[nama kota]',
	category: 'tools',
	cooldown: 5,

	async run(ctx) {
		const city = (ctx.text || config.tools?.weatherDefaultCity || 'Jakarta').trim().slice(0, 80);
		try {
			const { data } = await http.get(`https://wttr.in/${encodeURIComponent(city)}`, { params: { format: 'j1', lang: 'id' } });
			const now = data?.current_condition?.[0];
			const area = data?.nearest_area?.[0];
			if (!now) throw new Error('Data cuaca tidak tersedia.');

			const desc = pick(now.lang_id) || pick(now.weatherDesc);
			const place = [pick(area?.areaName), pick(area?.region), pick(area?.country)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ') || city;
			const days = (data.weather || []).slice(0, 3).map((d) => {
				const noon = d.hourly?.[4];
				const dd = pick(noon?.lang_id) || pick(noon?.weatherDesc);
				return `${icon(dd)} <b>${esc(d.date.slice(5).split('-').reverse().join('/'))}</b> · ${d.mintempC}–${d.maxtempC}°C · ${esc(dd)}`;
			});

			await ctx.reply(
				stack(
					panel(icon(desc), `CUACA ${place}`.toUpperCase(), [
						['Kondisi', esc(desc)],
						['Suhu', `<b>${now.temp_C}°C</b> (terasa ${now.FeelsLikeC}°C)`],
						['Kelembapan', `${now.humidity}%`],
						['Angin', `${now.windspeedKmph} km/jam dari ${esc(WIND[now.winddir16Point] || now.winddir16Point)}`],
						['Tekanan', `${now.pressure} hPa`],
						['Jarak pandang', `${now.visibility} km`],
						['Indeks UV', esc(now.uvIndex)],
					]),
					days.length && bq(`<b>📅 Prakiraan</b>\n${days.join('\n')}`)
				),
				TXT
			);
		} catch (e) {
			const notFound = e.response?.status === 404 || /Unknown location/i.test(String(e.response?.data));
			await ctx.reply(notice('err', 'GAGAL MENGAMBIL CUACA', notFound ? `Kota <b>${esc(city)}</b> tidak ditemukan.` : esc(httpError(e))), TXT);
		}
	},
};

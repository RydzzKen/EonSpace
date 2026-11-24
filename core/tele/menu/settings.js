import path from 'path';
import config from '../../../config.js';
import { ROOT } from '../../../lib/files.js';

export { ROOT };

export const DEFAULT_BRACKETS = ['⌜', '⌟'];
const DEFAULT_QUOTES = ['Selamat datang!'];

export const resolveMedia = (file) => (file ? (path.isAbsolute(file) ? file : path.join(ROOT, file)) : null);
const pick = (...values) => values.find((v) => v !== undefined && v !== null);

function bracketsOf(value) {
	const [open, close] = Array.isArray(value) ? value : [];
	const ok = (s) => typeof s === 'string' && s.length > 0 && s.length <= 3 && !/[<>&\s]/.test(s);
	return ok(open) && ok(close) ? [open, close] : DEFAULT_BRACKETS;
}

export function menuSettings() {
	const m = config.menu || {};
	const quotes = pick(m.quotes, config.menuQuotes);
	const columns = Number(m.columns);
	const mode = String(pick(m.audioMode, 'audio')).toLowerCase();

	return {
		image: resolveMedia(pick(m.image, config.menuImage, 'media/menu.jpg')),
		imageOnPages: pick(m.imageOnPages, config.menuImageOnPages, true) !== false,
		audio: resolveMedia(pick(m.audio, 'media/menu.mp3')),
		audioMode: mode === 'voice' ? 'voice' : 'audio',
		rich: pick(m.rich, config.richMenu, true) !== false,
		brackets: bracketsOf(m.brackets),
		columns: Number.isFinite(columns) && columns >= 1 ? Math.min(Math.floor(columns), 3) : 2,
		popular: Math.max(0, Number(pick(m.popular, 6)) || 0),
		describeMax: Math.min(Math.max(Math.floor(Number(pick(m.describeMax, 50))) || 50, 20), 120),
		quotes: Array.isArray(quotes) && quotes.length ? quotes.map(String) : DEFAULT_QUOTES,
		styles: { ...config.menuButtonStyle, ...m.styles },
		labels: { ...config.menuCategories, ...m.labels },
	};
}

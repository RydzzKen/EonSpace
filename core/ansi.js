export const COLOR = !process.env.NO_COLOR && process.env.FORCE_COLOR !== '0';

const CSI = '\x1b[';

/** '#9b4fd6' -> [155, 79, 214] */
export function hex(code) {
	const n = parseInt(String(code).replace('#', ''), 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const paint = ([r, g, b], text) => (COLOR ? `${CSI}38;2;${r};${g};${b}m${text}${CSI}39m` : String(text));
export const onColor = ([r, g, b], text) => (COLOR ? `${CSI}48;2;${r};${g};${b}m${text}${CSI}49m` : String(text));
export const bold = (text) => (COLOR ? `${CSI}1m${text}${CSI}22m` : String(text));

export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

export const lighten = (rgb, k = 0.3) => mix(rgb, [255, 255, 255], k);
export const darken = (rgb, k = 0.4) => rgb.map((v) => Math.round(v * k));

export function makeGradient(stops) {
	return (t) => {
		const x = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
		const i = Math.min(Math.floor(x), stops.length - 2);
		return mix(stops[i], stops[i + 1], x - i);
	};
}

export function gradientText(text, grad) {
	const chars = [...String(text)];
	const last = Math.max(chars.length - 1, 1);
	return chars.map((ch, i) => (ch === ' ' ? ch : paint(grad(i / last), ch))).join('');
}

export const stripAnsi = (text) => String(text).replace(/\x1b\[[0-9;]*m/g, '');
export const visibleLength = (text) => [...stripAnsi(text)].length;
export const padVisible = (text, width) => text + ' '.repeat(Math.max(0, width - visibleLength(text)));

export const center = (text, width) => ' '.repeat(Math.max(0, Math.floor((width - visibleLength(text)) / 2))) + text;

export const spaced = (text) => [...String(text)].join(' ');

export const termWidth = () => process.stdout.columns || 0;

export function clipVisible(text, max) {
	if (visibleLength(text) <= max) return String(text);
	let out = '';
	let seen = 0;
	for (const part of String(text).split(/(\x1b\[[0-9;]*m)/)) {
		if (part.startsWith('\x1b[')) {
			out += part;
			continue;
		}
		const chars = [...part];
		const room = max - 1 - seen;
		if (room <= 0) break;
		out += chars.slice(0, room).join('');
		seen += Math.min(chars.length, room);
		if (chars.length > room) break;
	}
	return out + '…' + (COLOR ? `${CSI}0m` : '');
}

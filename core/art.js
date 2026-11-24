import { COLOR, paint, onColor } from './ansi.js';
import { SPRITE_COLORS } from './theme.js';

// Sprite anggur untuk banner EonSpace.
export const SPRITE_GRAPE = [
	'.............................',
	'.............................',
	'.........................k...',
	'........................kzk..',
	'...y...........tt........k...',
	'..yzy.gg......st.....gg......',
	'...y..ghhg....s....ghhg......',
	'.......ghhhg..s..ghhhg.......',
	'........ihhhhgsghhhhi........',
	'.........iiiiisiiiii.........',
	'.......bbc.bbcsbbc.bbc.......',
	'......babcbabcbabcbabcd...y..',
	'......bbccbbccbbccbbccd..yzy.',
	'..k...cccdcccdcccdcccdd...y..',
	'.kzk...ddbbcdbbcdbbcdd.......',
	'..k.....babcbabcbabcd........',
	'........bbccbbccbbccd........',
	'........cccdcccdcccdd........',
	'.........ddbbcdbbcdd.........',
	'..........babcbabcd.....k....',
	'.....y....bbccbbccd....kzk...',
	'....yzy...cccdcccdd.....k....',
	'.....y.....ddbbcdd...........',
	'............babcd............',
	'............bbccd............',
	'............cccdd............',
	'.............ddd.............',
	'.............................',
];

// Font blok gaya ANSI Shadow. Lebar tiap huruf dibuat konsisten per baris
// supaya WORDMARK tetap rapi saat diwarnai per karakter.
const FONT = {
	E: [
		'███████╗',
		'██╔════╝',
		'█████╗  ',
		'██╔══╝  ',
		'███████╗',
		'╚══════╝',
	],
	O: [
		' ██████╗ ',
		'██╔═══██╗',
		'██║   ██║',
		'██║   ██║',
		'╚██████╔╝',
		' ╚═════╝ ',
	],
	N: [
		'███╗   ██╗',
		'████╗  ██║',
		'██╔██╗ ██║',
		'██║╚██╗██║',
		'██║ ╚████║',
		'╚═╝  ╚═══╝',
	],
	S: [
		'███████╗',
		'██╔════╝',
		'███████╗',
		'╚════██║',
		'███████║',
		'╚══════╝',
	],
	P: [
		'██████╗ ',
		'██╔══██╗',
		'██████╔╝',
		'██╔═══╝ ',
		'██║     ',
		'╚═╝     ',
	],
	A: [
		' █████╗ ',
		'██╔══██╗',
		'███████║',
		'██╔══██║',
		'██║  ██║',
		'╚═╝  ╚═╝',
	],
	C: [
		' ██████╗',
		'██╔════╝',
		'██║     ',
		'██║     ',
		'╚██████╗',
		' ╚═════╝',
	],
};

export const WORDMARK_TEXT = 'EONSPACE';

export const WORDMARK = Array.from({ length: 6 }, (_, row) =>
	[...WORDMARK_TEXT].map((ch) => FONT[ch][row]).join(' ')
);

export const WORDMARK_WIDTH = Math.max(...WORDMARK.map((row) => row.length));

export const spriteWidth = (rows = SPRITE_GRAPE) => Math.max(...rows.map((row) => row.length));

export function renderSprite(rows = SPRITE_GRAPE, colors = SPRITE_COLORS) {
	const width = spriteWidth(rows);
	const out = [];
	for (let y = 0; y < rows.length; y += 2) {
		let line = '';
		for (let x = 0; x < width; x++) {
			const top = colors[rows[y]?.[x]] ?? null;
			const bottom = colors[rows[y + 1]?.[x]] ?? null;
			if (!top && !bottom) line += ' ';
			else if (!COLOR) line += top && bottom ? '█' : top ? '▀' : '▄';
			else if (top && bottom) line += top.join() === bottom.join() ? paint(top, '█') : onColor(bottom, paint(top, '▀'));
			else line += top ? paint(top, '▀') : paint(bottom, '▄');
		}
		out.push(line.replace(/ +$/, ''));
	}
	return out;
}

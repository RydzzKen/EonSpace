import { hex, makeGradient } from './ansi.js';

export const grape = {
	glow: hex('#f3e5ff'),
	light: hex('#c58af0'),
	base: hex('#9b4fd6'),
	dark: hex('#6f2bab'),
	deep: hex('#4a1a78'),
};

export const palette = {
	gold: hex('#f5c242'),
	text: hex('#cdd2da'),
	dim: hex('#6b7280'),
	yellow: hex('#e6c84a'),
	green: hex('#7bc96f'),
	red: hex('#f06262'),
	lilac: hex('#d8b4fe'),
	violet: grape.base,
	leaf: hex('#6cc24a'),
};

export const SPRITE_COLORS = {
	a: hex('#fff1ff'), b: hex('#d9a8f8'), c: hex('#a95de6'), d: hex('#7f3fc4'),
	g: hex('#a6e872'), h: hex('#5fc24a'), i: hex('#37963c'),
	s: hex('#e0a94a'), t: hex('#a8742f'),
	y: hex('#f7c948'), z: hex('#fff3c4'), k: hex('#d4a02e'),
};

export const nameGradient = makeGradient([hex('#f9a8d4'), hex('#e879f9'), hex('#a855f7'), hex('#7c3aed')]);

export const glowGradient = makeGradient([grape.light, hex('#e9b8ff'), palette.gold]);

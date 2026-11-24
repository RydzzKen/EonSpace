import { menuSettings } from './settings.js';

const NBSP = ' ';
export function tag(text) {
	const [open, close] = menuSettings().brackets;
	return `${open} ${text} ${close}`;
}

export function tagH(html) {
	const [open, close] = menuSettings().brackets;
	return `${open}${NBSP}${html}${NBSP}${close}`;
}

export const tagsH = (items) => items.map(tagH).join(' ');

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };

export function visibleLength(html) {
	const plain = String(html ?? '')
		.replace(/<[^>]*>/g, '')
		.replace(/&(?:lt|gt|quot|amp);/g, (e) => ENTITIES[e]);
	return Array.from(plain).length;
}

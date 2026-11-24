export const LANGS = {
	id: 'Indonesia', en: 'Inggris', ja: 'Jepang', ko: 'Korea', 'zh-cn': 'Mandarin (Sederhana)', 'zh-tw': 'Mandarin (Tradisional)',
	ar: 'Arab', es: 'Spanyol', fr: 'Prancis', de: 'Jerman', pt: 'Portugis', ru: 'Rusia', hi: 'Hindi', th: 'Thai', vi: 'Vietnam',
	ms: 'Melayu', tr: 'Turki', it: 'Italia', nl: 'Belanda', pl: 'Polandia', uk: 'Ukraina', sv: 'Swedia', fa: 'Persia', he: 'Ibrani',
	bn: 'Bengali', ur: 'Urdu', sw: 'Swahili', tl: 'Filipina', jv: 'Jawa', su: 'Sunda', el: 'Yunani', cs: 'Ceko', ro: 'Rumania',
	hu: 'Hungaria', da: 'Denmark', fi: 'Finlandia', no: 'Norwegia', ta: 'Tamil', ne: 'Nepal', my: 'Myanmar', km: 'Khmer', la: 'Latin',
};

export function langCode(word) {
	const w = String(word || '').toLowerCase();
	const alias = { jp: 'ja', cn: 'zh-cn', kr: 'ko', in: 'id', iw: 'he', zh: 'zh-cn' };
	const code = alias[w] || w;
	return LANGS[code] ? code : null;
}

export const googleLang = (code) => (code === 'zh-cn' ? 'zh-CN' : code === 'zh-tw' ? 'zh-TW' : code);

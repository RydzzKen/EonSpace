const FUNCS = {
	sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan,
	asin: Math.asin, acos: Math.acos, atan: Math.atan, exp: Math.exp, ln: Math.log, log: Math.log10, log2: Math.log2,
	round: Math.round, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, pow: Math.pow,
};
const CONSTS = { pi: Math.PI, e: Math.E };

function tokenize(src) {
	const tokens = [];
	const re = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?|\.\d+)|([a-z][a-z0-9]*)|(.))/gi;
	let m;
	while ((m = re.exec(src)) && m[0] !== '') {
		if (m[1] !== undefined) tokens.push({ t: 'num', v: Number(m[1]) });
		else if (m[2] !== undefined) tokens.push({ t: 'id', v: m[2].toLowerCase() });
		else if (m[3] !== undefined && m[3].trim()) tokens.push({ t: 'op', v: m[3] });
	}
	return tokens;
}

export function evaluate(input) {
	const src = String(input).replace(/×/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^').replace(/\bx\b/gi, '*');
	if (!src.trim()) throw new Error('Ekspresi kosong.');
	if (src.length > 200) throw new Error('Ekspresi terlalu panjang.');

	const tokens = tokenize(src);
	let pos = 0;
	const peek = () => tokens[pos];
	const eat = (v) => (peek()?.t === 'op' && peek().v === v ? (pos++, true) : false);

	function expr() {
		let left = term();
		for (;;) {
			if (eat('+')) left += term();
			else if (eat('-')) left -= term();
			else return left;
		}
	}
	function term() {
		let left = unary();
		for (;;) {
			if (eat('*')) left *= unary();
			else if (eat('/')) {
				const d = unary();
				if (d === 0) throw new Error('Tidak bisa membagi dengan nol.');
				left /= d;
			} else if (eat('%')) {
				const d = unary();
				if (d === 0) throw new Error('Tidak bisa modulo nol.');
				left %= d;
			} else if (peek() && (peek().t === 'num' || peek().t === 'id' || (peek().t === 'op' && peek().v === '('))) {
				left *= unary(); // perkalian tersirat: 2(3+1), 2pi
			} else return left;
		}
	}
	function unary() {
		if (eat('-')) return -unary();
		if (eat('+')) return unary();
		return power();
	}
	function power() {
		const base = primary();
		return eat('^') ? Math.pow(base, unary()) : base; // pangkat kanan-ke-kiri, -2^2 = -4
	}
	function primary() {
		const tk = tokens[pos++];
		if (!tk) throw new Error('Ekspresi belum lengkap.');
		if (tk.t === 'num') return tk.v;
		if (tk.t === 'op' && tk.v === '(') {
			const v = expr();
			if (!eat(')')) throw new Error('Kurung belum ditutup.');
			return v;
		}
		if (tk.t === 'id') {
			if (tk.v in FUNCS && peek()?.t === 'op' && peek().v === '(') {
				pos++;
				const args = [];
				if (!eat(')')) {
					do args.push(expr());
					while (eat(',') || eat(';'));
					if (!eat(')')) throw new Error('Kurung belum ditutup.');
				}
				return FUNCS[tk.v](...args);
			}
			if (tk.v in CONSTS) return CONSTS[tk.v];
			throw new Error(`"${tk.v}" tidak dikenal.`);
		}
		throw new Error(`Karakter "${tk.v}" tidak valid.`);
	}

	const result = expr();
	if (pos < tokens.length) throw new Error(`Karakter "${tokens[pos].v}" tidak valid.`);
	if (!Number.isFinite(result)) throw new Error('Hasil tidak valid atau terlalu besar.');
	return result;
}

/** Rapikan angka: bulatkan noise floating point, pakai notasi ilmiah untuk angka ekstrem. */
export function formatNumber(n) {
	if (Number.isInteger(n) && Math.abs(n) < 1e15) return n.toLocaleString('id-ID');
	const abs = Math.abs(n);
	if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) return n.toExponential(8).replace(/\.?0+e/, 'e');
	return Number(n.toPrecision(12)).toLocaleString('id-ID', { maximumFractionDigits: 10 });
}

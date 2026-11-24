import crypto from 'crypto';
import readline from 'readline';
import config from '../config.js';
import { paint } from './ansi.js';
import { palette as c } from './theme.js';

const MAX_TRIES = 3;
const WRONG_DELAY_MS = 1500;

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function askHidden(prompt) {
	return new Promise((resolve) => {
		const { stdin, stdout } = process;
		let buf = '';
		stdout.write(prompt);
		stdin.setRawMode(true);
		stdin.setEncoding('utf8');
		stdin.resume();

		const finish = (value) => {
			stdin.off('data', onData);
			stdin.setRawMode(false);
			stdin.pause();
			stdout.write('\n');
			resolve(value);
		};
		const onData = (chunk) => {
			if (chunk.startsWith('\x1b')) return;
			for (const ch of chunk) {
				if (ch === '\r' || ch === '\n') return finish(buf);
				if (ch === '\u0003' || ch === '\u0004') {
					stdout.write('\n');
					process.exit(130);
				}
				if (ch === '\u007f' || ch === '\b') {
					if (buf) {
						buf = buf.slice(0, -1);
						stdout.write('\b \b');
					}
				} else if (ch >= ' ') {
					buf += ch;
					stdout.write('*');
				}
			}
		};
		stdin.on('data', onData);
	});
}

function createLineReader() {
	const rl = readline.createInterface({ input: process.stdin, terminal: false });
	const queue = [];
	let waiting = null;
	let closed = false;

	rl.on('line', (line) => {
		if (waiting) {
			const resolve = waiting;
			waiting = null;
			resolve(line);
		} else queue.push(line);
	});
	rl.on('close', () => {
		closed = true;
		if (waiting) waiting(null);
		waiting = null;
	});

	return {
		next: () => {
			if (queue.length) return Promise.resolve(queue.shift());
			if (closed) return Promise.resolve(null);
			return new Promise((resolve) => (waiting = resolve));
		},
		close: () => rl.close(),
	};
}

const ok = (text) => console.log('  ' + paint(c.green, `✅ ${text}`));
const bad = (text) => console.log('  ' + paint(c.red, `❌ ${text}`));

export async function unlock() {
	if (process.env.NO_LOCK === '1') {
		console.log('  ' + paint(c.yellow, '⚠️  Kunci password dilewati (NO_LOCK=1).') + '\n');
		return;
	}

	const secret = String(config.startup?.password ?? '').trim();
	if (!secret) {
		console.log('  ' + paint(c.yellow, '⚠️  Kunci password nonaktif (startup.password di config.js kosong).') + '\n');
		return;
	}

	const fromEnv = String(
		process.env.BOT_PASSWORD ?? process.env.PASSWORD ?? process.env.EONSPACE_PASSWORD ?? ''
	).trim();
	if (fromEnv) {
		if (same(fromEnv, secret)) {
			ok('Password benar. Menyalakan bot...\n');
			return;
		}
		bad('Password environment tidak cocok, masukkan password manual.');
	}

	const interactive = Boolean(process.stdin.isTTY);
	const reader = interactive ? null : createLineReader();
	const prompt = '  ' + paint(c.lilac, '🔐 Masukkan password panel: ');

	if (interactive) console.log('  ' + paint(c.text, '🔐 Panel terkunci. Masukkan password lalu tekan Enter.'));
	else console.log('  ' + paint(c.text, '🔐 Panel terkunci. Ketik password di kolom command, lalu kirim.'));

	for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
		let answer;
		if (interactive) answer = await askHidden(prompt);
		else answer = await reader.next();

		if (answer === null) {
			bad('Input ditutup sebelum password dimasukkan. Bot tidak dijalankan.');
			console.log('  ' + paint(c.dim, 'Tip: jalankan di terminal, atau isi BOT_PASSWORD.') + '\n');
			process.exit(1);
		}

		if (same(answer.trim(), secret)) {
			reader?.close();
			ok('Password benar. Menyalakan bot...\n');
			return;
		}

		if (attempt < MAX_TRIES) {
			bad(`Password salah (${attempt}/${MAX_TRIES}). Coba lagi.`);
			await sleep(WRONG_DELAY_MS);
		}
	}

	bad(`Password salah ${MAX_TRIES} kali. Bot tidak dijalankan.\n`);
	process.exit(1);
}

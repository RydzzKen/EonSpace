import config from '../../config.js';

export class TgError extends Error {
	constructor(method, body) {
		super(`${method}: ${body?.description || 'unknown error'}`);
		this.name = 'TgError';
		this.method = method;
		this.code = body?.error_code;
		this.description = body?.description || '';
		this.parameters = body?.parameters;
	}
}

const apiRootOf = (ctx) =>
	String(ctx.telegram?.options?.apiRoot || 'https://api.telegram.org').replace(/\/+$/, '');
const tokenOf = (ctx) => ctx.telegram?.token || config.token;

export async function callApi(ctx, method, params = {}, files = {}) {
	const url = `${apiRootOf(ctx)}/bot${tokenOf(ctx)}/${method}`;
	const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null));

	let init;
	if (Object.keys(files).length) {
		const form = new FormData();
		for (const [key, value] of Object.entries(clean)) {
			form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
		}
		for (const [field, file] of Object.entries(files)) {
			form.append(field, new Blob([file.buffer], { type: file.mime }), file.filename);
		}
		init = { method: 'POST', body: form };
	} else {
		init = {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(clean),
		};
	}

	const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
	const body = await res.json().catch(() => null);
	if (!body?.ok) throw new TgError(method, body || { error_code: res.status, description: `HTTP ${res.status}` });
	return body.result;
}

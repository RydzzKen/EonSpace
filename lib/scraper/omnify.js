import fetch from 'node-fetch';

const API_BASE = 'https://api-aio.omnifylabs.sbs';

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Origin': 'https://aio.omnifylabs.sbs',
  'Referer': 'https://aio.omnifylabs.sbs/',
  'Content-Type': 'application/json',
  'Accept': 'application/json'
};

function normalizeUrl(url) {
  if (!url || typeof url !== 'string') return '';
  let clean = url.trim();
  if (clean.startsWith('http://') && !clean.includes('localhost') && !clean.includes('127.0.0.1')) {
    clean = clean.replace(/^http:\/\//i, 'https://');
  }
  return clean;
}

function sanitizeData(data) {
  if (!data) return data;
  if (typeof data === 'string') return normalizeUrl(data);
  if (Array.isArray(data)) return data.map(item => sanitizeData(item));
  if (typeof data === 'object') {
    const result = {};
    for (const key of Object.keys(data)) {
      result[key] = sanitizeData(data[key]);
    }
    return result;
  }
  return data;
}

export async function resolveMedia(mediaUrl, options = {}) {
  const targetUrl = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';
  if (!targetUrl) throw new Error('URL media tidak boleh kosong.');

  const payload = { url: targetUrl };
  if (options.password && typeof options.password === 'string') {
    payload.password = options.password.trim();
  }

  const response = await fetch(`${API_BASE}/api/v1/media/resolve`, {
    method: 'POST',
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(payload)
  });

  const json = await response.json().catch(() => null);

  if (!response.ok || json?.status === 'error') {
    const msg = json?.message || `HTTP error dari Omnify AIO! Status: ${response.status}`;
    throw new Error(msg);
  }

  const rawData = json?.data || {};
  const cleanedData = sanitizeData(rawData);

  return {
    status: true,
    platform: json?.platform || cleanedData?.platform || 'unknown',
    data: cleanedData
  };
}

export default resolveMedia;

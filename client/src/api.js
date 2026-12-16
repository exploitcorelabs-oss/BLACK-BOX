/** Small fetch wrapper. Throws an Error carrying status and the JSON body on failure. */
export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch('/api' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    const err = new Error('Cannot reach the game server. Check your connection.');
    err.status = 0;
    throw err;
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    const err = new Error((isJson && data.error) || 'Request failed (' + res.status + ').');
    err.status = res.status;
    err.data = isJson ? data : null;
    throw err;
  }
  return data;
}

export function loadJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be disabled; the server still holds progress */
  }
}

const pad = (n) => (n < 10 ? '0' : '') + n;

export function clock(ms) {
  const total = Math.floor(Math.abs(ms) / 1000);
  return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
}

export function duration(ms) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return (h ? h + ' h ' : '') + m + ' min ' + s + ' s';
}

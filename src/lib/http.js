// Shared HTTP helper: fetch with a User-Agent, timeout, and JSON/HTML detection.
// Every platform uses this so network behavior stays consistent.

export const USER_AGENT =
  "viral-radar/0.1 (daily content radar; contact: starcoach2024@gmail.com)";

export async function fetchText(url, { headers = {}, timeout = 15000, ...rest } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, ...headers },
      signal: ctrl.signal,
      ...rest,
    });
    const text = await res.text();
    return { res, text };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJSON(url, { headers = {}, ...rest } = {}) {
  const { res, text } = await fetchText(url, {
    headers: { Accept: "application/json", ...headers },
    ...rest,
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} from ${url}`);
    err.status = res.status;
    err.bodyPreview = text.slice(0, 120);
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error(`Response was not JSON from ${url}`);
    err.bodyPreview = text.slice(0, 120);
    throw err;
  }
}

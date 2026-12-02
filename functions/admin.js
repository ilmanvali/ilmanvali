const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return new Uint8Array(buf);
}
async function tokenOK(given, secret) {
  if (!secret || typeof given !== 'string' || !given) return false;
  const a = await sha256(given), b = await sha256(secret);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function onRequestGet({ request, env }) {
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    'Referrer-Policy': 'no-referrer'
  };
  const url = new URL(request.url);
  if (!(await tokenOK(url.searchParams.get('token'), env.ADMIN_TOKEN))) {
    return new Response('Not found', { status: 404, headers: { ...headers, 'Content-Type': 'text/plain' } });
  }
  const { results } = await env.DB
    .prepare('SELECT at, name, email, message FROM messages ORDER BY id DESC LIMIT 200').all();
  const v = await env.DB.prepare('SELECT n FROM counter WHERE id = 1').first();
  const rows = (results || []).map(m =>
    `<article><b>${esc(m.name)}</b> &lt;${esc(m.email)}&gt;<br><small>${esc(m.at)}</small><p>${esc(m.message)}</p></article>`
  ).join('') || '<p>No messages yet.</p>';
  const html = `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Admin</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:24px auto;padding:0 16px;line-height:1.6}article{border:1px solid #8884;border-radius:10px;padding:12px 16px;margin:12px 0}p{white-space:pre-wrap;overflow-wrap:anywhere}</style>
<h1>Messages (${(results || []).length}) · Visits: ${v ? v.n : 0}</h1>${rows}`;
  return new Response(html, { headers });
}

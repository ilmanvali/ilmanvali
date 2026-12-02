const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clean = (s, max) =>
  String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost({ request, env }) {
  try {
    const raw = await request.text();
    if (raw.length > 10_000) return json({ error: 'too_large' }, 413);
    let b;
    try { b = JSON.parse(raw); } catch { return json({ error: 'invalid' }, 400); }
    if (!b || typeof b !== 'object') return json({ error: 'invalid' }, 400);

    if (b.website) return json({ ok: true });

    const name = clean(b.name, 80);
    const email = clean(b.email, 120);
    const message = clean(b.message, 1500);
    if (name.length < 2 || !EMAIL_RE.test(email) || message.length < 5) {
      return json({ error: 'invalid' }, 400);
    }

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const ipHash = await sha256(ip + '|' + (env.ADMIN_TOKEN || 'salt'));
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const recent = await env.DB
      .prepare('SELECT COUNT(*) AS c FROM messages WHERE ip_hash = ? AND at > ?')
      .bind(ipHash, since).first();
    if (recent && recent.c >= 5) return json({ error: 'too_many_requests' }, 429);

    await env.DB
      .prepare('INSERT INTO messages (at, name, email, message, ip_hash) VALUES (?, ?, ?, ?, ?)')
      .bind(new Date().toISOString(), name, email, message, ipHash).run();

    await env.DB
      .prepare('DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT 500)')
      .run();

    return json({ ok: true });
  } catch (e) {
    return json({ error: 'server' }, 500);
  }
}

export async function onRequest() {
  return json({ error: 'method' }, 405);
         }

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

export async function onRequest({ request, env }) {
  try {
    if (request.method === 'POST') {
      const r = await env.DB.prepare('UPDATE counter SET n = n + 1 WHERE id = 1 RETURNING n').first();
      return json({ visits: r ? r.n : 0 });
    }
    if (request.method === 'GET') {
      const r = await env.DB.prepare('SELECT n FROM counter WHERE id = 1').first();
      return json({ visits: r ? r.n : 0 });
    }
    return json({ error: 'method' }, 405);
  } catch (e) {
    return json({ error: 'server' }, 500);
  }
        }

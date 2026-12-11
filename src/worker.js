function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // A API é executada no Worker; o restante é servido como arquivo estático.
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return json({
        ok: true,
        configured: Boolean(env.TALKMI_BACKEND_URL && env.TALKMI_TOKEN)
      });
    }

    if (url.pathname === '/api/validate' && request.method === 'POST') {
      // Aceita apenas chamadas originadas do próprio site, quando Origin estiver presente.
      const origin = request.headers.get('Origin');
      if (origin) {
        try {
          if (new URL(origin).host !== url.host) return json({ error: 'Origem não autorizada.' }, 403);
        } catch {
          return json({ error: 'Cabeçalho Origin inválido.' }, 403);
        }
      }

      const backend = String(env.TALKMI_BACKEND_URL || 'https://api.omniagil.com.br').replace(/\/$/, '');
      const token = env.TALKMI_TOKEN;
      if (!token) return json({ error: 'Serviço de validação não configurado. Entre em contato com o suporte da Selere.' }, 503);

      let body;
      try { body = await request.json(); }
      catch { return json({ error: 'Corpo da requisição deve ser JSON válido.' }, 400); }

      const number = String(body?.number || '').replace(/\D/g, '');
      if (!/^\d{10,15}$/.test(number)) {
        return json({ error: 'Número inválido para consulta. Informe DDI + DDD + telefone, somente números.' }, 400);
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const upstream = await fetch(`${backend}/api/isValid`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ number }),
          signal: controller.signal
        });
        const raw = await upstream.text();
        let data;
        try { data = raw ? JSON.parse(raw) : {}; }
        catch { data = { raw }; }
        return json({ upstreamOk: upstream.ok, upstreamStatus: upstream.status, requestedNumber: number, data }, upstream.ok ? 200 : 502);
      } catch (error) {
        return json({ error: error?.name === 'AbortError' ? 'A consulta excedeu o tempo limite. Tente novamente mais tarde.' : 'Não foi possível concluir a consulta. Tente novamente mais tarde.' }, 502);
      } finally {
        clearTimeout(timeout);
      }
    }

    if (url.pathname.startsWith('/api/')) return json({ error: 'Endpoint não encontrado.' }, 404);
    return env.ASSETS.fetch(request);
  }
};

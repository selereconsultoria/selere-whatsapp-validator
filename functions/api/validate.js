export async function onRequestPost({ request, env }) {
  const backend = String(env.TALKMI_BACKEND_URL || 'https://api.omniagil.com.br').replace(/\/$/, '');
  const token = env.TALKMI_TOKEN;

  if (!token) {
    return Response.json({ error: 'Serviço de validação não configurado. Entre em contato com o suporte da Selere.' }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Corpo da requisição deve ser JSON válido.' }, { status: 400 });
  }

  const number = String(body?.number || '').replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(number)) {
    return Response.json({ error: 'Número inválido para consulta. Informe DDI + DDD + telefone, somente números.' }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const upstream = await fetch(`${backend}/api/isValid`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ number }),
      signal: controller.signal
    });

    const raw = await upstream.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; }
    catch { data = { raw }; }

    return Response.json({
      upstreamOk: upstream.ok,
      upstreamStatus: upstream.status,
      requestedNumber: number,
      data
    }, { status: upstream.ok ? 200 : 502 });
  } catch (error) {
    const message = error?.name === 'AbortError'
      ? 'A consulta excedeu o tempo limite. Tente novamente mais tarde.'
      : 'Não foi possível concluir a consulta. Tente novamente mais tarde.';
    return Response.json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timeout);
  }
}

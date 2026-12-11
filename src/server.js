import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const backend = (process.env.TALKMI_BACKEND_URL || '').replace(/\/$/, '');
const token = process.env.TALKMI_TOKEN || '';

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.ALLOWED_ORIGIN || true }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 90, standardHeaders: true, legacyHeaders: false }));
app.use(express.static(path.join(__dirname, '../public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, configured: Boolean(backend && token) });
});

app.post('/api/validate', async (req, res) => {
  if (!backend || !token) {
    return res.status(503).json({ error: 'Integração TalkMi não configurada. Configure TALKMI_BACKEND_URL e TALKMI_TOKEN no servidor.' });
  }

  const number = String(req.body?.number || '').replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(number)) {
    return res.status(400).json({ error: 'Número inválido para consulta. Informe DDI + DDD + telefone, somente números.' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${backend}/api/isValid`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ number }),
      signal: controller.signal
    });

    const rawText = await response.text();
    let data;
    try { data = rawText ? JSON.parse(rawText) : {}; }
    catch { data = { raw: rawText }; }

    // A documentação TalkMi descreve o endpoint, mas não fixa o schema da resposta.
    // Repassamos o retorno ao navegador para classificação conservadora e auditoria.
    return res.status(response.ok ? 200 : 502).json({
      upstreamOk: response.ok,
      upstreamStatus: response.status,
      requestedNumber: number,
      data
    });
  } catch (error) {
    const message = error.name === 'AbortError' ? 'Tempo limite excedido na comunicação com a TalkMi.' : 'Falha de comunicação com a TalkMi.';
    return res.status(502).json({ error: message });
  } finally {
    clearTimeout(timeout);
  }
});

app.listen(port, () => console.log(`Selere WhatsApp Validator disponível na porta ${port}`));

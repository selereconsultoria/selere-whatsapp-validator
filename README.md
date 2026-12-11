# Selere WhatsApp Validator — Cloudflare Workers
Agora vai parte 2!
Aplicação web para importar contatos em CSV/Excel, validar em lote pela API TalkMi, acompanhar indicadores e exportar CSV.

## Arquitetura desta versão

Esta edição é preparada para **Cloudflare Workers com Static Assets e um Worker script**. Ela corrige o cenário em que o projeto foi criado como Worker somente de arquivos estáticos: o arquivo `wrangler.jsonc` declara `src/worker.js` como código executável e `public/` como assets. As rotas `/api/*` são encaminhadas ao Worker; os demais caminhos são servidos como arquivos estáticos.

## API TalkMi / OmniAgil

- URL-base: `https://api.omniagil.com.br`
- Endpoint: `POST https://api.omniagil.com.br/api/isValid`
- Autenticação: `Authorization: Bearer {TOKEN}`
- JSON: `{"number":"5511999999999"}`

A opção **Ignorar Validação de Contatos?** deve estar como **Não**, e a conexão apropriada deve estar marcada como padrão.

## Configurar no Cloudflare

1. Baixe/descompacte este projeto e publique-o por meio de GitHub + Workers Builds ou Wrangler CLI. Não basta enviar apenas a pasta `public`; o deploy precisa incluir `wrangler.jsonc` e `src/worker.js`.
2. O `wrangler.jsonc` configura `src/worker.js` como Worker e `public/` como arquivos estáticos.
3. Após o primeiro deploy, abra **Workers & Pages → selere-whatsapp-validator → Settings → Variables and Secrets**.
4. Adicione `TALKMI_BACKEND_URL` como variável de texto com valor `https://api.omniagil.com.br`.
5. Adicione `TALKMI_TOKEN` com tipo **Secret** e informe o token recém-gerado. Não use o token que foi compartilhado em conversa; gere um novo antes de produção.
6. Salve e faça Deploy para aplicar as configurações.

## Deploy com Wrangler CLI (alternativa)

Requer Node.js 18+ e uma sessão Cloudflare autorizada.

```bash
npm install --save-dev wrangler
npx wrangler login
npx wrangler deploy
npx wrangler secret put TALKMI_TOKEN
```

Quando solicitado, cole o token novo no terminal. Não o coloque no arquivo `wrangler.jsonc`, `.env`, HTML, JavaScript público ou repositório.

A variável não secreta `TALKMI_BACKEND_URL` pode ser cadastrada no painel do Worker ou adicionada em `vars` no `wrangler.jsonc`.

## Teste

- `GET https://SEU-DOMINIO/api/health` deve retornar `configured: true` depois que as duas variáveis estiverem disponíveis.
- Faça uma chamada `POST /api/validate` com `{"number":"5511999999999"}`.
- A resposta inclui `upstreamStatus` e `data`, permitindo conferir o JSON real da TalkMi. A classificação de válido/inválido deve ser ajustada ao schema efetivamente retornado pela conta.

## Segurança e operação

- O token é lido exclusivamente pelo Worker, nunca enviado ao navegador.
- O frontend chama `/api/validate` no mesmo domínio.
- Antes de liberar para uso comercial, proteja a ferramenta com Cloudflare Access, configure limites de requisição e teste com poucos números.
- Não confunda validade técnica de uma conta WhatsApp com autorização (opt-in) para receber mensagens. Respeite LGPD e políticas da Meta.
- Como o backend OmniAgil é compartilhado com a Agil, confirme que a credencial/token usado é autorizado para essa integração e que o volume de consultas não afeta a operação.

## Importação e tratamento

- CSV e Excel (primeira aba).
- Preserva dados de empresa, CNPJ, nome e telefone original quando presentes.
- Remove duplicados pelo telefone normalizado.
- Telefones brasileiros com 10 ou 11 dígitos recebem DDI 55 automaticamente.
- Consultas sequenciais nesta versão para reduzir risco de sobrecarga.
- Exportação CSV.

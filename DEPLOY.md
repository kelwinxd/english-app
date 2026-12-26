# Deploy

Monorepo npm workspaces: `apps/api` (back), `apps/web` (front), `apps/worker`.

## Estado atual (protótipo)

- **Front (apps/web):** Vercel. Persistência 100% no `localStorage` (flashcards/SRS,
  progresso). Nada disso depende do back.
- **Back (apps/api):** Express. O estado de servidor são as **conversas do chat** e
  as **tentativas de missão**, atrás das interfaces de `apps/api/src/persistence`:
  com `DATABASE_URL` vão para o Postgres; sem ela ficam **em memória** (somem ao
  reiniciar).
- **Banco:** Postgres do Supabase, só como banco (a API acessa via Prisma).

## Railway — publicar a API (`apps/api`)

**Passo obrigatório:** Service → Settings → **Root Directory = `apps/api`**.
Sem isso a Railway builda pela raiz do repo, não acha o `start` (o
`package.json` da raiz não tem) e falha com _"No start command detected"_.

O build usa um **Dockerfile** (`apps/api/Dockerfile`) — determinístico, sem
depender do auto-detect (Railpack/Nixpacks). O `apps/api/railway.json` já
aponta o builder para o Dockerfile e o healthcheck:

- Builder: `DOCKERFILE` (`apps/api/Dockerfile`).
- O Dockerfile roda `npm install` + `npm run build` (`prisma generate` + `tsc`)
  e sobe com `node dist/index.js`.
- Healthcheck: `GET /health`.

`apps/api/package.json` é autocontido (não depende de outros pacotes do
workspace), então instala/builda isolado na subpasta sem problema.

> Alternativa sem Dockerfile: builder Nixpacks/Railpack com Build Command
> `npm install && npm run build` e Start Command `npm run start` — mas exige o
> Root Directory em `apps/api`. O Dockerfile evita esse atrito.

### Variáveis de ambiente (Railway → Variables)

| Variável         | Obrigatória | Observação                                                        |
| ---------------- | ----------- | ----------------------------------------------------------------- |
| `PORT`           | automática  | A Railway injeta; a API faz bind em `0.0.0.0:$PORT`.              |
| `WEB_ORIGIN`     | sim         | URL do front na Vercel (ex.: `https://english-app-j7vn.vercel.app`). CORS. |
| `OPENAI_API_KEY` | sim         | Sem ela, as rotas de chat/TTS/sugestão respondem 503.             |
| `CHAT_MAX_TURNS` | não         | Teto de trocas por conversa (default 20).                         |
| `NODE_ENV`       | recomendado | `production`.                                                     |
| `DATABASE_URL`   | recomendado | Postgres do Supabase (ver abaixo). Sem ela, tudo fica em memória.  |

### Limites das rotas de IA

`apps/api/src/lib/aiGuard.ts` barra abuso antes de chamar a OpenAI. Tudo opcional:

| Variável                | Padrão | O que limita                                             |
| ----------------------- | ------ | -------------------------------------------------------- |
| `AI_DAILY_BUDGET_USD`   | 2      | Gasto estimado por dia, somando todos os usuários.       |
| `AI_DEVICE_DAILY_CHAT`  | 60     | Falas de conversa por aparelho, por dia.                 |
| `AI_DEVICE_DAILY_OTHER` | 150    | Jogos, sugestões, voz avulsa e avaliação, por aparelho.  |
| `AI_IP_DAILY`           | 600    | Pedidos de IA por IP, por dia.                           |
| `AI_IP_PER_MINUTE`      | 40     | Pedidos de IA por IP, por minuto.                        |

- Os contadores ficam em memória: zeram ao reiniciar e valem por réplica (use uma só).
- O gasto é **estimado**. Configure também um limite mensal no painel da OpenAI.
- `NODE_ENV=production` é necessário: é o que faz a API ler o IP real (`X-Real-IP`).
  Se o log mostrar "limite diário por IP" com pouco uso, a Railway pode estar
  mandando o IP dela; aumente `AI_IP_DAILY` e `AI_IP_PER_MINUTE`.

### Modelos da OpenAI

| Uso                   | Modelo                  | Onde trocar                              |
| --------------------- | ----------------------- | ---------------------------------------- |
| Voz dos personagens   | `gpt-realtime-2.1-mini` | `apps/api/src/services/voice.ts`         |
| Respostas e correções | `gpt-6-luna`            | `CHAT_MODEL`, em `services/openaiClient.ts` |
| Transcrição           | `gpt-transcribe`        | `apps/api/src/services/transcribe.ts`    |

A voz usa WebSocket e tem limite de tokens por minuto na OpenAI. No limite medido
em dez/2026 (200 mil), cabem perto de 90 frases por minuto, somando todos os usuários.

### Front (Vercel) apontando para a API

No projeto da Vercel, setar `VITE_API_URL` para a URL pública da API na Railway
(ex.: `https://englishapp-api.up.railway.app`) e redeploy.

## Banco (Supabase)

1. Crie o projeto no Supabase, na região mais próxima da do serviço no Railway.
2. Em **Connect**, copie a string do **Session pooler** (porta `5432`). A conexão
   direta usa só IPv6, e a do *Transaction pooler* (`6543`) não serve para as
   migrations.
3. Troque `[YOUR-PASSWORD]` pela senha do banco. Se ela tiver símbolos (`@`, `#`,
   `/`…), use a versão codificada para URL (`@` vira `%40`).
4. Acrescente `?connection_limit=5` ao final e salve como `DATABASE_URL` no Railway.

As migrations rodam sozinhas quando o container sobe (`CMD` do Dockerfile). Se
falharem, ele não sobe e a versão anterior continua no ar. Para conferir a conexão:
`GET /health/db`.

**Tabela nova:** gere a migration com `npm run prisma:migrate -w @englishapp/api`
(com `DATABASE_URL` apontando para um banco **local**, nunca o de produção) e inclua
nela `ALTER TABLE "..." ENABLE ROW LEVEL SECURITY;`. Sem isso, a API pública do
Supabase pode expor a tabela.

O plano grátis do Supabase pausa o projeto após cerca de uma semana sem uso; é só
reativar no painel.

Próximo passo natural: levar para o banco o que hoje está no `localStorage` (SRS e
progresso), o que depende de ter login.

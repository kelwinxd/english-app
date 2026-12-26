# Bikuda (English App)

App de inglês instalável (PWA), em fase de protótipo. Planejamento e escopo em [PLANEJAMENTO.md](./PLANEJAMENTO.md); publicação em [DEPLOY.md](./DEPLOY.md).

## O que já existe

- **Aprender**: lições com quiz, separadas em tempos verbais e gramática.
- **Jogar**: Balão da Gramática, Palavras por Tema e Imagem → Palavra.
- **Conversar**: chat por áudio ou texto com personagens e correção gramatical opcional. Inclui **Treinar ocasiões**: lanchonete, bar, entrevista e trabalho, com personagens 3D que falam e gesticulam, em chat ou chamada, no modo livre ou com missões (faculdade em breve).
- **Flashcards**: suas palavras com revisão espaçada (FSRS) e sugestão de tradução e exemplo por IA.

Ainda não há login, banco em uso, fila de áudio nem pagamento. Flashcards e progresso ficam no `localStorage` do navegador; o histórico do chat fica na memória da API e some ao reiniciar.

## Estrutura

Monorepo com npm workspaces.

```
apps/
  api/      Node 20+ + Express + TypeScript + Zod + OpenAI (Prisma preparado)  → Railway
  web/      Vite + React + TypeScript + Tailwind + PWA                         → Vercel
  worker/   stub da futura fila de áudio (BullMQ); ainda não faz nada
```

## Setup local

Requer Node 20 ou superior.

```bash
# na raiz
npm install
npm run prisma:generate   # gera o client; não precisa de banco
```

Crie o `.env` da API a partir do exemplo:

```bash
cp .env.example apps/api/.env
```

Depois, em `apps/api/.env`, descomente `OPENAI_API_KEY` e preencha com a sua chave.

- **`PORT=4545`** já vem no exemplo e deve ser mantida: o proxy do Vite aponta para essa porta, mas o padrão da API é 3333.
- **`OPENAI_API_KEY`** alimenta o chat, os desafios e as sugestões. Sem ela a API sobe, mas essas rotas respondem 503. Para rodar sem chave, deixe a linha comentada.
- **Não deixe variáveis vazias.** `DATABASE_URL=` ou `OPENAI_API_KEY=` sem valor impedem a API de subir. Mantenha comentadas as que não for usar.

O front não precisa de `.env` em desenvolvimento.

Suba os dois em terminais separados:

```bash
npm run dev:api     # http://localhost:4545/health
npm run dev:web     # http://localhost:5280
```

O front chama a API pelo proxy do Vite (`/api/*` → `http://127.0.0.1:4545`), então nenhuma chave vai para o navegador.

## Scripts (na raiz)

| Comando                   | O que faz                                  |
| ------------------------- | ------------------------------------------ |
| `npm run dev:api`         | API em modo watch                          |
| `npm run dev:web`         | Front em modo dev                          |
| `npm run dev:worker`      | Worker (stub)                              |
| `npm run build`           | Checa os tipos e builda todos os apps      |
| `npm run prisma:generate` | Gera o client do Prisma                    |
| `npm run prisma:migrate`  | Cria e aplica migrations (exige Postgres)  |

## Banco

Os models de conversa já estão em `apps/api/prisma/schema.prisma`, mas não há migrations e a API ainda não usa o banco, mesmo com `DATABASE_URL` definida. Os próximos passos estão em [DEPLOY.md](./DEPLOY.md#quando-o-banco-entrar-futuro).

## Deploy

- **Front (Vercel)**: root `apps/web`, com `VITE_API_URL` apontando para a URL pública da API.
- **API (Railway)**: Root Directory `apps/api`, build pelo Dockerfile, health check em `GET /health`.

Variáveis e passo a passo em [DEPLOY.md](./DEPLOY.md). **Nunca** commite `.env` nem coloque segredos em variáveis `VITE_`.

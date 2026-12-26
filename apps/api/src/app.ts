import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './env.js';
import { aiGuard } from './lib/aiGuard.js';
import { healthRouter } from './routes/health.js';
import { chatRouter } from './routes/chat.js';
import { gameRouter } from './routes/game.js';
import { srsRouter } from './routes/srs.js';
import { missionsRouter, scenariosRouter } from './routes/missions.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.WEB_ORIGIN, credentials: true }));
  app.use(aiGuard); // antes de ler o corpo: pedido barrado não custa nada
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({ name: 'englishapp-api', ok: true });
  });

  app.use('/health', healthRouter);
  app.use('/chat', chatRouter);
  app.use('/game', gameRouter);
  app.use('/srs', srsRouter);
  app.use('/scenarios', scenariosRouter);
  app.use('/missions', missionsRouter);

  // 404
  app.use((_req, res) => {
    res.status(404).json({ status: 'error', message: 'Not Found' });
  });

  // Erros não tratados nas rotas (ex.: banco fora do ar). O detalhe fica no log.
  const onError: ErrorRequestHandler = (err, _req, res, next) => {
    console.error('[api] erro na rota:', err);
    if (res.headersSent) return next(err);
    const status = typeof err?.status === 'number' && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: status < 500 ? 'Pedido inválido.' : 'Algo deu errado no servidor. Tente de novo.' });
  };
  app.use(onError);

  return app;
}

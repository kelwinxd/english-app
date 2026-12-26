import type { RequestHandler } from 'express';

/**
 * O Express 4 não captura erro de handler async: sem isto, uma falha do banco
 * derrubaria a API inteira. Aqui ela vai para o middleware de erro (app.ts).
 */
export const safe =
  (handler: RequestHandler): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };

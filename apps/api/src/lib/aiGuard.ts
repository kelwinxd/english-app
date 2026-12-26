import { Router, type Request, type RequestHandler } from 'express';
import { env } from '../env.js';
import { countToday, spentToday, usedToday } from './usage.js';

// ---------------------------------------------------------------------------
// Porteiro das rotas que gastam OpenAI. Roda ANTES das rotas (e do upload).
// Rota nova que chame a OpenAI precisa entrar na lista do fim deste arquivo.
//
// O id do aparelho é criado pelo front e pode ser trocado por quem quiser
// abusar; por isso existem também o limite por IP e o teto de gasto do dia.
// ---------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 60 s de voz ficam em torno de 1 MB
const MINUTE_MS = 60_000;

/** IP do cliente. Em produção vem do proxy da Railway, que sobrescreve o X-Real-IP. */
function clientIp(req: Request): string {
  const real = env.NODE_ENV === 'production' ? req.get('x-real-ip')?.trim() : undefined;
  const ip = (real || req.socket.remoteAddress || 'desconhecido').replace(/^::ffff:/, '');
  if (!ip.includes(':')) return ip;
  // IPv6: uma conexão recebe o bloco /64 inteiro, então conta o bloco.
  const [head = '', tail] = ip.split('::');
  const groups = head ? head.split(':') : [];
  if (tail !== undefined) while (groups.length < 4) groups.push('0');
  return groups.slice(0, 4).join(':');
}

let windowStart = 0;
const perMinute = new Map<string, number>();

function tooFast(ip: string): boolean {
  const now = Date.now();
  if (now - windowStart >= MINUTE_MS) {
    windowStart = now;
    perMinute.clear();
  }
  const n = (perMinute.get(ip) ?? 0) + 1;
  perMinute.set(ip, n);
  return n > env.AI_IP_PER_MINUTE;
}

type Kind = 'chat' | 'other';

function limit(kind: Kind): RequestHandler {
  return (req, res, next) => {
    const ip = clientIp(req);
    if (tooFast(ip)) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({ error: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.' });
    }

    if (req.is('multipart/form-data')) {
      const size = Number(req.get('content-length'));
      if (!size) return res.status(411).json({ error: 'Envio sem tamanho informado.' });
      if (size > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'Áudio grande demais. Grave até 60 segundos.' });
    }

    if (spentToday() >= env.AI_DAILY_BUDGET_USD) {
      console.warn('[aiGuard] teto de gasto do dia atingido');
      return res.status(503).json({ error: 'O limite de uso do app foi atingido hoje. Volte amanhã!' });
    }

    const ipKey = `ip:${ip}`;
    if (usedToday(ipKey) >= env.AI_IP_DAILY) {
      console.warn('[aiGuard] limite diário por IP atingido');
      return res.status(429).json({ error: 'O limite diário desta rede foi atingido. Volte amanhã!' });
    }

    // Sem id válido (ex.: versão antiga do front em cache), o IP faz o papel do aparelho.
    const sent = req.get('x-device-id') ?? '';
    const device = UUID.test(sent) ? sent.toLowerCase() : ipKey;
    const deviceKey = `${kind}:${device}`;
    const max = kind === 'chat' ? env.AI_DEVICE_DAILY_CHAT : env.AI_DEVICE_DAILY_OTHER;
    if (usedToday(deviceKey) >= max) {
      return res.status(429).json({
        error:
          kind === 'chat'
            ? 'Você usou todas as conversas de hoje. Volte amanhã!'
            : 'Você usou todas as atividades com IA de hoje. Volte amanhã!',
      });
    }

    countToday(ipKey);
    countToday(deviceKey);
    next();
  };
}

// Um Router (e não regex na URL) para casar os caminhos do mesmo jeito que as
// rotas de verdade: maiúsculas, barra no fim e HEAD incluídos.
export const aiGuard = Router();
aiGuard.post(['/chat/message', '/chat/message-text'], limit('chat'));
aiGuard.post(
  ['/chat/tts', '/game/word-check', '/game/word-check-text', '/srs/suggest', '/missions/:runId/end'],
  limit('other'),
);
aiGuard.get('/game/challenges', limit('other'));

import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  // Opcional na Fase 0: a API sobe e /health responde mesmo sem banco.
  DATABASE_URL: z.string().url().optional(),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  // Chat (fatia vertical). Opcional para a API subir; a rota /chat retorna 503 se faltar.
  OPENAI_API_KEY: z.string().min(1).optional(),
  // Trava de custo: máximo de trocas por conversa no protótipo.
  CHAT_MAX_TURNS: z.coerce.number().int().positive().default(20),
  // Proteção das rotas de IA (lib/aiGuard.ts). Os limites zeram à meia-noite de São Paulo.
  AI_DAILY_BUDGET_USD: z.coerce.number().positive().default(2), // gasto estimado, somando todos
  AI_DEVICE_DAILY_CHAT: z.coerce.number().int().positive().default(60),
  AI_DEVICE_DAILY_OTHER: z.coerce.number().int().positive().default(150),
  // Por IP é mais folgado: operadora de celular põe muita gente no mesmo endereço.
  AI_IP_DAILY: z.coerce.number().int().positive().default(600),
  AI_IP_PER_MINUTE: z.coerce.number().int().positive().default(40),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('[api] variáveis de ambiente inválidas:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

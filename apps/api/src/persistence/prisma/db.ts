/**
 * Cliente do banco, carregado só no primeiro uso: sem DATABASE_URL a API roda em
 * memória e nem precisa do Prisma gerado.
 */
export const db = () => import('../../lib/prisma.js').then((m) => m.prisma);

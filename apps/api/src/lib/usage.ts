// Consumo do dia: contadores por aparelho/IP e gasto estimado na OpenAI.
// Em memória, como o resto do protótipo: zera ao reiniciar a API e não é
// dividido entre réplicas. Quando o banco entrar, só este arquivo muda.

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' });

let day = '';
let spentUsd = 0;
const counters = new Map<string, number>();

function rollDay() {
  const today = dayFormat.format(new Date());
  if (today === day) return;
  if (day) console.log(`[usage] ${day}: gasto estimado de US$ ${spentUsd.toFixed(4)}`);
  day = today;
  spentUsd = 0;
  counters.clear();
}

export function usedToday(key: string): number {
  rollDay();
  return counters.get(key) ?? 0;
}

export function countToday(key: string) {
  rollDay();
  counters.set(key, (counters.get(key) ?? 0) + 1);
}

/** Soma ao gasto do dia. Aceita valor negativo para acertar uma reserva. */
export function addSpend(usd: number) {
  rollDay();
  spentUsd = Math.max(0, spentUsd + usd);
}

export function spentToday(): number {
  rollDay();
  return spentUsd;
}

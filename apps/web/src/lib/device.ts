// Id anônimo deste aparelho, só para os limites diários da API. Não identifica
// a pessoa e some se os dados do app forem apagados.
const KEY = 'englishapp:deviceId';

let cached: string | null = null;

export function deviceId(): string {
  if (cached) return cached;
  try {
    cached = localStorage.getItem(KEY);
  } catch {
    /* localStorage indisponível: vale só até fechar */
  }
  if (!cached) {
    cached = crypto.randomUUID();
    try {
      localStorage.setItem(KEY, cached);
    } catch {
      /* ignora */
    }
  }
  return cached;
}

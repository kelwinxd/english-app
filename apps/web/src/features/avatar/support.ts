const KEY = 'englishapp:avatar3d';

type DeviceHints = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

/** O aparelho parece aguentar o 3D? (sem WebGL2, pouca memória ou economia de dados: não) */
function deviceCanRun3D(): boolean {
  const nav = navigator as DeviceHints;
  if (nav.connection?.saveData || (nav.deviceMemory ?? 8) <= 2) return false;
  return typeof WebGL2RenderingContext !== 'undefined';
}

/** Escolha do usuário; sem escolha, decide pelo aparelho. */
export function readAvatar3D(): boolean {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === 'true';
  } catch {
    /* localStorage indisponível */
  }
  return deviceCanRun3D();
}

export function saveAvatar3D(on: boolean) {
  try {
    localStorage.setItem(KEY, String(on));
  } catch {
    /* ignora */
  }
}

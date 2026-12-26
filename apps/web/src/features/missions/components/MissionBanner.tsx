import { Check, Circle, Loader2, MessageCircle, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Mission, MissionCheck } from '../types';

/** Objetivo sempre visível: ocupa o lugar do nome no topo, sem tapar o personagem. */
export function MissionObjective({ mission }: { mission: Mission }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-black/45 px-2.5 py-1 text-white backdrop-blur">
      <Target className="h-4 w-4 shrink-0 text-amber-300" />
      <p className="min-w-0 flex-1 text-[13px] font-medium leading-tight">{mission.description}</p>
    </div>
  );
}

/** Passos da missão, marcados durante a conversa, e o que ainda falta. */
export function MissionSteps({ checks }: { checks: MissionCheck[] }) {
  const missing = checks.filter((c) => !c.ok);
  return (
    <div className="mb-2 text-xs" aria-live="polite">
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {checks.map((c) => (
          <li
            key={c.short}
            className={cn('flex items-center gap-1', c.ok ? 'font-medium text-emerald-600' : 'text-muted-foreground')}
          >
            {c.ok ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3 w-3" />}
            {c.short}
            <span className="sr-only">{c.ok ? '(feito)' : '(falta)'}</span>
          </li>
        ))}
      </ul>
      {missing.length === 1 && (
        <p className="mt-1 font-medium text-amber-600">Falta só: {missing[0].label.toLowerCase()}</p>
      )}
    </div>
  );
}

/**
 * Seletor Livre | Missão: mostra o modo atual e troca entre os dois. "Missão"
 * abre a lista; "Livre" abandona a missão e segue na mesma conversa.
 */
export function ModeBar({
  active,
  ending,
  busy,
  onFree,
  onMission,
  onEnd,
}: {
  active: { mission: Mission; turnsUsed: number } | null;
  ending: boolean;
  busy: boolean; // personagem respondendo ou gravação em andamento
  onFree: () => void;
  onMission: () => void;
  onEnd: () => void;
}) {
  const option = (selected: boolean) =>
    cn(
      'flex items-center gap-1 rounded-full px-3 py-1 font-medium transition-colors',
      selected ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground disabled:opacity-60',
    );
  return (
    <div className="mb-2 flex items-center justify-between gap-2 text-xs">
      <div role="group" aria-label="Modo da conversa" className="flex shrink-0 rounded-full bg-muted p-0.5">
        <button
          type="button"
          aria-pressed={!active}
          onClick={() => active && onFree()}
          disabled={ending}
          className={option(!active)}
        >
          <MessageCircle className="h-3.5 w-3.5" /> Livre
        </button>
        <button
          type="button"
          aria-pressed={!!active}
          onClick={() => !active && onMission()}
          disabled={!active && busy} // a resposta em andamento cairia na conversa da missão
          className={option(!!active)}
        >
          <Target className="h-3.5 w-3.5" /> Missão
        </button>
      </div>
      {active && (
        <>
          <span className="tabular-nums text-muted-foreground" title="Falas usadas">
            {active.turnsUsed}/{active.mission.maxTurns}
          </span>
          <button
            type="button"
            onClick={onEnd}
            disabled={ending || busy}
            className="flex items-center gap-1 rounded-full border px-3 py-1 font-semibold hover:bg-accent disabled:opacity-60"
          >
            {ending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {ending ? 'Avaliando…' : 'Encerrar missão'}
          </button>
        </>
      )}
    </div>
  );
}

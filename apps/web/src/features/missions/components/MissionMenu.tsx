import { CheckCircle2, Target, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Mission } from '../types';

/** Lista as missões do cenário. O modo livre continua sempre disponível. */
export function MissionMenu({
  place,
  missions,
  completed,
  onStart,
  onClose,
}: {
  place: string;
  missions: Mission[];
  completed: Record<string, { completed: boolean } | undefined>;
  onStart: (m: Mission) => void;
  onClose: () => void;
}) {
  const done = missions.filter((m) => completed[m.id]?.completed).length;
  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/40 p-3 sm:items-center">
      <div className="flex max-h-full w-full max-w-sm flex-col rounded-2xl bg-background p-4 shadow-xl">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Target className="h-4 w-4 text-primary" /> Missões
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar missões"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          Concluídas em {place}: {done} de {missions.length}
        </p>
        {missions.length === 0 && (
          <p className="text-sm text-muted-foreground">Não deu para carregar as missões. Confira a conexão.</p>
        )}
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {missions.map((m) => {
            const ok = completed[m.id]?.completed;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onStart(m)}
                  className="flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:border-primary hover:bg-accent"
                >
                  <span className="mt-0.5 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                    {m.difficulty}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{m.title}</span>
                    <span className="block text-xs text-muted-foreground">{m.description}</span>
                  </span>
                  <CheckCircle2
                    aria-label={ok ? 'Concluída' : undefined}
                    className={cn('mt-0.5 h-5 w-5 shrink-0', ok ? 'text-emerald-500' : 'text-muted-foreground/30')}
                  />
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Sem missão, a conversa com o personagem continua livre.
        </p>
      </div>
    </div>
  );
}

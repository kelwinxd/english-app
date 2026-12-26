import { useEffect, useRef, type MutableRefObject } from 'react';
import { Mic, MicOff, Phone, PhoneOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CallPhase, useCall } from './useCall';

type Call = ReturnType<typeof useCall>;

export function CallButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-emerald-600 px-3 text-xs font-semibold text-white shadow hover:bg-emerald-700 disabled:opacity-60"
    >
      <Phone className="h-3.5 w-3.5" /> Ligar
    </button>
  );
}

export function CallTimer({ call }: { call: Call }) {
  const mm = String(Math.floor(call.seconds / 60)).padStart(2, '0');
  const ss = String(call.seconds % 60).padStart(2, '0');
  return (
    <span className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-black/45 px-3 text-xs font-medium tabular-nums text-white backdrop-blur">
      <span className="h-2 w-2 rounded-full bg-emerald-400" />
      {call.status === 'connecting' ? 'Ligando…' : `${mm}:${ss}`}
    </span>
  );
}

function phaseLabel(phase: CallPhase, name: string): string {
  if (phase === 'hearing') return 'Ouvindo você…';
  if (phase === 'waiting') return `Chamando ${name}…`;
  if (phase === 'thinking') return `${name} está pensando…`;
  if (phase === 'speaking') return `${name} está falando (fale para interromper)`;
  return 'Pode falar';
}

/** Anel em volta do microfone que cresce com a voz. */
function LevelRing({ levelRef }: { levelRef: MutableRefObject<number> }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    let shown = 0;
    const draw = () => {
      shown += (levelRef.current - shown) * 0.3;
      if (ref.current) ref.current.style.transform = `scale(${1 + shown * 0.5})`;
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [levelRef]);
  return <span ref={ref} className="absolute inset-0 rounded-full bg-emerald-500/30" />;
}

export function CallControls({
  call,
  name,
  onHangUp,
}: {
  call: Call;
  name: string;
  onHangUp: () => void;
}) {
  const round = 'relative flex h-12 w-12 items-center justify-center rounded-full border bg-background hover:bg-accent';
  const label =
    call.status === 'connecting'
      ? 'Permita o microfone, se o navegador pedir'
      : call.muted && call.phase === 'listening'
        ? 'Microfone desligado'
        : phaseLabel(call.phase, name);
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <p className="text-sm font-medium" role="status">
        {label}
      </p>
      <div className="flex items-center gap-6">
        <button
          type="button"
          onClick={call.toggleMute}
          disabled={call.status !== 'on'}
          aria-pressed={call.muted}
          aria-label={call.muted ? 'Ligar microfone' : 'Desligar microfone'}
          className={cn(round, call.muted && 'border-destructive text-destructive')}
        >
          {!call.muted && <LevelRing levelRef={call.levelRef} />}
          {call.muted ? <MicOff className="relative h-5 w-5" /> : <Mic className="relative h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={onHangUp}
          aria-label="Desligar chamada"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow hover:bg-destructive/90"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}

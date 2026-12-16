import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { Gesture } from './gestures';
import type { useSpeech } from './useSpeech';

// O three.js só é baixado quando o personagem aparece na tela.
const LeoStage = lazy(() => import('./LeoStage').then((m) => ({ default: m.LeoStage })));

/** Se o 3D falhar (WebGL, download), a foto continua no lugar. */
class Fallback extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type Props = {
  speech: Pick<ReturnType<typeof useSpeech>, 'speechRef' | 'getTime'>;
  enabled: boolean;
  className?: string;
};

/** Leo falando em 3D; mostra a foto dele enquanto carrega ou se o 3D estiver desligado. */
export function TalkingLeo({ speech, enabled, className }: Props) {
  const requestRef = useRef<Gesture | null>(null);
  const [ready, setReady] = useState(false);
  const live = enabled && ready;

  // ao desligar, volta para a foto até o 3D recarregar
  useEffect(() => {
    if (!enabled) setReady(false);
  }, [enabled]);

  return (
    <div className={cn('overflow-hidden', className)} role="img" aria-label="Leo, atendente da lanchonete">
      <img
        src="/avatars/leo-foto.webp"
        alt=""
        className={cn(
          'absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300',
          live && 'opacity-0',
        )}
      />
      {enabled && (
        <Fallback onError={() => setReady(false)}>
          <Suspense fallback={null}>
            <div className={cn('absolute inset-0 transition-opacity duration-300', !live && 'opacity-0')}>
              <LeoStage
                speechRef={speech.speechRef}
                getTime={speech.getTime}
                requestRef={requestRef}
                onReady={() => setReady(true)}
              />
            </div>
          </Suspense>
        </Fallback>
      )}
    </div>
  );
}

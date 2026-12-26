import { Component, lazy, Suspense, useEffect, useState, type MutableRefObject, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { CAST, type AvatarId } from './cast';
import type { Gesture } from './gestures';
import type { useSpeech } from './useSpeech';

// O three.js só é baixado quando o personagem aparece na tela.
const CharacterStage = lazy(() => import('./CharacterStage').then((m) => ({ default: m.CharacterStage })));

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
  avatar: AvatarId;
  speech: Pick<ReturnType<typeof useSpeech>, 'speechRef' | 'getTime'>;
  enabled: boolean;
  /** Pedidos da tela: um gesto, ou 'preparar' para o barman fazer a bebida. */
  requestRef: MutableRefObject<Gesture | 'preparar' | null>;
  /** O personagem está na tela (em 3D, ou a foto quando o 3D não dá). */
  onShown?: () => void;
  className?: string;
};

/** Personagem falando em 3D; mostra a foto se o 3D estiver desligado ou falhar. */
export function TalkingCharacter({ avatar, speech, enabled, requestRef, onShown, className }: Props) {
  const cast = CAST[avatar];
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const live = enabled && ready && !failed;
  const usesPhoto = !enabled || failed;

  // ao desligar, volta para a foto até o 3D recarregar
  useEffect(() => {
    if (!enabled) setReady(false);
  }, [enabled]);

  return (
    <div className={cn('overflow-hidden', className)} role="img" aria-label={cast.alt}>
      <img
        src={cast.photo}
        alt=""
        onLoad={() => usesPhoto && onShown?.()}
        onError={() => usesPhoto && onShown?.()}
        className={cn(
          'absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-300',
          live && 'opacity-0',
        )}
      />
      {enabled && (
        <Fallback
          onError={() => {
            setFailed(true);
            onShown?.();
          }}
        >
          <Suspense fallback={null}>
            <div className={cn('absolute inset-0 transition-opacity duration-300', !live && 'opacity-0')}>
              <CharacterStage
                cast={cast}
                speechRef={speech.speechRef}
                getTime={speech.getTime}
                requestRef={requestRef}
                onReady={() => {
                  setReady(true);
                  window.setTimeout(() => onShown?.(), 320); // depois de aparecer por completo
                }}
              />
            </div>
          </Suspense>
        </Fallback>
      )}
    </div>
  );
}

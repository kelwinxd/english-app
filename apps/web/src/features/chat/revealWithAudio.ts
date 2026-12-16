const MAX_WAIT_MS = 4000;

/**
 * Espera o áudio começar a tocar para a fala aparecer junto com a voz. Se o
 * áudio falhar ou o navegador o bloquear, a fala aparece mesmo assim, no máximo
 * após alguns segundos.
 */
export function revealWithAudio(play: () => Promise<unknown>): Promise<void> {
  return Promise.race([
    play().then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
  ]);
}

/** Toca um áudio comum; a promessa resolve quando ele começa a tocar. */
export function playAudio(_text: string, audio: string): Promise<void> {
  return new Audio(audio).play();
}

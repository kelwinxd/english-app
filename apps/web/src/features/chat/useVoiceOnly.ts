import { useState } from 'react';

const KEY = 'englishapp:voiceOnly';

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

/** Modo "Só voz": sem balões nem teclado; a conversa é só por áudio. Fica salvo. */
export function useVoiceOnly() {
  const [voiceOnly, setVoiceOnly] = useState(read);

  function toggleVoiceOnly() {
    setVoiceOnly((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(KEY, String(next));
      } catch {
        /* localStorage indisponível */
      }
      return next;
    });
  }

  return { voiceOnly, toggleVoiceOnly };
}

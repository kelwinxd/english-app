import { useEffect, useRef, useState } from 'react';
import { useRecorder } from '@/hooks/useRecorder';
import { fetchCharacters, sendMessageStream, sendMessageTextStream } from '../api/chatApi';
import { playAudio, revealWithAudio } from '../revealWithAudio';
import type { Character, ChatStreamEvent, CharactersResponse, Correction, Entry, Stage } from '../types';

const GRAMMAR_KEY = 'englishapp:correctGrammar';

function readGrammarPref(): boolean {
  try {
    return localStorage.getItem(GRAMMAR_KEY) !== 'false';
  } catch {
    return true;
  }
}

/**
 * Orquestra toda a feature de conversa: carrega personagens, grava áudio,
 * envia para a API e renderiza a resposta em etapas (streaming). A page só
 * desestrutura o que precisa.
 */
export function useChat() {
  const [meta, setMeta] = useState<CharactersResponse | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [character, setCharacter] = useState<Character | null>(null);
  const [conversationId] = useState(() => crypto.randomUUID());
  const [entries, setEntries] = useState<Entry[]>([]);
  const [stage, setStage] = useState<Stage>('idle');
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<{ used: number; max: number } | null>(null);
  const [correctGrammar, setCorrectGrammar] = useState<boolean>(readGrammarPref);

  const recorder = useRecorder(() => void stopAndSend());
  // A resposta só aparece quando a voz começa; até lá fica o "digitando".
  const pendingReplyRef = useRef<string | null>(null);
  const revealRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    fetchCharacters()
      .then(setMeta)
      .catch(() => setMetaError('Não consegui carregar os personagens (a API está no ar?).'));
  }, []);

  function toggleGrammar() {
    setCorrectGrammar((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(GRAMMAR_KEY, String(next));
      } catch {
        /* ignora: localStorage pode estar indisponível */
      }
      return next;
    });
  }

  // Preenche as correções na última fala do usuário (que chegou antes do LLM).
  function fillLastUserCorrections(corrections: Correction[]) {
    setEntries((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i >= 0; i--) {
        const item = next[i];
        if (item.role === 'user') {
          next[i] = { ...item, corrections };
          break;
        }
      }
      return next;
    });
  }

  function addAiEntry(text: string, audio: string) {
    setEntries((prev) => [...prev, { role: 'ai', text, audio }]);
  }

  /** Fim do turno: espera a fala aparecer (ou mostra o texto que veio sem voz). */
  async function finishTurn() {
    await revealRef.current;
    revealRef.current = null;
    if (pendingReplyRef.current !== null) addAiEntry(pendingReplyRef.current, '');
    pendingReplyRef.current = null;
    setStage('idle');
  }

  function cancelRecording() {
    recorder.cancel();
    setStage('idle');
  }

  // Handler de streaming compartilhado por voz e texto.
  function handleEvent(evt: ChatStreamEvent) {
    switch (evt.type) {
      case 'user':
        setEntries((prev) => [...prev, { role: 'user', text: evt.userText, corrections: [] }]);
        setStage('thinking');
        break;
      case 'reply':
        fillLastUserCorrections(evt.corrections);
        pendingReplyRef.current = evt.replyText; // aparece quando a voz começar
        break;
      case 'reply_audio': {
        const text = pendingReplyRef.current ?? '';
        const audio = evt.replyAudio;
        pendingReplyRef.current = null;
        revealRef.current = revealWithAudio(() => playAudio(text, audio)).then(() => addAiEntry(text, audio));
        break;
      }
      case 'turns':
        setTurns({ used: evt.turnsUsed, max: evt.turnsMax });
        break;
      case 'error':
        setError(evt.error);
        break;
    }
  }

  async function stopAndSend() {
    if (!character) return;
    const blob = await recorder.stop();
    setError(null);
    setStage('stt');
    try {
      await sendMessageStream(
        { audio: blob, conversationId, characterId: character.id, correctGrammar },
        handleEvent,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao enviar o áudio.');
    } finally {
      await finishTurn();
    }
  }

  async function sendText(text: string) {
    if (!character) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setError(null);
    setStage('thinking');
    try {
      await sendMessageTextStream(
        { text: trimmed, conversationId, characterId: character.id, correctGrammar },
        handleEvent,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao enviar a mensagem.');
    } finally {
      await finishTurn();
    }
  }

  return {
    // seleção
    meta,
    metaError,
    character,
    selectCharacter: setCharacter,
    // configurações
    correctGrammar,
    toggleGrammar,
    // conversa
    entries,
    stage,
    busy: stage !== 'idle',
    error,
    turns,
    limitReached: turns ? turns.used >= turns.max : false,
    // gravação (recorder encapsulado — a page não toca no MediaRecorder)
    isRecording: recorder.state === 'recording',
    recordSeconds: recorder.seconds,
    recorderError: recorder.error,
    startRecording: recorder.start,
    stopAndSend,
    cancelRecording,
    sendText,
  };
}

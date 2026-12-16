import { useCallback, useEffect, useRef, useState } from 'react';
import { buildSpeechTrack, type SpeechTrack } from './lipsync';

export type Speech = { track: SpeechTrack; startedAt: number };

/** Toca um áudio pronto e expõe a fala atual, com o relógio do próprio áudio. */
export function useSpeech() {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const speechRef = useRef<Speech | null>(null);
  const requestId = useRef(0); // descarta falas antigas que ainda estavam carregando
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    requestId.current += 1;
    if (sourceRef.current) {
      sourceRef.current.onended = null;
      sourceRef.current.stop();
    }
    sourceRef.current = null;
    speechRef.current = null;
    setSpeaking(false);
  }, []);

  /** Libera o som; o navegador só aceita isso a partir de um toque/clique. */
  const unlock = useCallback(() => {
    const ctx = (ctxRef.current ??= new AudioContext());
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    return ctx;
  }, []);

  useEffect(
    () => () => {
      stop();
      void ctxRef.current?.close().catch(() => {});
      ctxRef.current = null;
    },
    [stop],
  );

  const speak = useCallback(
    async (text: string, audioUrl: string) => {
      stop();
      const id = requestId.current;
      const ctx = unlock();
      const res = await fetch(audioUrl);
      if (!res.ok) throw new Error(`Áudio indisponível (${res.status}).`);
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      await ctx.resume(); // se o som estiver bloqueado, espera o próximo toque
      if (id !== requestId.current) return;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = stop;
      const startedAt = ctx.currentTime + 0.12;
      speechRef.current = { track: buildSpeechTrack(text, buffer.getChannelData(0), buffer.sampleRate), startedAt };
      sourceRef.current = source;
      source.start(startedAt);
      setSpeaking(true);
      // resolve quando o som realmente sai (é quando a fala aparece na tela)
      const audibleIn = startedAt - ctx.currentTime + (ctx.outputLatency || ctx.baseLatency || 0);
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, audibleIn * 1000)));
    },
    [stop, unlock],
  );

  /** Segundos desde o início da fala, já descontando o atraso da saída de som. */
  const getTime = useCallback(() => {
    const ctx = ctxRef.current;
    const speech = speechRef.current;
    if (!ctx || !speech) return null;
    return ctx.currentTime - speech.startedAt - (ctx.outputLatency || ctx.baseLatency || 0);
  }, []);

  return { speak, stop, unlock, speaking, speechRef, getTime };
}

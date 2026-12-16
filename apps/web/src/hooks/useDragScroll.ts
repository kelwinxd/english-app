import { useEffect, type RefObject } from 'react';

const THRESHOLD = 5; // px antes de virar arrasto (menos que isso é um clique)

/** Rola o elemento arrastando com o mouse. No toque, o navegador já faz isso. */
export function useDragScroll(ref: RefObject<HTMLElement>, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let start: { x: number; y: number; left: number; top: number } | null = null;
    let dragging = false;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = false;
      start = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    };
    const onMove = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!dragging) {
        if (Math.hypot(dx, dy) < THRESHOLD) return;
        dragging = true;
        el.style.userSelect = 'none';
        el.style.cursor = 'grabbing';
        window.getSelection()?.removeAllRanges();
      }
      el.scrollLeft = start.left - dx;
      el.scrollTop = start.top - dy;
    };
    const onUp = () => {
      start = null;
      el.style.userSelect = '';
      el.style.cursor = '';
    };
    // Soltar o arrasto em cima de um botão não deve acioná-lo.
    const onClick = (e: MouseEvent) => {
      if (!dragging) return;
      dragging = false;
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('click', onClick, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('click', onClick, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [ref, enabled]);
}

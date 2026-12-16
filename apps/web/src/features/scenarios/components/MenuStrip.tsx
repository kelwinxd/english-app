import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDragScroll } from '@/hooks/useDragScroll';
import { menuImage, type MenuItem } from '../data';

/** Cardápio em fila: rola pelas setas, arrastando ou com o dedo. */
export function MenuStrip({ items }: { items: MenuItem[] }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useDragScroll(listRef);

  // Cada seta só aparece quando ainda há itens naquele lado.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const update = () =>
      setMore({
        left: el.scrollLeft > 4,
        right: el.scrollLeft < el.scrollWidth - el.clientWidth - 4,
      });
    update();
    el.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [items]);

  const move = (direction: 1 | -1) => {
    const el = listRef.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.7, behavior: 'smooth' });
  };

  return (
    <div className="relative shrink-0 px-2 py-2">
      <div
        ref={listRef}
        className="flex cursor-grab gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => (
          <MenuCard key={item.en} item={item} />
        ))}
      </div>
      {more.left && <Arrow side="left" onClick={() => move(-1)} />}
      {more.right && <Arrow side="right" onClick={() => move(1)} />}
    </div>
  );
}

function Arrow({ side, onClick }: { side: 'left' | 'right'; onClick: () => void }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === 'left' ? 'Ver itens anteriores' : 'Ver mais itens'}
      className={cn(
        'absolute top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 shadow-md hover:bg-white',
        side === 'left' ? 'left-1' : 'right-1',
      )}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}

function MenuCard({ item }: { item: MenuItem }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex w-[72px] shrink-0 flex-col items-center rounded-xl bg-black/50 p-1.5 text-center text-white backdrop-blur">
      {failed ? (
        <span className="flex h-12 w-full items-center justify-center text-2xl">{item.emoji}</span>
      ) : (
        <img
          src={menuImage(item.file)}
          alt={item.en}
          draggable={false}
          onError={() => setFailed(true)}
          className="h-12 w-full rounded-lg object-cover"
        />
      )}
      <span className="mt-1 w-full truncate text-[11px] font-medium">{item.en}</span>
      <span className="text-[10px] text-white/80">{item.price}</span>
    </div>
  );
}

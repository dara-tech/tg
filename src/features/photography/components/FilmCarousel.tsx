'use client';
import { useEffect, useRef } from 'react';
import { FILM_SIMS, type FilmSimId } from '../engine/films';

interface FilmCarouselProps {
  value: FilmSimId;
  onChange: (id: FilmSimId) => void;
}

export function FilmCarousel({ value, onChange }: FilmCarouselProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const el = itemRefs.current[value];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [value]);

  return (
    <div
      ref={containerRef}
      className="w-full overflow-x-auto scrollbar-hide px-6 py-2 flex items-center gap-2 snap-x snap-mandatory"
      style={{ scrollbarWidth: 'none' }}
    >
      {FILM_SIMS.map((sim) => {
        const selected = sim.id === value;
        return (
          <button
            key={sim.id}
            ref={(el) => {
              itemRefs.current[sim.id] = el;
            }}
            type="button"
            onClick={() => onChange(sim.id)}
            className={`shrink-0 snap-center flex flex-col items-center gap-1 transition-all active:scale-95 cursor-pointer ${
              selected ? 'scale-100' : 'opacity-80'
            }`}
            aria-pressed={selected}
            aria-label={`Film simulation ${sim.name}`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full transition-all"
              style={{ backgroundColor: sim.dot, opacity: selected ? 1 : 0.7 }}
            />
            {selected ? (
              <span className="h-7 px-3.5 rounded-full bg-white text-black text-[11px] font-bold tracking-wider uppercase flex items-center shadow-md">
                {sim.name}
              </span>
            ) : (
              <span className="h-7 px-2 text-white/60 text-[11px] font-semibold tracking-wider uppercase flex items-center">
                {sim.short}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

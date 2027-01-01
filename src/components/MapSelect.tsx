import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, MapPin } from 'lucide-react';
import type { MapConfig } from '../types/game';

interface MapSelectProps {
  id?: string;
  maps: MapConfig[];
  value: string;
  onChange: (mapId: string) => void;
}

export function MapSelect({ id, maps, value, onChange }: MapSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, maps.findIndex((m) => m.id === value))
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selectedMap = maps.find((m) => m.id === value) ?? maps[0];

  useEffect(() => {
    if (!open) return;
    setActiveIndex(Math.max(0, maps.findIndex((m) => m.id === value)));

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open, maps, value]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((idx) => (idx + 1) % maps.length);
      }
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setActiveIndex((idx) => (idx - 1 + maps.length) % maps.length);
      }
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && open) {
      event.preventDefault();
      const target = maps[activeIndex];
      if (target) onChange(target.id);
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2.5 rounded-xl border bg-[var(--bg-surface)] px-3.5 py-2.5 text-left text-sm transition-all outline-none ${
          open
            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/10'
            : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)] focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/10'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0 text-[var(--accent-warm)]" aria-hidden="true" />
          <span className="truncate font-medium text-[var(--text-primary)]">
            {selectedMap?.name}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--text-primary)]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={id}
          className="absolute left-0 right-0 top-full z-30 mt-1.5 flex flex-col gap-0.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 shadow-[0_12px_32px_rgba(24,24,27,0.12)]"
        >
          {maps.map((m, idx) => {
            const isSelected = m.id === selectedMap?.id;
            const isActive = idx === activeIndex;
            return (
              <li
                key={m.id}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  onChange(m.id);
                  setOpen(false);
                }}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-warm-soft)] font-medium text-[var(--text-primary)]'
                    : isActive
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="truncate">{m.name}</span>
                {isSelected && (
                  <Check className="h-4 w-4 shrink-0 text-[var(--accent-warm)]" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

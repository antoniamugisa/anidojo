'use client';

import { useState } from 'react';

// Half-star rating. Value is 1..10 (each point is half a star), 0 for none.
export default function StarInput({ value, onChange, name, size = 26 }: { value: number; onChange?: (v: number) => void; name?: string; size?: number }) {
  const [hover, setHover] = useState(0);
  const [current, setCurrent] = useState(value);
  const set = (v: number, toggle = true) => {
    const next = toggle && v === current ? 0 : v;
    setCurrent(next);
    onChange?.(next);
  };
  const shown = hover || current;
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Rating"
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={current / 2}
      aria-valuetext={current ? `${current / 2} stars` : 'No rating'}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(Math.min(10, current + 1), false); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); if (current) set(Math.max(1, current - 1), false); }
        if (e.key === 'Home') { e.preventDefault(); set(0, false); }
        if (e.key === 'End') { e.preventDefault(); set(10, false); }
      }}
      onMouseLeave={() => setHover(0)}
      className="inline-flex cursor-pointer select-none"
      style={{ fontSize: size, lineHeight: 1 }}
    >
      {name && <input type="hidden" name={name} value={current || ''} />}
      {[1, 2, 3, 4, 5].map((s) => {
        const fill = shown >= s * 2 ? 100 : shown === s * 2 - 1 ? 50 : 0;
        return (
          <span key={s} className="relative text-line" style={{ width: size }}>
            ★
            <span className="absolute inset-0 overflow-hidden text-flame" style={{ width: `${fill}%` }}>★</span>
            <span className="absolute inset-y-0 left-0 w-1/2" onMouseEnter={() => setHover(s * 2 - 1)} onClick={() => set(s * 2 - 1)} />
            <span className="absolute inset-y-0 right-0 w-1/2" onMouseEnter={() => setHover(s * 2)} onClick={() => set(s * 2)} />
          </span>
        );
      })}
    </div>
  );
}

import React from 'react';

const STAR_PATH = 'M12 0C13 9 15 11 24 12C15 13 13 15 12 24C11 15 9 13 0 12C9 11 11 9 12 0Z';

export function Star({ size = 24, className, style }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={STAR_PATH} fill="#fff" />
    </svg>
  );
}

/**
 * Вертикальное перетаскивание для ручек и фейдеров.
 * Pointer events — работает и мышью, и пальцем.
 */
export function useDrag(value, onChange, sens = 150) {
  return (e) => {
    e.preventDefault();
    e.stopPropagation();
    const y0 = e.clientY;
    const v0 = value;
    const move = (ev) => onChange(Math.max(0, Math.min(1, v0 + (y0 - ev.clientY) / sens)));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
}

export function Knob({ value, onChange, size = 54, ring = 3, sens, children, className = '', auto = false, onDoubleClick }) {
  const onPointerDown = useDrag(value, onChange, sens);
  const arc = Math.round(value * 270);
  return (
    <div
      className={'knob ' + className + (auto ? ' is-auto' : '')}
      style={{ width: size, height: size }}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      title={auto ? 'Записана автоматизация — двойной клик, чтобы стереть' : undefined}
      role="slider"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <div
        className="knob-ring"
        style={{
          background: `conic-gradient(from -135deg, #fff 0deg ${arc}deg, rgba(255,255,255,.22) ${arc}deg 270deg, transparent 270deg)`,
          WebkitMask: `radial-gradient(farthest-side, transparent calc(100% - ${ring}px), #000 calc(100% - ${ring}px))`,
          mask: `radial-gradient(farthest-side, transparent calc(100% - ${ring}px), #000 calc(100% - ${ring}px))`,
        }}
      />
      {children}
    </div>
  );
}

export function Chip({ active, onClick, children, className = '' }) {
  return (
    <button type="button" className={'chip ' + (active ? 'is-active ' : '') + className} onClick={onClick}>
      {children}
    </button>
  );
}

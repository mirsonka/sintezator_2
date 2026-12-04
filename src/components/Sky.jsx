import React, { useMemo } from 'react';

const GRAIN_PX = 256;

// Текстура зерна: случайный попиксельный шум, как у плёнки.
// SVG-турбулентность даёт «червячки», а здесь каждая точка независима.
function makeGrain() {
  const c = document.createElement('canvas');
  c.width = c.height = GRAIN_PX;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(GRAIN_PX, GRAIN_PX);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    // сумма двух случайных — мягче, ближе к нормальному распределению, без «соли»
    const v = ((Math.random() + Math.random()) / 2) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Живой фон: неподвижное небо, мягкие голубые сияния,
 * плавное мерцание, animated grain и виньетка.
 * Анимируется только этот слой; интерфейс над ним неподвижен.
 */
export default function Sky() {
  const grain = useMemo(makeGrain, []);
  // одна точка шума = один CSS-пиксель: на ретине зерно видно, но не крупное
  const size = GRAIN_PX;
  return (
    <div className="sky" aria-hidden="true">
      <div className="sky-photo" />
      <div className="sky-glow g1" />
      <div className="sky-glow g2" />
      <div className="sky-glow g3" />
      <div className="sky-flicker" />
      <div className="sky-grain" style={{ backgroundImage: `url(${grain})`, backgroundSize: `${size}px ${size}px` }} />
      <div className="sky-vignette" />
    </div>
  );
}

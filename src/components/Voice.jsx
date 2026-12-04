import React from 'react';
import { ENV, FX, WAVES } from '../constants.js';
import { Chip, Knob, Star } from './ui.jsx';
import { stepY } from '../audio/music.js';

function Pillar() {
  return (
    <div className="pillar" aria-hidden="true">
      <Star size={16} className="pillar-star" />
      <div className="pillar-roof" />
      <div className="pillar-body">
        <div className="pillar-window" />
        <div className="pillar-window" />
        <div className="pillar-window" />
      </div>
    </div>
  );
}

export default function Voice({ index, meta, selected, steps, step, wave, k, onSelect, onToggleStep, onWave, onKnob, auto, onClearAuto }) {
  const autoProps = (key) => ({
    auto: !!auto[key],
    onDoubleClick: (e) => {
      e.stopPropagation();
      onClearAuto(key);
    },
  });
  return (
    <div className="voice" style={{ gridColumn: index ? 3 : 1 }}>
      <Pillar />

      <div className={'arch' + (selected ? ' is-selected' : '')} onClick={onSelect}>
        <div className="arch-inner" />
        <div className="arch-rays" />
        <Star size={34} className="arch-star" />

        <div className="voice-title">
          <span className="caps">
            ГОЛОС {meta.roman} · {meta.chan}
          </span>
          <span className="script voice-name">{meta.name}</span>
        </div>

        <div className="steps">
          {steps.map((on, j) => {
            const cur = j === step;
            const y = stepY(index, j);
            return (
              <div
                key={j}
                className="step"
                style={{ marginLeft: j % 4 === 0 && j ? 4 : 0 }}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStep(j);
                }}
              >
                <div className="step-line" style={{ opacity: cur ? 1 : 0 }} />
                <div className="step-dot" style={{ top: y, transform: `scale(${cur ? (on ? 1.3 : 1.15) : 1})` }}>
                  {on ? <Star size={20} className="step-star" /> : <div className="step-off" />}
                </div>
              </div>
            );
          })}
        </div>

        <div className="section">
          <span className="caps small">ВОЛНА</span>
          <div className="chips">
            {WAVES.map((w) => (
              <Chip
                key={w}
                active={wave === w}
                onClick={(e) => {
                  e.stopPropagation();
                  onWave(w);
                }}
              >
                {w}
              </Chip>
            ))}
          </div>
        </div>

        <div className="section wide">
          <span className="caps small">ОГИБАЮЩАЯ</span>
          <div className="row-around">
            {ENV.map(({ p, f }) => {
              const v = k[index + '.' + p];
              return (
                <div key={p} className="env-knob">
                  <Knob value={v} onChange={(nv) => onKnob(index + '.' + p, nv)} className="glow" {...autoProps(index + '.' + p)}>
                    <div className="knob-label">{Math.round(v * 100)}</div>
                  </Knob>
                  <span className="caps tiny">{p.toUpperCase()}</span>
                  <span className="knob-value">{f(v)}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="section wide fx">
          <span className="caps small">ЦЕПОЧКА ЭФФЕКТОВ</span>
          <div className="row-around fx-row">
            <div className="fx-line" />
            {FX.map((fx) => {
              const v = k[index + '.' + fx.p];
              return (
                <div key={fx.p} className="fx-knob">
                  <Knob
                    value={v}
                    onChange={(nv) => onKnob(index + '.' + fx.p, nv)}
                    size={36}
                    ring={2}
                    className="glow-sm"
                    {...autoProps(index + '.' + fx.p)}
                  >
                    <div className="knob-dot" />
                  </Knob>
                  <span className="fx-name">{fx.n}</span>
                  <span className="knob-value nowrap">
                    {fx.t} · {fx.f(v)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Pillar />
    </div>
  );
}

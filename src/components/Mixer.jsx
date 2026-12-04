import React from 'react';
import { CHANNELS, EASES, panFormat } from '../constants.js';
import { Chip, Knob, useDrag } from './ui.jsx';

function Fader({ value, onChange, auto, onDoubleClick }) {
  const onPointerDown = useDrag(value, onChange, 180);
  return (
    <div
      className={'fader' + (auto ? ' is-auto' : '')}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      role="slider"
      aria-valuenow={Math.round(value * 100)}
    >
      <div className="fader-fill" style={{ height: Math.round(value * 100) + '%' }} />
    </div>
  );
}

export default function Mixer({ k, mute, solo, ease, onKnob, auto, onClearAuto, onToggle, onEase, onScatter }) {
  return (
    <div className="center-col">
      <div className="panel mixer">
        <div className="mixer-head">
          <span className="script mixer-title">Микшер</span>
        </div>
        <div className="mixer-channels">
          {CHANNELS.map((name, i) => {
            const vol = k[i + '.vol'];
            const pan = k[i + '.pan'];
            return (
              <div key={name} className="channel">
                <Knob
                  value={pan}
                  onChange={(v) => onKnob(i + '.pan', v)}
                  size={30}
                  ring={2}
                  className="glow-sm"
                  auto={!!auto[i + '.pan']}
                  onDoubleClick={() => onClearAuto(i + '.pan')}
                />
                <span className="caps tiny">ПАН {panFormat(pan)}</span>
                <Fader
                  value={vol}
                  onChange={(v) => onKnob(i + '.vol', v)}
                  auto={!!auto[i + '.vol']}
                  onDoubleClick={() => onClearAuto(i + '.vol')}
                />
                <span className="channel-vol">{Math.round(vol * 100)}</span>
                <div className="ms">
                  {i < 2 && (
                    <>
                      <button type="button" className={'ms-btn' + (mute[i] ? ' is-on' : '')} onClick={() => onToggle('mute', i)}>
                        М
                      </button>
                      <button type="button" className={'ms-btn' + (solo[i] ? ' is-on' : '')} onClick={() => onToggle('solo', i)}>
                        С
                      </button>
                    </>
                  )}
                </div>
                <span className="channel-name">{name}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel stardust">
        <button type="button" className="script stardust-btn" onClick={onScatter}>
          Звёздная пыль
        </button>
        <span className="caps small">ИЗИНГ ДЫМКИ</span>
        <div className="chips wrap">
          {EASES.map((e) => (
            <Chip key={e} active={ease === e} onClick={() => onEase(e)} className="sm">
              {e}
            </Chip>
          ))}
        </div>
      </div>
    </div>
  );
}

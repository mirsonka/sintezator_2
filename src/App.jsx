import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AUTO_BARS, AUTO_LEN, BPM, FX, STEPS, VOICES, initialState } from './constants.js';
import { AudioEngine } from './audio/engine.js';
import { CHORDS } from './audio/music.js';
import { Star } from './components/ui.jsx';
import Voice from './components/Voice.jsx';
import Mixer from './components/Mixer.jsx';
import Sky from './components/Sky.jsx';

// Макет рассчитан на 1440×900. Сцена масштабируется так, чтобы минимальный размер
// влезал в окно, а по второй оси растягивается на всё свободное место.
const BASE_W = 1440;
const BASE_H = 900;
const MAX_W = 2600;
const MAX_H = 1250;

// Значение дорожки автоматизации в позиции pos: последняя записанная точка
// (дорожка разрежена — между точками значение держится).
function laneAt(lane, pos) {
  for (let i = 0; i < AUTO_LEN; i++) {
    const v = lane[(pos - i + AUTO_LEN) % AUTO_LEN];
    if (v != null) return v;
  }
  return null;
}

function useStage() {
  const calc = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / BASE_W, vh / BASE_H);
    return {
      scale,
      width: Math.min(vw / scale, MAX_W),
      height: Math.min(vh / scale, MAX_H),
    };
  };
  const [stage, setStage] = useState(calc);
  useLayoutEffect(() => {
    const onResize = () => setStage(calc());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return stage;
}

export default function App() {
  const [state, setState] = useState(initialState);
  const [awake, setAwake] = useState(false); // звук запускается только после жеста пользователя
  const [chord, setChord] = useState(CHORDS[0].name);
  // Автоматизация: { 'ключ ручки': массив AUTO_LEN значений или null }
  const [auto, setAuto] = useState({});
  const [rec, setRec] = useState(false);
  const [bar, setBar] = useState(0);
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const recRef = useRef(rec);
  recRef.current = rec;
  const touchedRef = useRef(new Set()); // ручки, которые сейчас держит пользователь
  const glideRef = useRef(null); // ключи, изменённые автоматизацией в этом шаге
  const { playing, step, voice, ease, steps, wave, mute, solo, k } = state;
  const stage = useStage();

  const stateRef = useRef(state);
  stateRef.current = state;

  const engineRef = useRef(null);
  if (!engineRef.current) engineRef.current = new AudioEngine(() => stateRef.current);
  const engine = engineRef.current;

  // Шаг на экране идёт строго за звуком. Здесь же — запись и воспроизведение автоматизации.
  useEffect(() => {
    engine.onStep = (s, b) => {
      const pos = (b % AUTO_BARS) * STEPS + s;
      const touched = touchedRef.current;
      const k = stateRef.current.k;
      let lanes = autoRef.current;

      // Запись: каждая удерживаемая ручка оставляет точку на текущем шаге
      if (recRef.current && touched.size) {
        lanes = { ...lanes };
        touched.forEach((key) => {
          const lane = lanes[key] ? [...lanes[key]] : new Array(AUTO_LEN).fill(null);
          lane[pos] = k[key];
          lanes[key] = lane;
        });
        autoRef.current = lanes;
        setAuto(lanes);
      }

      // Воспроизведение: всё, что не держит рука, едет по записанной дорожке
      const changes = {};
      for (const key in lanes) {
        if (touched.has(key)) continue;
        const v = laneAt(lanes[key], pos);
        if (v != null && Math.abs(v - k[key]) > 1e-4) changes[key] = v;
      }
      const keys = Object.keys(changes);
      if (keys.length) glideRef.current = new Set(keys);
      setState((prev) =>
        prev.step === s && !keys.length ? prev : { ...prev, step: s, k: keys.length ? { ...prev.k, ...changes } : prev.k }
      );
      setChord(engine.chord.name);
      setBar(b % AUTO_BARS);
    };
  }, [engine]);

  // Отпустил ручку — автоматизация снова ведёт её сама
  useEffect(() => {
    const release = () => touchedRef.current.clear();
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);

  useEffect(() => () => engine.dispose(), [engine]);

  // Любое изменение ручек, мьютов и т.п. — сразу в звук
  useEffect(() => {
    engine.applyParams(state, false, glideRef.current);
    glideRef.current = null;
  }, [engine, state.k, state.mute, state.solo]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    engine.setPlaying(playing, stateRef.current.step);
  }, [engine, playing, awake]);

  const wake = useCallback(() => {
    if (engine.started) return;
    engine.start();
    setAwake(true);
    engine.chime(true);
    setState((s) => ({ ...s, playing: true }));
  }, [engine]);

  const togglePlay = useCallback(() => {
    if (!engine.started) return wake();
    setState((s) => {
      engine.chime(!s.playing);
      return { ...s, playing: !s.playing };
    });
  }, [engine, wake]);

  const scatter = useCallback(() => {
    engine.stardust();
    setState((s) => {
      const nk = { ...s.k };
      ['0', '1'].forEach((i) =>
        FX.forEach((f) => {
          const key = i + '.' + f.p;
          nk[key] = Math.max(0, Math.min(1, nk[key] + (Math.random() - 0.5) * 0.4));
        })
      );
      return { ...s, k: nk, steps: s.steps.map((r) => r.map(() => Math.random() < 0.34)) };
    });
  }, [engine]);

  const toggleRec = useCallback(() => {
    if (!engine.started) wake();
    const next = !recRef.current;
    recRef.current = next;
    engine.ping(next ? 98 : 86);
    setRec(next);
    // запись имеет смысл только на ходу
    if (next) setState((s) => (s.playing ? s : { ...s, playing: true }));
  }, [engine, wake]);

  const selectVoice = useCallback(
    (i) => {
      if (stateRef.current.voice !== i) engine.previewVoice(i);
      setState((s) => ({ ...s, voice: i }));
    },
    [engine]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (!engine.started) return;
      else if (key === 'r' || key === 'к') scatter();
      else if (key === 'a' || key === 'ф') toggleRec();
      else if (key === '1' || key === '2') selectVoice(+key - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [engine, togglePlay, scatter, selectVoice, toggleRec]);

  const setKnob = useCallback((key, v) => {
    touchedRef.current.add(key);
    setState((s) => ({ ...s, k: { ...s.k, [key]: v } }));
  }, []);

  const clearAuto = useCallback(
    (key) => {
      if (!autoRef.current[key]) return;
      engine.puff();
      setAuto((a) => {
        const n = { ...a };
        delete n[key];
        return n;
      });
    },
    [engine]
  );

  const clearAllAuto = () => {
    engine.puff();
    setAuto({});
  };

  const autoCount = Object.keys(auto).length;

  const setAt = (field, i, value) =>
    setState((s) => {
      const a = [...s[field]];
      a[i] = typeof value === 'function' ? value(a[i]) : value;
      return { ...s, [field]: a };
    });

  const toggleStep = (i, j) => {
    const on = !stateRef.current.steps[i][j];
    if (on) engine.previewStep(i, j);
    else engine.puff();
    setState((s) => {
      const st = s.steps.map((r) => [...r]);
      st[i][j] = on;
      return { ...s, steps: st };
    });
  };

  const setWave = (i, w) => {
    stateRef.current = { ...stateRef.current, wave: Object.assign([...stateRef.current.wave], { [i]: w }) };
    engine.previewVoice(i);
    setAt('wave', i, w);
  };

  const setEase = (e) => {
    stateRef.current = { ...stateRef.current, ease: e };
    engine.previewVoice(stateRef.current.voice);
    setState((s) => ({ ...s, ease: e }));
  };

  const toggleMS = (field, i) => {
    engine.ping(stateRef.current[field][i] ? 86 : 93);
    setAt(field, i, (v) => !v);
  };

  return (
    <div className="viewport">
      <Sky />
      <div
        className="stage"
        style={{
          width: stage.width,
          height: stage.height,
          transform: `translate(-50%, -50%) scale(${stage.scale})`,
        }}
      >
        <div className={'halo' + (playing ? ' is-playing' : '')} />
        <Star size={34} className="deco twinkle" style={{ left: 226, top: 104 }} />
        <Star size={34} className="deco twinkle d2" style={{ right: 226, top: 104 }} />
        <Star size={16} className="deco sm twinkle d3" style={{ left: 330, top: 46 }} />
        <Star size={16} className="deco sm twinkle d1" style={{ right: 330, top: 46 }} />
        <Star size={20} className="deco sm twinkle d2" style={{ right: 40, top: 520 }} />
        <Star size={20} className="deco sm twinkle d3" style={{ left: 40, top: 520 }} />

        <div className="layout">
          <header className="header">
            <div className="step-counter glow-text">
              <span className="step-num">{String(step + 1).padStart(2, '0')}</span>
              <span className="step-total">/ {STEPS}</span>
              <span className="chord">{chord}</span>
            </div>
            <h1 className="script logo">Селестина</h1>
            <div className="transport glow-text">
              <div className="tempo">
                <span className="caps tiny">ТЕМП</span>
                <span className="tempo-val">
                  {BPM} <i>уд/мин</i>
                </span>
              </div>
              <div className="auto-ctl">
                <button
                  type="button"
                  className={'rec' + (rec ? ' is-on' : '')}
                  onClick={toggleRec}
                  title="Запись автоматизации: крути ручки во время игры (A)"
                >
                  <span className="rec-dot" />
                  запись
                </button>
                <span className="caps tiny auto-info">
                  {rec ? `ТАКТ ${bar + 1} / ${AUTO_BARS}` : autoCount ? `ДОРОЖЕК: ${autoCount}` : 'АВТОМАТИЗАЦИЯ'}
                </span>
                {autoCount > 0 && (
                  <button type="button" className="auto-clear" onClick={clearAllAuto}>
                    стереть всё
                  </button>
                )}
              </div>
              <button type="button" className="play" onClick={togglePlay}>
                {playing ? 'пауза' : 'играть'}
              </button>
            </div>
          </header>

          <main className="grid">
            {VOICES.map((meta, i) => (
              <Voice
                key={i}
                index={i}
                meta={meta}
                selected={voice === i}
                steps={steps[i]}
                step={step}
                wave={wave[i]}
                k={k}
                onSelect={() => selectVoice(i)}
                onToggleStep={(j) => toggleStep(i, j)}
                onWave={(w) => setWave(i, w)}
                onKnob={setKnob}
                auto={auto}
                onClearAuto={clearAuto}
              />
            ))}
            <Mixer
              k={k}
              mute={mute}
              solo={solo}
              ease={ease}
              onKnob={setKnob}
              auto={auto}
              onClearAuto={clearAuto}
              onToggle={toggleMS}
              onEase={setEase}
              onScatter={scatter}
            />
          </main>

          <footer className="hints">
            <span>
              <i>пробел</i> — играть / пауза
            </span>
            <span>
              <i>1 · 2</i> — выбор голоса
            </span>
            <span>
              <i>R</i> — звёздная пыль
            </span>
            <span>
              <i>A</i> — запись автоматизации
            </span>
            <span>
              <i>двойной клик</i> по ручке — стереть её дорожку
            </span>
          </footer>
        </div>
      </div>

      {!awake && (
        <button type="button" className="wake" onClick={wake}>
          <Star size={64} className="wake-star" />
          <span className="script wake-title">Загадай желание</span>
          <span className="caps wake-sub">КОСНИСЬ, ЧТОБЫ НЕБО ЗАЗВУЧАЛО</span>
        </button>
      )}
    </div>
  );
}

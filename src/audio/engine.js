import { BPM, STEPS } from '../constants.js';
import { CHORDS, EASE_FN, SPARKLE, WAVE_LEVEL, WAVE_TYPE, mtof, noteFor } from './music.js';

const LOOKAHEAD = 0.12; // с
const TICK_MS = 25;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Импульс ревербератора: стереошум с экспоненциальным затуханием и мягким верхом. */
function makeImpulse(ctx, seconds) {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * seconds));
  const buf = ctx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      lp += (Math.random() * 2 - 1 - lp) * (0.55 - 0.4 * t); // хвост темнеет со временем
      d[i] = lp * Math.pow(1 - t, 2.2);
    }
  }
  return buf;
}

/**
 * Звуковой движок «Селестины».
 * Голоса: 0 — Звезда (челеста/колокольчик), 1 — Облако (пэд), «Небо» — эмбиент-дрон с искорками.
 * Состояние читается из React через getState(), поэтому шаги, волна, огибающая
 * и изинг подхватываются «на лету» в момент планирования каждой ноты.
 */
export class AudioEngine {
  constructor(getState) {
    this.getState = getState;
    this.ctx = null;
    this.playing = false;
    this.stepDur = 60 / BPM / 4;
    this.queue = [];
    this.bar = 0;
    this.onStep = null;
    this.drone = [];
    this.irTimers = [];
    this.irValues = [-1, -1];
  }

  get started() {
    return !!this.ctx;
  }

  get chord() {
    return CHORDS[this.bar % CHORDS.length];
  }

  // ---------- построение графа ----------

  start() {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new Ctx({ latencyHint: 'interactive' }));

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.master.connect(comp);

    this.voices = [0, 1].map(() => this.buildVoiceBus());
    this.buildSky();

    // Отдельная шина для эффектов интерфейса — тоже утопает в «небе»
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.sfx.connect(this.sky.verbSend);

    this.applyParams(this.getState(), true);
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.raf = requestAnimationFrame(this.draw);
  }

  buildVoiceBus() {
    const ctx = this.ctx;
    const input = ctx.createGain();

    // «Дымка» — общий фильтр голоса, реагирует на ручку мгновенно
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    input.connect(filter);

    // «Мерцание» — хорус из двух модулируемых линий задержки
    const chorusOut = ctx.createGain();
    filter.connect(chorusOut);
    const chorusWet = ctx.createGain();
    chorusWet.connect(chorusOut);
    const lfoDepth = [];
    [
      [0.014, 0.53],
      [0.021, 0.81],
    ].forEach(([base, rate]) => {
      const d = ctx.createDelay(0.1);
      d.delayTime.value = base;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const g = ctx.createGain();
      lfo.connect(g).connect(d.delayTime);
      lfo.start();
      filter.connect(d).connect(chorusWet);
      lfoDepth.push(g);
    });

    const pan = ctx.createStereoPanner();
    const vol = ctx.createGain();
    const mute = ctx.createGain();
    chorusOut.connect(pan).connect(vol).connect(mute).connect(this.master);

    // «Эхо» — дилей с затемняющейся обратной связью
    const delaySend = ctx.createGain();
    const delay = ctx.createDelay(1.5);
    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 3200;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    mute.connect(delaySend).connect(delay).connect(fbFilter).connect(fb).connect(delay);
    fbFilter.connect(this.master);

    // «Сияние» — реверберация
    const verbSend = ctx.createGain();
    const verb = ctx.createConvolver();
    mute.connect(verbSend).connect(verb).connect(this.master);

    return { input, filter, chorusWet, lfoDepth, pan, vol, mute, delaySend, delay, verbSend, verb };
  }

  buildSky() {
    const ctx = this.ctx;
    const input = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1100;
    filter.Q.value = 2;
    // медленное «дыхание» неба
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 500;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();

    const pan = ctx.createStereoPanner();
    const vol = ctx.createGain();
    const mute = ctx.createGain();
    input.connect(filter).connect(pan).connect(vol).connect(mute).connect(this.master);

    // искорки идут мимо фильтра, но через громкость/пан/мьют неба
    const sparkle = ctx.createGain();
    sparkle.connect(vol);

    const verbSend = ctx.createGain();
    verbSend.gain.value = 0.85;
    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(ctx, 5.5);
    mute.connect(verbSend);
    verbSend.connect(verb).connect(this.master);

    this.sky = { input, pan, vol, mute, sparkle, verbSend };
  }

  // ---------- параметры ----------

  // glide — набор ключей, которые сейчас ведёт автоматизация: они не прыгают,
  // а плавно скользят к новому значению примерно за длительность шага.
  applyParams(st, immediate = false, glide = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const tc = immediate ? 0.001 : 0.03;
    const glideTc = this.stepDur * 0.4;
    const set = (param, v, c = tc) => param.setTargetAtTime(v, t, c);
    const tcOf = (key, base = tc) => (glide && glide.has(key) ? Math.max(base, glideTc) : base);
    const k = st.k;
    const anySolo = st.solo[0] || st.solo[1];

    this.voices.forEach((v, i) => {
      const p = (name) => k[i + '.' + name];
      const c = (name, base) => tcOf(i + '.' + name, base);
      set(v.filter.frequency, 200 + p('cutoff') * 7800, c('cutoff'));
      set(v.chorusWet.gain, p('depth') * 0.75, c('depth'));
      v.lfoDepth.forEach((g) => set(g.gain, p('depth') * 0.0045, c('depth')));
      set(v.delay.delayTime, Math.max(0.03, p('time') * 0.6), immediate ? 0.001 : c('time', 0.12));
      set(v.delaySend.gain, p('time') < 0.02 ? 0 : 0.32);
      set(v.verbSend.gain, Math.min(1, p('space') * 1.1) * 0.75, c('space'));
      set(v.pan.pan, (k[i + '.pan'] - 0.5) * 2, c('pan'));
      set(v.vol.gain, Math.pow(k[i + '.vol'], 2), c('vol'));
      set(v.mute.gain, st.mute[i] || (anySolo && !st.solo[i]) ? 0 : 1, 0.015);
      this.scheduleImpulse(i, p('space'));
    });

    set(this.sky.pan.pan, (k['2.pan'] - 0.5) * 2, tcOf('2.pan'));
    set(this.sky.vol.gain, Math.pow(k['2.vol'], 2), tcOf('2.vol'));
    set(this.sky.mute.gain, anySolo ? 0 : 1, 0.015);
  }

  // Пересчёт хвоста ревербератора — с задержкой, чтобы не дёргать при вращении ручки
  scheduleImpulse(i, space) {
    const secs = Math.round((0.5 + space * 6) * 10) / 10;
    if (this.irValues[i] === secs) return;
    this.irValues[i] = secs;
    clearTimeout(this.irTimers[i]);
    const apply = () => (this.voices[i].verb.buffer = makeImpulse(this.ctx, secs));
    if (!this.voices[i].verb.buffer) apply();
    else this.irTimers[i] = setTimeout(apply, 220);
  }

  // ---------- транспорт ----------

  setPlaying(playing, fromStep = 0) {
    if (!this.ctx) return;
    this.playing = playing;
    const t = this.ctx.currentTime;
    if (playing) {
      this.nextStep = fromStep % STEPS;
      this.nextTime = t + 0.06;
      this.queue = [];
      this.startDrone(this.chord, t + 0.02);
    } else {
      this.queue = [];
      this.stopDrone(t);
    }
  }

  tick() {
    if (!this.playing) return;
    const st = this.getState();
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      if (this.nextStep === 0 && this.hasPlayedOnce) {
        this.bar++;
        this.startDrone(this.chord, this.nextTime);
      }
      this.hasPlayedOnce = true;
      this.scheduleStep(this.nextStep, this.nextTime, st);
      this.queue.push({ step: this.nextStep, bar: this.bar, time: this.nextTime });
      this.nextTime += this.stepDur;
      this.nextStep = (this.nextStep + 1) % STEPS;
    }
  }

  // Синхронизация картинки со звуком
  draw = () => {
    const now = this.ctx.currentTime;
    let last = null;
    while (this.queue.length && this.queue[0].time <= now) last = this.queue.shift();
    if (last !== null && this.onStep) this.onStep(last.step, last.bar);
    this.raf = requestAnimationFrame(this.draw);
  };

  scheduleStep(j, t, st) {
    const chord = this.chord;
    [0, 1].forEach((i) => {
      if (!st.steps[i][j]) return;
      // нота держится до следующей звезды этого голоса (не больше половины такта)
      let gap = 1;
      while (gap < 8 && !st.steps[i][(j + gap) % STEPS]) gap++;
      this.playNote(i, noteFor(i, j, chord), t, gap * this.stepDur * 0.92, st);
    });
    // искорки неба
    if (Math.random() < 0.14) {
      const pcs = chord.pcs;
      const pool = SPARKLE.filter((m) => pcs.includes(m % 12) && m >= 86);
      const m = pool[Math.floor(Math.random() * pool.length)];
      this.bell(m, t + Math.random() * this.stepDur, 0.035, 1.6, this.sky.sparkle, Math.random() * 1.6 - 0.8);
    }
  }

  // ---------- синтез голосов ----------

  playNote(i, midi, t, gate, st, levelMul = 1) {
    const ctx = this.ctx;
    const k = st.k;
    const p = (name) => k[i + '.' + name];
    const type = WAVE_TYPE[st.wave[i]];
    const f = mtof(midi);

    const a = 0.004 + p('атака') * 2;
    const d = 0.01 + p('спад') * 2;
    const s = p('уровень');
    const r = 0.03 + p('затухание') * 2;
    const peak = (i === 0 ? 0.2 : 0.15) * WAVE_LEVEL[type] * levelMul;

    // огибающая громкости (ADSR), с честным расчётом уровня на момент отпускания
    const env = ctx.createGain();
    const g = env.gain;
    const levelAt = (x) => (x < a ? (peak * x) / a : x < a + d ? peak * (1 - ((1 - s) * (x - a)) / d) : peak * s);
    g.setValueAtTime(0, t);
    if (gate <= a) g.linearRampToValueAtTime(levelAt(gate), t + gate);
    else {
      g.linearRampToValueAtTime(peak, t + a);
      if (gate <= a + d) g.linearRampToValueAtTime(levelAt(gate), t + gate);
      else {
        g.linearRampToValueAtTime(peak * s, t + a + d);
        g.setValueAtTime(peak * s, t + gate);
      }
    }
    g.setTargetAtTime(0, t + gate, r / 4);
    const end = t + gate + r + 0.1;

    // «Изинг дымки»: фильтр каждой ноты раскрывается по выбранной кривой
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    const cutoff = 200 + p('cutoff') * 7800;
    const f0 = Math.max(70, cutoff * 0.25);
    const f1 = Math.min(18000, cutoff * 4);
    const ease = EASE_FN[st.ease] || EASE_FN.плавно;
    nf.Q.value = st.ease === 'упруго' ? 7 : 1.2;
    const dur = clamp(a + d, 0.12, 3);
    const curve = new Float32Array(48);
    for (let n = 0; n < curve.length; n++) {
      curve[n] = clamp(f0 * Math.pow(f1 / f0, ease(n / (curve.length - 1))), 40, 20000);
    }
    nf.frequency.setValueCurveAtTime(curve, t, dur);
    nf.connect(env).connect(this.voices[i].input);

    const oscs = [];
    const osc = (freq, wave, detune, gain, decay) => {
      const o = ctx.createOscillator();
      o.type = wave;
      o.frequency.value = freq;
      o.detune.value = detune;
      const og = ctx.createGain();
      og.gain.value = gain;
      if (decay) {
        og.gain.setValueAtTime(gain, t);
        og.gain.setTargetAtTime(0, t + 0.005, decay);
      }
      o.connect(og).connect(nf);
      o.start(t);
      o.stop(end);
      oscs.push(o);
    };

    if (i === 0) {
      // Звезда — челеста: основной тон + звонкие обертоны с быстрым угасанием
      osc(f, type, 0, 1);
      osc(f * 2, 'sine', 3, 0.45, 0.25);
      osc(f * 3.01, 'sine', 0, 0.18, 0.09);
    } else {
      // Облако — мягкий пэд из трёх слегка расстроенных генераторов + суб-октава
      osc(f, type, -9, 0.55);
      osc(f, type, 9, 0.55);
      osc(f / 2, 'sine', 0, 0.35);
    }
    oscs[0].onended = () => nf.disconnect();
  }

  // Простой колокольчик (искорки, пыль, звуки интерфейса)
  bell(midi, t, level, decay, dest, panV = 0) {
    const ctx = this.ctx;
    const f = mtof(midi);
    const p = ctx.createStereoPanner();
    p.pan.value = panV;
    p.connect(dest || this.sfx);
    const out = ctx.createGain();
    out.connect(p);
    [
      [1, level, decay],
      [2.76, level * 0.35, decay * 0.35],
      [5.4, level * 0.12, decay * 0.15],
    ].forEach(([mul, lv, dc]) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * mul;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(lv, t + 0.004);
      g.gain.setTargetAtTime(0, t + 0.004, dc / 4);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + dc + 0.2);
    });
    setTimeout(() => p.disconnect(), (t - ctx.currentTime + decay + 0.5) * 1000);
  }

  // ---------- небо: дрон ----------

  startDrone(chord, t) {
    this.stopDrone(t);
    const ctx = this.ctx;
    this.drone = chord.drone.map((m, n) => {
      const o = ctx.createOscillator();
      o.type = n < 2 ? 'triangle' : 'sine';
      o.frequency.value = mtof(m);
      o.detune.value = (Math.random() - 0.5) * 10;
      const vib = ctx.createOscillator();
      vib.frequency.value = 0.15 + Math.random() * 0.2;
      const vg = ctx.createGain();
      vg.gain.value = 4;
      vib.connect(vg).connect(o.detune);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.setTargetAtTime(n < 2 ? 0.07 : 0.045, t, 0.9);
      o.connect(g).connect(this.sky.input);
      o.start(t);
      vib.start(t);
      return { o, vib, g };
    });
  }

  stopDrone(t) {
    this.drone.forEach(({ o, vib, g }) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0, t, 0.8);
      o.stop(t + 5);
      vib.stop(t + 5);
    });
    this.drone = [];
  }

  // ---------- звуки интерфейса ----------

  now() {
    return this.ctx.currentTime + 0.01;
  }

  /** Предпрослушка звезды при включении шага — нота ровно той высоты, что будет в секвенции. */
  previewStep(i, j) {
    if (!this.ctx) return;
    const st = this.getState();
    this.playNote(i, noteFor(i, j, this.chord), this.now(), i === 0 ? 0.18 : 0.4, st, 0.8);
  }

  /** Тихий «вздох» при гашении звезды. */
  puff() {
    if (!this.ctx) return;
    this.bell(62, this.now(), 0.03, 0.4, this.sfx);
  }

  /** Короткая фраза голосом — при смене волны, выборе голоса, изинга. */
  previewVoice(i) {
    if (!this.ctx) return;
    const st = this.getState();
    const t = this.now();
    // восходящая фраза из трёх разных нот голоса в текущем аккорде
    const notes = [...new Set([0, 4, 6, 9, 12].map((j) => noteFor(i, j, this.chord)))].sort((x, y) => x - y).slice(0, 3);
    notes.forEach((m, n) => this.playNote(i, m, t + n * 0.11, i === 0 ? 0.2 : 0.5, st, 0.7));
  }

  /** Перезвон на кнопке «играть / пауза». */
  chime(up) {
    if (!this.ctx) return;
    const t = this.now();
    const seq = up ? [81, 86, 90, 93] : [93, 90, 86, 81];
    seq.forEach((m, n) => this.bell(m, t + n * 0.07, 0.07, 1.4, this.sfx, (n - 1.5) * 0.3));
  }

  /** Лёгкий «пинг» для мелких кнопок. */
  ping(midi = 93) {
    if (!this.ctx) return;
    this.bell(midi, this.now(), 0.05, 0.8, this.sfx);
  }

  /** «Звёздная пыль»: взмах волшебной палочки — каскад колокольчиков и мерцающий шлейф. */
  stardust() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = this.now();
    SPARKLE.forEach((m, n) => {
      const jitter = Math.random() * 0.015;
      this.bell(m, t + n * 0.045 + jitter, 0.06 * (1 - n / 22), 1.8, this.sfx, -0.9 + (n / (SPARKLE.length - 1)) * 1.8);
    });
    // шелест пыльцы: шум через полосовой фильтр, уходящий вверх
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let n = 0; n < len; n++) d[n] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.15);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(3000, t);
    bp.frequency.exponentialRampToValueAtTime(11000, t + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.15);
    g.gain.setTargetAtTime(0, t + 0.5, 0.35);
    const p = ctx.createStereoPanner();
    p.pan.setValueAtTime(-0.8, t);
    p.pan.linearRampToValueAtTime(0.8, t + 1.2);
    src.connect(bp).connect(g).connect(p).connect(this.sfx);
    src.start(t);
    src.stop(t + 2);
  }

  dispose() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    this.irTimers.forEach(clearTimeout);
    if (this.ctx) this.ctx.close();
    this.ctx = null;
  }
}

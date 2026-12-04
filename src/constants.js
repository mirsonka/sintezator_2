export const BPM = 112;
export const STEPS = 16;
// Автоматизация записывается на петлю в 4 такта — ровно один круг аккордов
export const AUTO_BARS = 4;
export const AUTO_LEN = STEPS * AUTO_BARS;

export const WAVES = ['синус', 'треугольник', 'пила', 'меандр'];
export const EASES = ['линейно', 'разгон', 'торможение', 'плавно', 'упруго'];

const num = (v, d) => v.toFixed(d).replace('.', ',');
const ms = (v) => Math.round(v * 2000) + ' мс';

export const ENV = [
  { p: 'атака', f: ms },
  { p: 'спад', f: ms },
  { p: 'уровень', f: (v) => Math.round(v * 100) + '%' },
  { p: 'затухание', f: ms },
];

export const FX = [
  { p: 'cutoff', n: 'Дымка', t: 'фильтр', f: (v) => num((200 + v * 7800) / 1000, 1) + ' кГц' },
  { p: 'depth', n: 'Мерцание', t: 'хорус', f: (v) => Math.round(v * 100) + '%' },
  { p: 'time', n: 'Эхо', t: 'дилей', f: (v) => Math.round(v * 600) + ' мс' },
  { p: 'space', n: 'Сияние', t: 'реверб', f: (v) => num(v * 6, 1) + ' с' },
];

export const VOICES = [
  { roman: 'I', name: 'Звезда', chan: 'КАНАЛ Л' },
  { roman: 'II', name: 'Облако', chan: 'КАНАЛ П' },
];

export const CHANNELS = ['Звезда', 'Облако', 'Небо'];

export const panFormat = (v) =>
  v < 0.47 ? 'Л' + Math.round((0.5 - v) * 200) : v > 0.53 ? 'П' + Math.round((v - 0.5) * 200) : 'Ц';

export const initialState = {
  playing: false,
  step: 0,
  voice: 0,
  ease: 'плавно',
  steps: [
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    [0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 1],
  ].map((r) => r.map(Boolean)),
  wave: ['треугольник', 'синус'],
  mute: [false, false],
  solo: [false, false],
  k: {
    '0.атака': 0.08, '0.спад': 0.35, '0.уровень': 0.6, '0.затухание': 0.45,
    '0.cutoff': 0.55, '0.depth': 0.3, '0.time': 0.5, '0.space': 0.65,
    '1.атака': 0.4, '1.спад': 0.5, '1.уровень': 0.8, '1.затухание': 0.75,
    '1.cutoff': 0.35, '1.depth': 0.7, '1.time': 0.25, '1.space': 0.85,
    '0.vol': 0.78, '1.vol': 0.62, '2.vol': 0.85,
    '0.pan': 0.25, '1.pan': 0.75, '2.pan': 0.5,
  },
};

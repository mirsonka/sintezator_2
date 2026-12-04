// Музыкальная теория «Селестины»: ре-лидийский лад — светлый, «сказочный»,
// с характерной повышенной IV ступенью (G#), которая звучит как волшебство.

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Один такт (16 шагов) = один аккорд. Прогрессия по кругу.
export const CHORDS = [
  { name: 'Dmaj9', pcs: [2, 6, 9, 1, 4], drone: [38, 45, 52, 54, 61] },
  { name: 'Bm9', pcs: [11, 2, 6, 9, 1], drone: [35, 42, 49, 50, 57] },
  { name: 'Gmaj9♯11', pcs: [7, 11, 2, 6, 1], drone: [43, 50, 54, 57, 61] },
  { name: 'Asus', pcs: [9, 11, 2, 4, 6], drone: [45, 52, 57, 59, 62] },
];

// Регистры голосов: Звезда звенит высоко, Облако плывёт ниже.
export const VOICE_BASE = [74, 57];
const NOTES_PER_VOICE = 8;

function ladder(base, pcs) {
  const out = [];
  for (let m = base; out.length < NOTES_PER_VOICE; m++) if (pcs.includes(((m % 12) + 12) % 12)) out.push(m);
  return out;
}

// Та же формула, по которой нарисовано созвездие шагов.
export const stepY = (voice, j) => Math.round(27 + Math.sin(j * 0.8 + voice * 2) * 22);

// Чем выше звезда на экране — тем выше нота.
export function noteFor(voice, j, chord) {
  const h = (49 - stepY(voice, j)) / 44; // 0 (низ) … 1 (верх)
  const notes = ladder(VOICE_BASE[voice], chord.pcs);
  return notes[Math.max(0, Math.min(notes.length - 1, Math.round(h * (notes.length - 1))))];
}

// Пентатоника ре-лидийского лада для искорок и пыли
export const SPARKLE = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98, 100, 102, 105];

// Изинг дымки — форма развёртки фильтра в каждой ноте
export const EASE_FN = {
  линейно: (x) => x,
  разгон: (x) => x * x * x,
  торможение: (x) => 1 - Math.pow(1 - x, 3),
  плавно: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  упруго: (x) => {
    if (x === 0 || x === 1) return x;
    return Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
};

export const WAVE_TYPE = { синус: 'sine', треугольник: 'triangle', пила: 'sawtooth', меандр: 'square' };
// Пила и меандр громче на слух — выравниваем
export const WAVE_LEVEL = { sine: 1, triangle: 0.9, sawtooth: 0.45, square: 0.4 };

// 走音大偵探：一段由低到高的五個音，其中一個走音，撥出是哪一條。
// 作答弦一樣長、依序排列（長度會洩漏答案）。
const OFFSET_BY_LEVEL = { 1: 3, 2: 2, 3: 1 }; // 走掉幾個半音
const STEP_MS = 600;

export function detective({ scale, root = 0, rng = Math.random }) {
  const pool = [];
  for (let s = 0; s <= 24; s++) if (scale.includes(s % 12)) pool.push(48 + root + s);
  return {
    id: 'detective',
    answerType: 'pluck',
    questions: 5,
    maxTries: 2,
    maxLevel: 3,
    newQuestion(level) {
      const start = Math.floor(rng() * (pool.length - 5 + 1));
      const notes = pool.slice(start, start + 5);
      const wrongIndex = Math.floor(rng() * 5);
      const off = OFFSET_BY_LEVEL[Math.min(3, Math.max(1, level))] * (rng() < 0.5 ? -1 : 1);
      const played = notes.map((m, i) => (i === wrongIndex ? m + off : m));
      return { notes, played, wrongIndex };
    },
    judge: (q, index) => ({ correct: index === q.wrongIndex, hint: null }),
    promptNotes: (q) => q.played.map((midi, i) => ({ midi, at: i * STEP_MS, key: i })),
    promptMs: (q) => q.played.length * STEP_MS + 700,
    layout(q, W, H) {
      const n = q.notes.length;
      const x0 = W * 0.25, x1 = W * 0.75;
      return q.notes.map((midi, i) => {
        const x = x0 + ((x1 - x0) * i) / (n - 1);
        return { key: i, label: String(i + 1), midi: q.played[i], a: { x, y: H * 0.32 }, b: { x, y: H * 0.68 } };
      });
    },
  };
}

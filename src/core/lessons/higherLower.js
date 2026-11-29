// 高低比一比：兩條弦各響一次，撥比較高的那條。
// 作答弦一樣長（長度會洩漏答案）；作答後才讓它們變回真正的長度。
const GAP_BY_LEVEL = { 1: [7, 12], 2: [3, 6], 3: [1, 2] }; // 兩音相差的半音數

export function higherLower({ root = 0, rng = Math.random } = {}) {
  const base = 48 + root, top = 72 + root;
  return {
    id: 'higherLower',
    answerType: 'pluck',
    questions: 6,
    maxTries: 1,
    maxLevel: 3,
    newQuestion(level) {
      const [lo, hi] = GAP_BY_LEVEL[Math.min(3, Math.max(1, level))];
      const gap = lo + Math.floor(rng() * (hi - lo + 1));
      const low = base + Math.floor(rng() * (top - gap - base + 1));
      const [a, b] = rng() < 0.5 ? [low, low + gap] : [low + gap, low];
      return { a, b, answer: a > b ? 'a' : 'b' };
    },
    judge: (q, key) => ({ correct: key === q.answer, hint: null }),
    promptNotes: (q) => [{ midi: q.a, at: 0, key: 'a' }, { midi: q.b, at: 800, key: 'b' }],
    promptMs: () => 2000,
    layout(q, W, H) {
      const y0 = H * 0.3, y1 = H * 0.7;
      return [
        { key: 'a', label: '第一個', midi: q.a, a: { x: W * 0.38, y: y0 }, b: { x: W * 0.38, y: y1 } },
        { key: 'b', label: '第二個', midi: q.b, a: { x: W * 0.62, y: y0 }, b: { x: W * 0.62, y: y1 } },
      ];
    },
  };
}

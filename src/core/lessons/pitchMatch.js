// 聽音拉弦：系統播一個目標音，玩家拉一條弦去對準它。
// 題目只出所選音階內、弦拉得出來的音（兩個八度：第三八度主音起）。
// 等級 1：第一個八度；等級 2：再加半個八度；等級 3：兩個八度。
const RANGE_BY_LEVEL = { 1: 11, 2: 17, 3: 24 }; // 從主音往上幾個半音

export function pitchMatch({ scale, root, rng = Math.random }) {
  let prev = null;
  const pool = (level) => {
    const top = RANGE_BY_LEVEL[Math.min(3, Math.max(1, level))];
    const out = [];
    for (let s = 0; s <= top; s++) if (scale.includes(s % 12)) out.push(48 + root + s);
    return out;
  };
  return {
    id: 'pitchMatch',
    answerType: 'draft', // 用拉出的弦作答
    questions: 8,
    maxTries: 3,
    maxLevel: 3,
    newQuestion(level) {
      const candidates = pool(level).filter((m) => m !== prev);
      const target = candidates[Math.floor(rng() * candidates.length)];
      prev = target;
      return { target };
    },
    // 答案：玩家拉出的弦的音（MIDI）。高了代表弦太短 → 要拉長
    judge(q, midi) {
      if (midi === q.target) return { correct: true, hint: null };
      return { correct: false, hint: midi > q.target ? 'tooHigh' : 'tooLow' };
    },
  };
}

// 音感冒險：關卡、區域、星星與解鎖
export const REGIONS = { 1: '高低森林', 2: '音高小鎮', 3: '走音工坊', 4: '節奏廣場' };

export const LEVELS = [
  { id: 'hideSeek', region: 1, name: '音高捉迷藏' },
  { id: 'higherLower', region: 1, name: '高低比一比' },
  { id: 'pitchMatch', region: 2, name: '聽音拉弦' },
  { id: 'detective', region: 3, name: '走音大偵探' },
  // 節奏：練的是另一種能力，不必先破完音高關卡；一開始就開放（open）
  { id: 'rhythmEcho', region: 4, name: '節奏回聲', open: true },
  { id: 'beatTap', region: 4, name: '跟著拍子撥', open: true },
];

// 全對 3 顆、七成以上 2 顆、四成以上 1 顆
export function starsFor({ correct, total }) {
  if (!total) return 0;
  const r = correct / total;
  return r >= 1 ? 3 : r >= 0.7 ? 2 : r >= 0.4 ? 1 : 0;
}

// 第一關一定開放；前一關拿到至少 1 顆星才開放下一關
export function isUnlocked(progress, id) {
  const i = LEVELS.findIndex((l) => l.id === id);
  if (LEVELS[i]?.open) return true;
  if (i <= 0) return i === 0;
  return (progress[LEVELS[i - 1].id] ?? 0) >= 1;
}

export function recordStars(progress, id, stars) {
  return { ...progress, [id]: Math.max(progress[id] ?? 0, stars) };
}

// 讀回的進度：只留認得的關卡與 0–3 的整數
export function normalizeProgress(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const { id } of LEVELS) {
    const v = raw[id];
    if (Number.isInteger(v) && v >= 0 && v <= 3) out[id] = v;
  }
  return out;
}

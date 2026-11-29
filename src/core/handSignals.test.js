import { describe, it, expect } from 'vitest';
import { edgeSignals, handReading } from './handSignals.js';
import { HandFSM } from './fsm/handFsm.js';
import LEFT_EDGE from './fsm/fixtures/left-edge-2026-11-29.json';

const P = (x, y) => ({ x, y });
// 一隻手的 21 個點都放在 (cx, cy) 附近，個別點可以覆寫
const handAt = (cx, cy, overrides = {}) => Array.from({ length: 21 }, (_, i) => overrides[i] ?? P(cx + i * 0.001, cy));

describe('edgeSignals：出界、指尖離邊緣多遠、是否接近邊緣', () => {
  it('畫面中間：沒有出界，也不接近邊緣', () => {
    const s = edgeSignals(handAt(0.5, 0.5));
    expect(s.out.size).toBe(0);
    expect(s.nearEdge).toBe(false);
    expect(s.tipMargin).toBeGreaterThan(0.4);
  });

  it('只有小指那側出界：記下出界的點、接近邊緣；指尖離邊緣還有一段距離', () => {
    const s = edgeSignals(handAt(0.1, 0.5, { 17: P(0.01, 0.5), 20: P(-0.02, 0.5) }));
    expect([...s.out]).toEqual([17, 20]);
    expect(s.nearEdge).toBe(true);
    expect(s.tipMargin).toBeGreaterThan(0.09);
  });
});

describe('handReading', () => {
  it('指尖貼邊：暫停（atEdge）', () => {
    const raw = handAt(0.5, 0.5, { 4: P(0.01, 0.5), 8: P(0.02, 0.5) });
    const lm = raw.map((p) => P(p.x * 1000, p.y * 1000));
    expect(handReading({ raw, lm, memo: {}, t: 0 }).atEdge).toBe(true);
  });
});

// ---- 真手實測重播：拉弦時左手捏著移出畫面左邊緣再移回來 ----
// 原本的錯誤：最先出界的是小指那一側，指尖還沒碰到邊緣、沒有暫停，整隻手就偵測不到了，
// 0.25 秒後被當成離開，拉弦被取消、弦不見（使用者回報：左手移出去弦不見，右手沒事）
function replay(frames, { useNearEdge = true } = {}) {
  const fsm = new HandFSM({ enter: 0.18, exit: 0.4, holdMs: 60, releaseMs: 200, graceMs: 250 });
  const memo = {};
  const t0 = frames[0][0];
  // 開始時正捏著（錄影從拉弦中開始）
  fsm.update({ visible: true, ratio: 0.05, fist: false, t: t0 - 100 });
  fsm.update({ visible: true, ratio: 0.05, fist: false, t: t0 - 40 });
  const events = [];
  const pinchingAfterGap = [];
  let prevT = null;
  for (const [t, raw, lmPx] of frames) {
    const gap = prevT !== null && t - prevT > 100;
    if (gap) for (let u = prevT + 33; u < t; u += 33) events.push(...fsm.update({ visible: false, t: u }));
    const r = handReading({ raw: raw.map(([x, y]) => P(x, y)), lm: lmPx.map(([x, y]) => P(x, y)), memo, t });
    events.push(...fsm.update({ visible: true, atEdge: r.atEdge, nearEdge: useNearEdge && r.nearEdge, ratio: r.ratio, fist: false, t }));
    if (gap) pinchingAfterGap.push(fsm.pinching);
    prevT = t;
  }
  return { events, pinchingAfterGap };
}

describe('真手實測重播：拉弦時左手移出畫面再回來（fixtures/left-edge-2026-11-29.json）', () => {
  for (const [key, frames] of Object.entries(LEFT_EDGE.hands)) {
    it(`${key}：手消失 1–1.7 秒再回來，整段都沒有被當成離開，回來時仍在捏住`, () => {
      const { events, pinchingAfterGap } = replay(frames);
      expect(events).not.toContain('gone');
      expect(pinchingAfterGap.length).toBeGreaterThan(0);
      expect(pinchingAfterGap.every(Boolean)).toBe(true);
    });
  }

  it('對照：不看「接近邊緣」（修正前的規則），同一段資料會被當成離開', () => {
    const { events } = replay(LEFT_EDGE.hands.h4, { useNearEdge: false });
    expect(events).toContain('gone');
  });
});

import { describe, it, expect } from 'vitest';
import { LEVELS, REGIONS, starsFor, normalizeProgress, isUnlocked, recordStars } from './adventure.js';
import { higherLower } from './lessons/higherLower.js';
import { hideSeek } from './lessons/hideSeek.js';
import { detective } from './lessons/detective.js';
import { SceneFSM } from './fsm/sceneFsm.js';

const scale = [0, 2, 4, 7, 9];
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

describe('冒險進度', () => {
  it('每個關卡都屬於一個存在的區域', () => {
    for (const l of LEVELS) expect(REGIONS[l.region]).toBeTruthy();
  });

  it('星星：全對 3 顆、七成以上 2 顆、四成以上 1 顆', () => {
    expect(starsFor({ correct: 5, total: 5 })).toBe(3);
    expect(starsFor({ correct: 4, total: 5 })).toBe(2);
    expect(starsFor({ correct: 2, total: 5 })).toBe(1);
    expect(starsFor({ correct: 1, total: 5 })).toBe(0);
    expect(starsFor({ correct: 0, total: 0 })).toBe(0);
  });

  it('第一關一定開放；前一關拿到星星才開放下一關', () => {
    const [a, b, c] = LEVELS.map((l) => l.id);
    expect(isUnlocked({}, a)).toBe(true);
    expect(isUnlocked({}, b)).toBe(false);
    expect(isUnlocked({ [a]: 1 }, b)).toBe(true);
    expect(isUnlocked({ [a]: 1 }, c)).toBe(false);
  });

  it('記錄星星只保留最好的成績', () => {
    const id = LEVELS[0].id;
    expect(recordStars({ [id]: 2 }, id, 1)[id]).toBe(2);
    expect(recordStars({ [id]: 2 }, id, 3)[id]).toBe(3);
  });

  it('讀回的進度不合法時丟掉不合法的部分', () => {
    const id = LEVELS[0].id;
    expect(normalizeProgress(null)).toEqual({});
    expect(normalizeProgress('x')).toEqual({});
    expect(normalizeProgress({ [id]: 2, nope: 3, [LEVELS[1].id]: 9 })).toEqual({ [id]: 2 });
  });
});

describe('高低比一比', () => {
  it('兩個音不同，答案是比較高的那條；音程隨等級縮小', () => {
    for (let level = 1; level <= 3; level++) {
      const ex = higherLower({ scale, root: 0 });
      for (let n = 0; n < 50; n++) {
        const q = ex.newQuestion(level, n);
        expect(q.a).not.toBe(q.b);
        expect(q.answer).toBe(q.a > q.b ? 'a' : 'b');
        const gap = Math.abs(q.a - q.b);
        const [lo, hi] = { 1: [7, 12], 2: [3, 6], 3: [1, 2] }[level];
        expect(gap).toBeGreaterThanOrEqual(lo);
        expect(gap).toBeLessThanOrEqual(hi);
        expect(Math.min(q.a, q.b)).toBeGreaterThanOrEqual(48);
        expect(Math.max(q.a, q.b)).toBeLessThanOrEqual(72);
      }
    }
  });

  it('判定與題目播放順序', () => {
    const ex = higherLower({ scale, root: 0 });
    expect(ex.judge({ answer: 'a' }, 'a').correct).toBe(true);
    expect(ex.judge({ answer: 'a' }, 'b').correct).toBe(false);
    const notes = ex.promptNotes({ a: 50, b: 60 });
    expect(notes.map((n) => [n.midi, n.key])).toEqual([[50, 'a'], [60, 'b']]);
    expect(notes[1].at).toBeGreaterThan(notes[0].at);
  });

  it('作答弦一樣長（長度不能洩漏答案）', () => {
    const ex = higherLower({ scale, root: 0 });
    const ss = ex.layout({ a: 50, b: 60 }, 1440, 700);
    const len = (s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    expect(ss.map((s) => s.key)).toEqual(['a', 'b']);
    expect(len(ss[0])).toBeCloseTo(len(ss[1]));
  });
});

describe('音高捉迷藏', () => {
  it('越接近越熱', () => {
    const ex = hideSeek({ scale, root: 0 });
    const q = { target: 60 };
    expect(ex.liveHint(q, 60)).toBe('found');
    expect(ex.liveHint(q, 62)).toBe('hot');
    expect(ex.liveHint(q, 55)).toBe('warm');
    expect(ex.liveHint(q, 48)).toBe('cold');
  });

  it('題目在音階內、判定和聽音拉弦相同', () => {
    const ex = hideSeek({ scale, root: 0 });
    const q = ex.newQuestion(1, 0);
    expect(scale).toContain(q.target % 12);
    expect(ex.judge(q, q.target).correct).toBe(true);
    expect(ex.answerType).toBe('draft');
  });
});

describe('走音大偵探', () => {
  it('旋律裡剛好一個音走掉，走掉的幅度隨等級縮小', () => {
    for (let level = 1; level <= 3; level++) {
      const ex = detective({ scale, root: 0 });
      for (let n = 0; n < 50; n++) {
        const q = ex.newQuestion(level, n);
        expect(q.played).toHaveLength(q.notes.length);
        const diffs = q.played.map((m, i) => m - q.notes[i]).filter((d) => d !== 0);
        expect(diffs).toHaveLength(1);
        expect(q.played[q.wrongIndex]).not.toBe(q.notes[q.wrongIndex]);
        expect(Math.abs(diffs[0])).toBe({ 1: 3, 2: 2, 3: 1 }[level]);
      }
    }
  });

  it('正確的旋律都在音階內、由低到高', () => {
    const ex = detective({ scale, root: 2 });
    const q = ex.newQuestion(1, 0);
    for (let i = 1; i < q.notes.length; i++) expect(q.notes[i]).toBeGreaterThan(q.notes[i - 1]);
    for (const m of q.notes) expect(scale).toContain((m - 2) % 12);
  });

  it('判定：撥走掉的那一條才對；作答弦等長並依序排列', () => {
    const ex = detective({ scale, root: 0, rng: seq([0.1, 0.5, 0.9]) });
    const q = ex.newQuestion(1, 0);
    expect(ex.judge(q, q.wrongIndex).correct).toBe(true);
    expect(ex.judge(q, (q.wrongIndex + 1) % q.notes.length).correct).toBe(false);
    const ss = ex.layout(q, 1440, 700);
    expect(ss.map((s) => s.key)).toEqual(q.notes.map((_, i) => i));
    for (let i = 1; i < ss.length; i++) expect(ss[i].a.x).toBeGreaterThan(ss[i - 1].a.x);
  });
});

describe('SceneFSM：巢狀場景（選單 → 冒險地圖 → 關卡）', () => {
  const tree = { menu: ['free', 'adventure'], adventure: ['lvA', 'lvB'] };
  it('只能選目前場景的子場景；返回回到上一層', () => {
    const s = new SceneFSM(tree);
    expect(s.send('select:lvA')).toBe(false);
    expect(s.send('select:adventure')).toBe(true);
    expect(s.send('select:free')).toBe(false);
    expect(s.send('select:lvB')).toBe(true);
    expect(s.send('back')).toBe(true);
    expect(s.state).toBe('adventure');
    expect(s.send('back')).toBe(true);
    expect(s.state).toBe('menu');
    expect(s.send('back')).toBe(false);
  });

  it('陣列寫法等同選單底下的模式（舊用法相容）', () => {
    const s = new SceneFSM(['free']);
    expect(s.send('select:free')).toBe(true);
    expect(s.send('back')).toBe(true);
  });
});

describe('節奏回聲：一開始就開放', () => {
  it('沒有任何進度也能玩；其他關卡照舊要前一關有星星', () => {
    expect(isUnlocked({}, 'rhythmEcho')).toBe(true);
    expect(isUnlocked({}, 'higherLower')).toBe(false);
    expect(isUnlocked({}, 'hideSeek')).toBe(true);
  });
});

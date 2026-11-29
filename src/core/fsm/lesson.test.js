import { describe, it, expect } from 'vitest';
import { SceneFSM } from './sceneFsm.js';
import { LessonFSM } from './lessonFsm.js';
import { DwellButton } from '../dwell.js';
import { pitchMatch } from '../lessons/pitchMatch.js';
import { menuStrings } from '../menu.js';

// ---- 場景 ----
describe('SceneFSM：選單 ⇄ 各模式', () => {
  const SCENES = ['free', 'pitchMatch'];
  const table = {
    menu: { 'select:free': 'free', 'select:pitchMatch': 'pitchMatch', 'select:nope': null, back: null },
    free: { 'select:free': null, 'select:pitchMatch': null, back: 'menu' },
    pitchMatch: { 'select:free': null, 'select:pitchMatch': null, back: 'menu' },
  };
  for (const [from, row] of Object.entries(table)) {
    for (const [ev, to] of Object.entries(row)) {
      it(`${from} + ${ev} → ${to ?? `${from}（拒絕）`}`, () => {
        const changes = [];
        const s = new SceneFSM(SCENES, (next, prev) => changes.push([prev, next]));
        if (from !== 'menu') s.send(`select:${from}`);
        changes.length = 0;
        expect(s.send(ev)).toBe(Boolean(to));
        expect(s.state).toBe(to ?? from);
        expect(changes).toEqual(to ? [[from, to]] : []);
      });
    }
  }
});

describe('SceneFSM：開場（title）', () => {
  it('從開場開始時：只能用 start 進入選單，之後不會再回到開場', () => {
    const s = new SceneFSM(['free'], () => {}, 'title');
    expect(s.state).toBe('title');
    expect(s.send('select:free')).toBe(false);
    expect(s.send('back')).toBe(false);
    expect(s.send('start')).toBe(true);
    expect(s.state).toBe('menu');
    expect(s.send('start')).toBe(false);
    s.send('select:free');
    s.send('back');
    expect(s.state).toBe('menu');
  });

  it('預設從選單開始（第一次點擊開始的情況）', () => {
    expect(new SceneFSM(['free']).state).toBe('menu');
  });
});

// ---- 懸停按鈕 ----
describe('DwellButton：指尖停留一段時間才觸發', () => {
  it('停滿時間觸發一次，離開才能再觸發', () => {
    const b = new DwellButton({ dwellMs: 800 });
    expect(b.update(true, 0)).toEqual({ progress: 0, fired: false });
    expect(b.update(true, 400).progress).toBeCloseTo(0.5);
    expect(b.update(true, 800)).toEqual({ progress: 1, fired: true });
    expect(b.update(true, 2000).fired).toBe(false);
    b.update(false, 2100);
    b.update(true, 2200);
    expect(b.update(true, 3000).fired).toBe(true);
  });

  it('中途離開重新計時', () => {
    const b = new DwellButton({ dwellMs: 800 });
    b.update(true, 0);
    b.update(true, 500);
    expect(b.update(false, 600)).toEqual({ progress: 0, fired: false });
    b.update(true, 700);
    expect(b.update(true, 1400).fired).toBe(false);
  });
});

// ---- 練習框架 ----
// 測試用的練習：答案等於題目數字就對
const echoLesson = {
  maxTries: 2,
  questions: 3,
  newQuestion: (level, n) => ({ value: n, level }),
  judge: (q, answer) => ({ correct: answer === q.value, hint: answer > q.value ? 'high' : 'low' }),
};
const TIMING = { introMs: 100, promptMs: 200, feedbackMs: 300 };

describe('LessonFSM：說明 → 出題 → 作答 → 回饋 → 結算', () => {
  it('完整流程與計分', () => {
    const l = new LessonFSM(echoLesson, TIMING);
    l.start(0);
    expect(l.state).toBe('intro');
    l.tick(100);
    expect(l.state).toBe('prompt');
    expect(l.question.value).toBe(0);
    l.tick(300);
    expect(l.state).toBe('attempt');
    expect(l.answer(0, 350)).toMatchObject({ correct: true });
    expect(l.state).toBe('feedback');
    l.tick(650);
    expect(l.state).toBe('prompt');
    expect(l.question.value).toBe(1);
    l.tick(850);
    l.answer(1, 900);
    l.tick(1200);
    l.tick(1400);
    l.answer(2, 1450);
    l.tick(1750);
    expect(l.state).toBe('summary');
    expect(l.score).toEqual({ correct: 3, total: 3 });
  });

  it('答錯：還有機會就回到作答；用完機會就換下一題', () => {
    const l = new LessonFSM(echoLesson, TIMING);
    l.start(0);
    l.tick(100);
    l.tick(300);
    expect(l.answer(5, 310)).toMatchObject({ correct: false, hint: 'high', triesLeft: 1 });
    l.tick(610);
    expect(l.state).toBe('attempt'); // 再試一次，不重新出題
    expect(l.question.value).toBe(0);
    expect(l.answer(-1, 620)).toMatchObject({ correct: false, hint: 'low', triesLeft: 0, reveal: true });
    l.tick(920);
    expect(l.state).toBe('prompt');
    expect(l.question.value).toBe(1);
    expect(l.score).toEqual({ correct: 0, total: 1 });
  });

  it('題目可以自訂播放時間（例如五個音的旋律比較長）', () => {
    const l = new LessonFSM({ ...echoLesson, promptMs: () => 1000 }, TIMING);
    l.start(0);
    l.tick(100);
    l.tick(400);
    expect(l.state).toBe('prompt'); // 預設 200ms 早就過了，但這題要 1000ms
    l.tick(1100);
    expect(l.state).toBe('attempt');
  });

  it('不在作答階段的答案一律忽略', () => {
    const l = new LessonFSM(echoLesson, TIMING);
    l.start(0);
    expect(l.answer(0, 10)).toBeNull(); // intro
    l.tick(100);
    expect(l.answer(0, 110)).toBeNull(); // prompt
    expect(l.state).toBe('prompt');
  });

  it('再聽一次：作答中可以回到出題（重播），不換題', () => {
    const l = new LessonFSM(echoLesson, TIMING);
    l.start(0);
    l.tick(100);
    l.tick(300);
    expect(l.replay(400)).toBe(true);
    expect(l.state).toBe('prompt');
    expect(l.question.value).toBe(0);
    l.tick(600);
    expect(l.state).toBe('attempt');
  });

  it('難度：連續答對 3 題升級；答錯（用完機會）降級，不低於 1', () => {
    const lesson = { ...echoLesson, questions: 10, maxTries: 1 };
    const l = new LessonFSM(lesson, TIMING);
    l.start(0);
    let t = 0;
    const play = (right) => {
      t += 1000; l.tick(t); // → prompt 或下一題
      t += 1000; l.tick(t); // → attempt
      l.answer(right ? l.question.value : -99, t);
      t += 1000; l.tick(t); // 回饋結束
    };
    t = 100; l.tick(t);
    expect(l.level).toBe(1);
    play(true); play(true); play(true);
    expect(l.level).toBe(2);
    play(false);
    expect(l.level).toBe(1);
    play(false);
    expect(l.level).toBe(1);
  });

  it('隨機壓力測試：任意順序的操作都不會進入不合法狀態', () => {
    let seed = 7;
    const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const STATES = ['idle', 'intro', 'prompt', 'attempt', 'feedback', 'summary'];
    for (let run = 0; run < 50; run++) {
      const l = new LessonFSM({ ...echoLesson, questions: 5 }, TIMING);
      let t = 0;
      if (r() < 0.9) l.start(0);
      for (let i = 0; i < 300; i++) {
        t += Math.floor(r() * 250);
        const op = r();
        if (op < 0.5) l.tick(t);
        else if (op < 0.8) l.answer(Math.floor(r() * 6) - 1, t);
        else if (op < 0.95) l.replay(t);
        else l.start(t);
        expect(STATES).toContain(l.state);
        expect(l.score.correct).toBeLessThanOrEqual(l.score.total);
        expect(l.level).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

// ---- 聽音拉弦 ----
describe('聽音拉弦：出題與判定', () => {
  const scale = [0, 2, 4, 7, 9];
  it('題目一定在音階內、在弦能拉出的音域內（兩個八度）', () => {
    for (let level = 1; level <= 3; level++) {
      for (let root = 0; root < 12; root++) {
        const ex = pitchMatch({ scale, root });
        for (let n = 0; n < 50; n++) {
          const q = ex.newQuestion(level, n);
          const deg = (((q.target - root) % 12) + 12) % 12;
          expect(scale).toContain(deg);
          expect(q.target).toBeGreaterThanOrEqual(48 + root);
          expect(q.target).toBeLessThanOrEqual(72 + root);
        }
      }
    }
  });

  it('等級 1 只出第一個八度，等級越高音域越寬', () => {
    const ex = pitchMatch({ scale, root: 0 });
    const range = (level) => {
      const ts = Array.from({ length: 200 }, (_, n) => ex.newQuestion(level, n).target);
      return [Math.min(...ts), Math.max(...ts)];
    };
    expect(range(1)[1]).toBeLessThan(60);
    expect(range(3)[1]).toBeGreaterThan(range(1)[1]);
  });

  it('判定：音一樣就對；高了要拉長、低了要拉短', () => {
    const ex = pitchMatch({ scale, root: 0 });
    expect(ex.judge({ target: 55 }, 55)).toEqual({ correct: true, hint: null });
    expect(ex.judge({ target: 55 }, 57)).toEqual({ correct: false, hint: 'tooHigh' });
    expect(ex.judge({ target: 55 }, 52)).toEqual({ correct: false, hint: 'tooLow' });
  });

  it('連續兩題不出同一個音', () => {
    const ex = pitchMatch({ scale, root: 0 });
    let prev = null;
    for (let n = 0; n < 100; n++) {
      const q = ex.newQuestion(2, n);
      expect(q.target).not.toBe(prev);
      prev = q.target;
    }
  });
});

// ---- 選單 ----
describe('menuStrings：選項弦的位置', () => {
  it('每個選項一條水平弦，上下排列、都在畫面內、互不重疊', () => {
    const items = [{ id: 'free', label: '自由演奏' }, { id: 'pitchMatch', label: '聽音拉弦' }];
    for (const [W, H] of [[1440, 700], [390, 760]]) {
      const ss = menuStrings(items, W, H);
      expect(ss.map((s) => s.choice)).toEqual(['free', 'pitchMatch']);
      for (const s of ss) {
        expect(s.a.y).toBe(s.b.y);
        for (const p of [s.a, s.b]) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(W);
          expect(p.y).toBeGreaterThan(0);
          expect(p.y).toBeLessThan(H);
        }
      }
      for (let i = 1; i < ss.length; i++) expect(ss[i].a.y - ss[i - 1].a.y).toBeGreaterThanOrEqual(60);
    }
  });
});

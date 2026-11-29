import { describe, it, expect } from 'vitest';
import { SongPractice } from './songPractice.js';
import { TWO_TIGERS, songNotes } from './songs.js';
import { pianoKeyboardNotes, keyUnderX, keyUnderTip, degreeMidi, homeOfKey, FINGER_NAMES, crossesKey } from './piano.js';
import { noteName } from './pitch.js';
import { SCALES } from './settings.js';

const DO = 3; // 9 個鍵裡 Do 是第 4 個（低 Sol 低 La 低 Ti Do …）

describe('連續的鍵盤：低 Sol 到 La 共 9 個鍵', () => {
  it('C 大調', () => {
    expect(pianoKeyboardNotes(SCALES.major.steps, 0).map((m) => noteName(m))).toEqual(['G3', 'A3', 'B3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4']);
  });
  it('F 大調：Fa 是 B♭', () => {
    expect(pianoKeyboardNotes(SCALES.major.steps, 5).map((m) => noteName(m, { flats: true }))).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B♭4', 'C5', 'D5']);
  });
  it('負的級數往低八度', () => {
    expect(degreeMidi(SCALES.major.steps, 0, -1)).toBe(59); // 低 Ti
  });
  it('指尖在哪個鍵的正上方就是哪個鍵；鍵外是 -1', () => {
    const rects = [0, 1, 2].map((i) => ({ x: 100 + i * 80, w: 76 }));
    expect(keyUnderX(130, rects)).toBe(0);
    expect(keyUnderX(250, rects)).toBe(1);
    expect(keyUnderX(90, rects)).toBe(-1);
    expect(keyUnderX(178, rects)).toBe(-1); // 鍵和鍵之間的縫
  });
  it('指尖要在鍵上（上下也要）：手在鍵盤上方或下方不算（使用者：手沒在鍵盤上也可以彈？）', () => {
    const rects = [0, 1, 2].map((i) => ({ x: 100 + i * 80, y: 400, w: 76, h: 100 }));
    expect(keyUnderTip({ x: 130, y: 450 }, rects)).toBe(0); // 鍵的中間
    expect(keyUnderTip({ x: 130, y: 380 }, rects)).toBe(0); // 鍵頂上方一點（0.2 鍵高）
    expect(keyUnderTip({ x: 130, y: 525 }, rects)).toBe(0); // 鍵底下方一點（0.25 鍵高）
    expect(keyUnderTip({ x: 130, y: 300 }, rects)).toBe(-1); // 鍵盤上方
    expect(keyUnderTip({ x: 130, y: 600 }, rects)).toBe(-1); // 鍵盤下方
  });
});

describe('crossesKey：指尖由上往下穿過鍵的中線就算經過那個鍵', () => {
  const r = { x: 100, y: 400, w: 80, h: 100 }; // 中線 y = 450
  it('由上往下穿過、在鍵的左右範圍內才算', () => {
    expect(crossesKey({ x: 140, y: 430 }, { x: 140, y: 470 }, r)).toBe(true);
    expect(crossesKey({ x: 140, y: 470 }, { x: 140, y: 430 }, r)).toBe(false); // 往上
    expect(crossesKey({ x: 140, y: 420 }, { x: 140, y: 440 }, r)).toBe(false); // 沒穿過
    expect(crossesKey({ x: 60, y: 430 }, { x: 60, y: 470 }, r)).toBe(false); // 在鍵外
    expect(crossesKey(null, { x: 140, y: 470 }, r)).toBe(false); // 沒有上一幀
  });
});

describe('起始位置：右手拇指放 Do，其他手指依序往右；低音 Sol 用左手拇指', () => {
  it('鍵上寫的手指', () => {
    const label = (i) => { const h = homeOfKey(i); return h ? `${h.hand}${FINGER_NAMES[h.finger]}` : null; };
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map(label)).toEqual(['L拇指', null, null, 'R拇指', 'R食指', 'R中指', 'R無名指', 'R小指', null]);
  });
  it('和譜的第一個音一致：Do 用右手拇指', () => {
    const first = songNotes(TWO_TIGERS)[0];
    expect(homeOfKey(DO)).toEqual({ hand: first.hand, finger: first.finger });
  });
});

describe('《兩隻老虎》的譜與指法', () => {
  it('每小節 4 拍、32 個音；每個音都有鋼琴指法（1–5）與左右手', () => {
    for (const bar of TWO_TIGERS.bars) expect(bar.reduce((a, x) => a + x.beats, 0)).toBe(4);
    const notes = songNotes(TWO_TIGERS);
    expect(notes).toHaveLength(32);
    for (const x of notes) {
      expect([1, 2, 3, 4, 5]).toContain(x.finger);
      expect(['L', 'R']).toContain(x.hand);
    }
  });
  it('右手拇指在 Do（五指位置）；「5 6 5 4 3 1」用 4 5 4 3 2 1；低音 Sol 是左手', () => {
    const notes = songNotes(TWO_TIGERS);
    expect(notes.slice(0, 4).map((x) => x.finger)).toEqual([1, 2, 3, 1]);
    expect(notes.slice(14, 20).map((x) => x.finger)).toEqual([4, 5, 4, 3, 2, 1]); // 第 5 小節（前面 4+4+3+3 = 14 個音）
    expect(notes[27]).toMatchObject({ d: 5, o: -1, hand: 'L' });
  });
});

describe('SongPractice：照譜練習', () => {
  it('每個音都在鍵盤上：開頭 Do Re Mi Do，結尾 Do 低Sol Do', () => {
    const p = new SongPractice(TWO_TIGERS);
    expect(p.keys).toHaveLength(32);
    expect(p.keys.slice(0, 4)).toEqual([DO, DO + 1, DO + 2, DO]);
    expect(p.keys.slice(-3)).toEqual([DO, 0, DO]);
  });

  it('按對才往下走；按錯停在原地', () => {
    const p = new SongPractice(TWO_TIGERS);
    expect(p.press(DO, 0)).toBe('ok');
    expect(p.press(8, 800)).toBe('wrong');
    expect(p.target).toBe(DO + 1);
    expect(p.press(DO + 1, 1900)).toBe('ok');
  });

  it('按錯後 1 秒內按什麼都不算（使用者：一直亂按就過了）', () => {
    const p = new SongPractice(TWO_TIGERS);
    expect(p.press(8, 0)).toBe('wrong');
    expect(p.press(DO, 300)).toBe('locked'); // 對的鍵也不算
    expect(p.press(5, 900)).toBe('locked'); // 再按錯也不會延長、不多記一次
    expect(p.mistakes).toBe(1);
    expect(p.press(DO, 1000)).toBe('ok');
  });

  it('亂按很難過：每 100ms 按一個隨便的鍵 10 秒，停 1 秒時前進的音比不停少很多', () => {
    const mash = (lockMs) => {
      const p = new SongPractice(TWO_TIGERS, undefined, { lockMs, beatMs: 0 }); // 只看按錯後的等待
      let seed = 1;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let t = 0; t < 10000; t += 100) p.press(Math.floor(rnd() * 9), t);
      return p.i;
    };
    expect(mash(1000)).toBeLessThanOrEqual(3);
    expect(mash(0)).toBeGreaterThanOrEqual(2 * Math.max(1, mash(1000)));
  });

  it('按到旁邊的鍵也停住（使用者：彈錯就先維持那個音不要跳過）', () => {
    const p = new SongPractice(TWO_TIGERS);
    for (let i = 0; i < 27; i++) p.press(p.target, i * 2000);
    expect(p.target).toBe(0); // 低 Sol
    expect(p.press(1, 60000)).toBe('wrong');
    expect(p.target).toBe(0);
  });

  it('彈完回報 done，之後不再前進；restart 從頭', () => {
    const p = new SongPractice(TWO_TIGERS);
    const results = songNotes(TWO_TIGERS).map((_, i) => p.press(p.target, i * 2000));
    expect(results.at(-1)).toBe('done');
    expect(p.press(DO, 999999)).toBe('idle');
    p.restart();
    expect(p.target).toBe(DO);
  });

  it('照節奏出現：下一個音等剛彈那個音的拍數才出現，之前按不算（使用者：要依照旋律出現）', () => {
    const p = new SongPractice(TWO_TIGERS, undefined, { beatMs: 750 });
    expect(p.ready(0)).toBe(true); // 第一個音一進來就出現
    expect(p.press(DO, 1000)).toBe('ok'); // Do（四分音符，1 拍）
    expect(p.ready(1500)).toBe(false);
    expect(p.press(DO + 1, 1500)).toBe('early'); // 還沒到 1 拍
    expect(p.target).toBe(DO + 1);
    expect(p.ready(1750)).toBe(true);
    expect(p.press(DO + 1, 5000)).toBe('ok'); // 出現後一直等，晚按也算
  });

  it('二分音符等 2 拍、八分音符等半拍', () => {
    const p = new SongPractice(TWO_TIGERS, undefined, { beatMs: 1000 });
    let t = 0;
    for (let i = 0; i < 10; i++) { t += 3000; p.press(p.target, t); } // 彈完前 10 個音，下一個是第 3 小節的 Sol（二分音符）
    expect(p.notes[p.i].beats).toBe(2);
    t += 3000; p.press(p.target, t); // 彈這個二分音符
    expect(p.ready(t + 1999)).toBe(false);
    expect(p.ready(t + 2000)).toBe(true);
    while (p.notes[p.i].beats !== 0.5) { t += 3000; p.press(p.target, t); }
    t += 3000; p.press(p.target, t); // 彈一個八分音符
    expect(p.ready(t + 499)).toBe(false);
    expect(p.ready(t + 500)).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import { SongPractice } from './songPractice.js';
import { TWO_TIGERS, songNotes } from './songs.js';
import { piano8Notes, key8OfFinger, degreeMidi } from './piano.js';
import { noteName } from './pitch.js';
import { SCALES } from './settings.js';

describe('8 個鍵：左手 低 Sol Do Re Mi，右手 Fa Sol La 高 Do', () => {
  it('C 大調', () => {
    expect(piano8Notes(SCALES.major.steps, 0).map((m) => noteName(m))).toEqual(['G3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'C5']);
  });
  it('F 大調：Fa 是 B♭', () => {
    expect(piano8Notes(SCALES.major.steps, 5).map((m) => noteName(m, { flats: true }))).toEqual(['C4', 'F4', 'G4', 'A4', 'B♭4', 'C5', 'D5', 'F5']);
  });
  it('負的級數往低八度', () => {
    expect(degreeMidi(SCALES.major.steps, 0, -1)).toBe(59); // 低 Ti
  });
  it('手在畫面左半邊彈左組、右半邊彈右組；組內照指根左右順序', () => {
    const hand = (wristX, xs) => { const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 })); lm[0] = { x: wristX, y: 0 }; [5, 9, 13, 17].forEach((m, i) => { lm[m] = { x: xs[i], y: 0 }; }); return lm; };
    expect(key8OfFinger(hand(300, [400, 370, 340, 310]), 1440)).toEqual([3, 2, 1, 0]); // 左手：食指 Mi
    expect(key8OfFinger(hand(1000, [900, 930, 960, 990]), 1440)).toEqual([4, 5, 6, 7]); // 右手：食指 Fa
  });
});

describe('SongPractice：照譜練習《兩隻老虎》', () => {
  it('每個音都在鍵盤上；整首 32 個音、每小節 4 拍', () => {
    const p = new SongPractice(TWO_TIGERS);
    expect(p.keys).toHaveLength(32);
    for (const bar of TWO_TIGERS.bars) expect(bar.reduce((a, x) => a + x.beats, 0)).toBe(4);
    expect(p.keys.slice(0, 4)).toEqual([1, 2, 3, 1]); // Do Re Mi Do
    expect(p.keys.slice(-3)).toEqual([1, 0, 1]); // Do 低Sol Do
  });

  it('按對才往下走；按錯停在原地', () => {
    const p = new SongPractice(TWO_TIGERS);
    expect(p.press(1, 0)).toBe('ok');
    expect(p.press(5, 100)).toBe('wrong');
    expect(p.target).toBe(2);
    expect(p.press(2, 1200)).toBe('ok');
  });

  it('按錯後 1 秒內按什麼都不算（使用者：一直亂按就過了）', () => {
    const p = new SongPractice(TWO_TIGERS);
    expect(p.press(5, 0)).toBe('wrong');
    expect(p.press(1, 300)).toBe('locked'); // 對的鍵也不算
    expect(p.press(3, 900)).toBe('locked'); // 再按錯也不會延長、不多記一次
    expect(p.mistakes).toBe(1);
    expect(p.press(1, 1000)).toBe('ok');
  });

  it('亂按很難過：每 100ms 按一個隨便的鍵 10 秒，停 1 秒時前進的音比不停少很多', () => {
    const mash = (lockMs) => {
      const p = new SongPractice(TWO_TIGERS, undefined, { lockMs });
      let seed = 1;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let t = 0; t < 10000; t += 100) p.press(Math.floor(rnd() * 8), t);
      return p.i;
    };
    // 實測同一組亂數：不停 9 個音、停 1 秒 2 個音
    expect(mash(1000)).toBeLessThanOrEqual(3);
    expect(mash(0)).toBeGreaterThanOrEqual(3 * mash(1000));
  });

  it('無名指與小指按錯也停住（使用者：彈錯就先維持那個音不要跳過）', () => {
    const p = new SongPractice(TWO_TIGERS);
    for (let i = 0; i < 30; i++) p.press(p.target, i * 500);
    expect(p.target).toBe(0); // 低 Sol（左手小指）
    expect(p.press(1, 20000)).toBe('wrong'); // 按到旁邊無名指的 Do
    expect(p.target).toBe(0);
  });

  it('彈完回報 done，之後不再前進；restart 從頭', () => {
    const p = new SongPractice(TWO_TIGERS);
    const results = songNotes(TWO_TIGERS).map((_, i) => p.press(p.target, i * 500));
    expect(results.at(-1)).toBe('done');
    expect(p.press(1, 99999)).toBe('idle');
    p.restart();
    expect(p.target).toBe(1);
  });
});

import { describe, it, expect } from 'vitest';
import { pianoNotes, keyOfFinger } from './piano.js';
import { noteName } from './pitch.js';
import { SCALES } from './settings.js';
import { pianoKeyOf } from '../dev/calibration.js';

describe('pianoNotes：4 個鍵的音', () => {
  it('C 大調：Do Re Mi Fa', () => {
    expect(pianoNotes(SCALES.major.steps, 0).map(noteName)).toEqual(['C4', 'D4', 'E4', 'F4']);
  });
  it('音階不到 4 個音時往上一個八度接著取', () => {
    expect(pianoNotes([0, 7], 0)).toEqual([60, 67, 72, 79]);
  });
});

describe('keyOfFinger：照指根由左到右決定按哪個鍵（不用判斷左右手）', () => {
  const hand = (xs) => { const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 })); [5, 9, 13, 17].forEach((m, i) => { lm[m] = { x: xs[i], y: 0 }; }); return lm; };
  it('左手（鏡像畫面：小指在最左）：食指按第 4 個鍵，和按鍵測試的對應一樣', () => {
    const keys = keyOfFinger(hand([400, 370, 340, 310]));
    expect(keys).toEqual([3, 2, 1, 0]);
    expect(keys).toEqual([0, 1, 2, 3].map((f) => pianoKeyOf('left', f)));
  });
  it('右手（食指在最左）：食指按第 1 個鍵', () => {
    expect(keyOfFinger(hand([300, 330, 360, 390]))).toEqual([0, 1, 2, 3]);
  });
});

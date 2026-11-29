import { describe, it, expect } from 'vitest';
import { keySignature, staffStep, stemUp, ledgerSteps, KEY_FINGERING, keyHand } from './staff.js';
import { usesFlats } from './pitch.js';

const sig = (root) => keySignature(root, usesFlats('major', root));
const n = (d, o = 0) => ({ d, o });

describe('調號（大調）', () => {
  it('C 沒有升降、G 一個升、F 一個降、B♭ 兩個降、D 兩個升', () => {
    expect(sig(0)).toEqual({ type: 'sharp', count: 0 });
    expect(sig(7)).toEqual({ type: 'sharp', count: 1 });
    expect(sig(5)).toEqual({ type: 'flat', count: 1 });
    expect(sig(10)).toEqual({ type: 'flat', count: 2 });
    expect(sig(2)).toEqual({ type: 'sharp', count: 2 });
  });
});

describe('音符在高音譜號上的位置（0 = 第一線 E4）', () => {
  it('F 大調：Do = F4 第一間、低 Sol = C4 下加一線、La = D5 第四線', () => {
    const at = (note) => staffStep(note, 5, true);
    expect(at(n(1))).toBe(1);
    expect(at(n(5, -1))).toBe(-2);
    expect(at(n(6))).toBe(6);
  });
  it('C 大調：Do = C4 下加一線、高 Do = C5 第三間', () => {
    expect(staffStep(n(1), 0, false)).toBe(-2);
    expect(staffStep(n(1, 1), 0, false)).toBe(5);
  });
  it('F# 大調的主音寫在 F 的位置（不是 G♭）', () => {
    expect(staffStep(n(1), 6, false)).toBe(1);
  });
  it('符桿：第三線以下朝上；加線畫在下方的偶數位置', () => {
    expect(stemUp(3)).toBe(true);
    expect(stemUp(4)).toBe(false);
    expect(ledgerSteps(-2)).toEqual([-2]);
    expect(ledgerSteps(-3)).toEqual([-2]);
    expect(ledgerSteps(-4)).toEqual([-2, -4]);
    expect(ledgerSteps(5)).toEqual([]);
    expect(ledgerSteps(10)).toEqual([10]);
  });
});

describe('指法：左手 低Sol Do Re Mi = 5 4 3 2，右手 Fa Sol La 高Do = 2 3 4 5', () => {
  it('鍵和手', () => {
    expect(KEY_FINGERING).toEqual([5, 4, 3, 2, 2, 3, 4, 5]);
    expect(keyHand(1)).toBe('left');
    expect(keyHand(4)).toBe('right');
  });
});

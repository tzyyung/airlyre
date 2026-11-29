import { describe, it, expect } from 'vitest';
import { SCALES, ROOTS, TIMBRES, DEFAULT_SETTINGS, normalizeSettings, rootFrequency } from './settings.js';
import { PUPPET_SIZES, PIANO_TEMPOS } from './settings.js';
import { quantizeToScale, noteName } from './pitch.js';

describe('音階定義', () => {
  it('每個音階都從主音開始、音程遞增、在一個八度內', () => {
    for (const [id, s] of Object.entries(SCALES)) {
      expect([id, s.steps[0]]).toEqual([id, 0]);
      for (let i = 1; i < s.steps.length; i++) expect(s.steps[i]).toBeGreaterThan(s.steps[i - 1]);
      expect(s.steps.at(-1)).toBeLessThan(12);
    }
  });

  it('量化結果一定落在所選音階與調上', () => {
    for (const [id, s] of Object.entries(SCALES)) {
      for (let root = 0; root < 12; root++) {
        for (let f = 100; f < 600; f *= 1.07) {
          const { midi } = quantizeToScale(f, s.steps, root);
          const degree = (((midi - root) % 12) + 12) % 12;
          expect([id, root, s.steps.includes(degree)]).toEqual([id, root, true]);
        }
      }
    }
  });

  it('D 小調：F 在音階內，F# 不在', () => {
    expect(noteName(quantizeToScale(349.23, SCALES.minor.steps, 2).midi)).toBe('F4');
    expect(noteName(quantizeToScale(369.99, SCALES.minor.steps, 2).midi)).not.toBe('F#4');
  });
});

describe('主音頻率', () => {
  it('最長的弦是第三八度的主音', () => {
    expect(rootFrequency(0)).toBeCloseTo(130.81, 1); // C3
    expect(rootFrequency(2)).toBeCloseTo(146.83, 1); // D3
    expect(rootFrequency(9)).toBeCloseTo(220, 1); // A3
  });
});

describe('normalizeSettings：讀回的設定不合法時用預設值', () => {
  it('合法設定原樣保留', () => {
    const s = { scale: 'minor', root: 2, timbre: 'guitar', view: 'puppet', puppetSize: 'l', tempo: '100', pianoTempo: '60' };
    expect(normalizeSettings(s)).toEqual(s);
  });

  it('壞掉或缺漏的欄位改用預設值', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('垃圾')).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ scale: 'nope', root: 99, timbre: 5 })).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ scale: 'blues' })).toEqual({ ...DEFAULT_SETTINGS, scale: 'blues' });
    expect(normalizeSettings({ root: 1.5 })).toEqual(DEFAULT_SETTINGS);
  });

  it('預設值本身合法', () => {
    expect(SCALES[DEFAULT_SETTINGS.scale]).toBeTruthy();
    expect(ROOTS[DEFAULT_SETTINGS.root]).toBeTruthy();
    expect(TIMBRES[DEFAULT_SETTINGS.timbre]).toBeTruthy();
  });
});

describe('小熊大小（使用者要求可以調）', () => {
  it('預設中；讀回的值不認得就退回中；大小依序變大', () => {
    expect(normalizeSettings({}).puppetSize).toBe('m');
    expect(normalizeSettings({ puppetSize: 'huge' }).puppetSize).toBe('m');
    expect(normalizeSettings({ puppetSize: 'xl' }).puppetSize).toBe('xl');
    const scales = Object.values(PUPPET_SIZES).map((p) => p.scale);
    expect([...scales].sort((a, b) => a - b)).toEqual(scales);
    expect(PUPPET_SIZES.m.scale).toBe(1); // 「中」維持原本依臉算出的大小
  });
});

describe('空中鋼琴的速度（使用者：可以加個速度，就像看譜那樣的）', () => {
  it('預設 ♩ = 80；讀回的值不認得就退回 80；速度由慢到快', () => {
    expect(normalizeSettings({}).pianoTempo).toBe('80');
    expect(normalizeSettings({ pianoTempo: '999' }).pianoTempo).toBe('80');
    const bpms = Object.values(PIANO_TEMPOS).map((t) => t.bpm);
    expect([...bpms].sort((a, b) => a - b)).toEqual(bpms);
  });
});

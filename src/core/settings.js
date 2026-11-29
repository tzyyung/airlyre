import { VIEWS } from './view.js';

// 音階、調、音色、畫面的設定與驗證（讀回的設定可能是舊版或被改壞，一律驗證後才用）

// steps：相對主音的半音數
export const SCALES = {
  pentatonic: { name: '五聲音階', steps: [0, 2, 4, 7, 9] },
  major: { name: '大調', steps: [0, 2, 4, 5, 7, 9, 11] },
  minor: { name: '小調', steps: [0, 2, 3, 5, 7, 8, 10] },
  pentatonicMinor: { name: '五聲小調', steps: [0, 3, 5, 7, 10] },
  blues: { name: '藍調', steps: [0, 3, 5, 6, 7, 10] },
};

export const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const TIMBRES = {
  harp: { name: '豎琴' },
  guitar: { name: '吉他' },
  laser: { name: '雷射' },
};

// 小熊頭大小（玩偶模式）：乘在依臉算出的大小上；使用者要求可以調
export const PUPPET_SIZES = {
  s: { name: '小', scale: 0.85 },
  m: { name: '中', scale: 1 },
  l: { name: '大', scale: 1.2 },
  xl: { name: '特大', scale: 1.4 },
};

// 節拍（自由演奏）：每分鐘拍數；關的時候撥弦馬上發聲，開的時候對齊半拍，並可以錄循環
export const TEMPOS = {
  off: { name: '關', bpm: null },
  80: { name: '80', bpm: 80 },
  100: { name: '100', bpm: 100 },
  120: { name: '120', bpm: 120 },
};

// 空中鋼琴照譜練習的速度（使用者：「可以加個速度，就像看譜那樣的」）：譜上標 ♩ = 速度
export const PIANO_TEMPOS = {
  60: { name: '♩ = 60 慢', bpm: 60 },
  80: { name: '♩ = 80', bpm: 80 },
  100: { name: '♩ = 100', bpm: 100 },
  120: { name: '♩ = 120 快', bpm: 120 },
};

// 畫面預設玩偶：保留背景、臉換成玩偶頭（使用者要求不上鏡）
export const DEFAULT_SETTINGS = { scale: 'pentatonic', root: 0, timbre: 'harp', view: 'puppet', puppetSize: 'm', tempo: 'off', pianoTempo: '80' };

export function normalizeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    scale: Object.hasOwn(SCALES, s.scale) ? s.scale : DEFAULT_SETTINGS.scale,
    root: Number.isInteger(s.root) && s.root >= 0 && s.root < 12 ? s.root : DEFAULT_SETTINGS.root,
    timbre: Object.hasOwn(TIMBRES, s.timbre) ? s.timbre : DEFAULT_SETTINGS.timbre,
    view: Object.hasOwn(VIEWS, s.view) ? s.view : DEFAULT_SETTINGS.view,
    puppetSize: Object.hasOwn(PUPPET_SIZES, s.puppetSize) ? s.puppetSize : DEFAULT_SETTINGS.puppetSize,
    tempo: Object.hasOwn(TEMPOS, s.tempo) ? s.tempo : DEFAULT_SETTINGS.tempo,
    pianoTempo: Object.hasOwn(PIANO_TEMPOS, s.pianoTempo) ? s.pianoTempo : DEFAULT_SETTINGS.pianoTempo,
  };
}

// 最長的弦 = 第三八度的主音（C3 = MIDI 48）
export const rootFrequency = (root) => 440 * 2 ** ((48 + root - 69) / 12);

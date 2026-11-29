// 節拍量化與循環錄音（自由演奏）。時間一律用音訊時鐘（秒，AudioContext.currentTime）。
// 排程方式見 web.dev〈A tale of two clocks〉：主執行緒每幀把「未來一小段時間」內要發的聲音，
// 連同精確的音訊時間交給音訊執行緒，由它照取樣點準時發聲。
//
// 格子（slot）：八分音符。一拍 2 格、一小節（4/4）8 格、一段循環（2 小節）16 格。
export const SLOTS_PER_BEAT = 2;
export const SLOTS_PER_BAR = 8;
export const LOOP_SLOTS = 16;

export const slotSec = (bpm) => 60 / bpm / SLOTS_PER_BEAT;

// 撥弦要在哪一刻發聲：剛好在格子上（晚不到 snapBack 秒）就馬上發聲，不然延到下一格。
// 聲音不能比手的動作早，所以只往後對齊，不往前。
export function quantize(now, { start, bpm, snapBack = 0.04 }) {
  const g = slotSec(bpm);
  const k = Math.floor((now - start) / g);
  if (now - (start + k * g) <= snapBack) return { at: now, slot: k };
  return { at: start + (k + 1) * g, slot: k + 1 };
}

// 從 fromSlot（含）到 toSlot（不含）之間的節拍聲：每拍一聲，每小節第一拍重一點
export function clicksBetween(fromSlot, toSlot) {
  const out = [];
  for (let s = Math.max(0, fromSlot); s < toSlot; s++) {
    if (s % SLOTS_PER_BEAT === 0) out.push({ slot: s, accent: s % SLOTS_PER_BAR === 0 });
  }
  return out;
}

// 循環錄音：按下後從下一小節開始錄 2 小節，錄完就一直重播；再按一次錄新的一層疊上去。
// 所有層都對齊第一層的起點（anchor），長度都是 LOOP_SLOTS。
export class LoopRecorder {
  constructor() {
    this.layers = [];        // [[{ slot: 0..15（相對第一層起點）, note }]]
    this.state = 'idle';     // 'idle' | 'armed' | 'recording'
    this.recStart = null;    // 這一層從哪一格開始錄（絕對格數）
    this.current = [];
    this.anchor = null;
  }

  // 現在在第 nowSlot 格，從下一小節的開頭開始錄
  arm(nowSlot) {
    if (this.state !== 'idle') return false;
    this.recStart = (Math.floor(nowSlot / SLOTS_PER_BAR) + 1) * SLOTS_PER_BAR;
    this.anchor ??= this.recStart;
    this.state = 'armed';
    this.current = [];
    return true;
  }

  // 每幀告訴它現在的格數，切換「準備 → 錄音 → 完成」
  tick(nowSlot) {
    if (this.state === 'armed' && nowSlot >= this.recStart) this.state = 'recording';
    if (this.state === 'recording' && nowSlot >= this.recStart + LOOP_SLOTS) {
      if (this.current.length) this.layers.push(this.current);
      this.current = [];
      this.state = 'idle';
    }
  }

  // 一個撥弦落在第 slot 格（已量化）：在錄音範圍內就記下來
  record(slot, note) {
    if (this.state === 'idle') return;
    const rel = slot - this.recStart;
    if (rel < 0 || rel >= LOOP_SLOTS) return;
    // 存成相對「第一層起點」的位置：之後的層起點不一定和第一層差 16 的倍數，
    // 存相對自己起點的話，重播時整層會錯開（曾經錯開一小節，測試只檢查有沒有播、沒檢查在哪一格播才沒抓到）
    this.current.push({ slot: (((slot - this.anchor) % LOOP_SLOTS) + LOOP_SLOTS) % LOOP_SLOTS, note });
  }

  // 錄音進度：第幾小節（1、2）；準備中是 0
  bar(nowSlot) {
    if (this.state !== 'recording') return 0;
    return Math.floor((nowSlot - this.recStart) / SLOTS_PER_BAR) + 1;
  }

  // 從 fromSlot（含）到 toSlot（不含）之間要重播的音
  due(fromSlot, toSlot) {
    const out = [];
    if (this.anchor === null) return out;
    for (let s = fromSlot; s < toSlot; s++) {
      const rel = (((s - this.anchor) % LOOP_SLOTS) + LOOP_SLOTS) % LOOP_SLOTS;
      // 排程會提前一點點：錄音剛結束、這一層還沒存進 layers 時，下一輪開頭的格子可能已經在排了，
      // 所以錄音範圍之後的格子，正在錄的這一層也要算進去（不然第一輪重播會少掉開頭的音）
      const layers = this.state === 'recording' && s >= this.recStart + LOOP_SLOTS ? [...this.layers, this.current] : this.layers;
      for (const layer of layers) for (const ev of layer) if (ev.slot === rel) out.push({ slot: s, note: ev.note });
    }
    return out;
  }

  clear() {
    this.layers = [];
    this.state = 'idle';
    this.current = [];
    this.anchor = null;
  }
}

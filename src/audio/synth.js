// 放在 public/：避免打包時被內嵌成 data URL
const processorUrl = `${import.meta.env.BASE_URL}ks-processor.js`;

// 人工殘響：衰減的雜訊脈衝響應（約 2 秒），讓撥弦聲更飽滿
function makeImpulse(ctx, seconds = 2.2, decay = 2.4) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

// AudioContext 必須在使用者手勢（點擊）中建立或 resume，否則瀏覽器會擋自動播放
export class StringSynth {
  async init() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    await this.ctx.audioWorklet.addModule(processorUrl);
    this.node = new AudioWorkletNode(this.ctx, 'karplus-strong', { outputChannelCount: [2] });

    // 音量鏈：撥弦 → 主音量 → 壓縮器 → 乾聲 + 殘響
    // 壓縮器讓輕撥與重撥的音量差距縮小、整體可以推大聲而不爆音
    this.master = new GainNode(this.ctx, { gain: 1.8 });
    const comp = new DynamicsCompressorNode(this.ctx, {
      threshold: -20, knee: 18, ratio: 6, attack: 0.003, release: 0.25,
    });
    const dry = new GainNode(this.ctx, { gain: 0.85 });
    const wet = new GainNode(this.ctx, { gain: 0.3 });
    const reverb = new ConvolverNode(this.ctx, { buffer: makeImpulse(this.ctx) });

    this.node.connect(this.master).connect(comp);
    comp.connect(dry).connect(this.ctx.destination);
    comp.connect(reverb).connect(wet).connect(this.ctx.destination);
    // 不能 await：瀏覽器擋自動播放時 resume() 會一直等到使用者點擊，整個啟動流程會卡住
    this.resume();
  }

  // 嘗試開啟聲音；回傳是否已經可以發聲
  async resume() {
    if (!this.ctx) return false;
    if (this.ctx.state !== 'running') {
      await Promise.race([this.ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
    }
    return this.ctx.state === 'running';
  }

  // sustain：餘音長度倍率（1 = 音色預設；粗弦較長、細弦較短）
  // at：在這個音訊時間（秒，AudioContext.currentTime）發聲；沒給就馬上
  pluck({ freq, velocity, brightness, pan, timbre = 'harp', sustain = 1, at }) {
    if (!this.node) return;
    this.node.port.postMessage({ type: 'pluck', freq, velocity, brightness, pan, timbre, sustain, at });
  }

  // 節拍聲（at：音訊時間；accent：每小節第一拍）
  click({ at, accent = false }) {
    if (!this.node) return;
    this.node.port.postMessage({ type: 'click', at, accent });
  }

  // 目前的音訊時間（秒）；還沒初始化時是 null
  get time() {
    return this.ctx ? this.ctx.currentTime : null;
  }

  // 除錯用：音訊輸出端的延遲估計（秒）
  get outputLatency() {
    if (!this.ctx) return 0;
    return (this.ctx.baseLatency || 0) + (this.ctx.outputLatency || 0);
  }
}

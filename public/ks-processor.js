// 撥弦合成（AudioWorklet，執行於音訊執行緒）
//
// 豎琴、吉他：Karplus-Strong
// - 迴圈：延遲線 + 兩點平均（低通）+ 衰減係數
// - 兩點平均濾波會多出約 0.5 樣本延遲，讀取延遲用 sr/f − 0.5 補償，否則音會偏低
// - 分數延遲用線性內插（會讓高頻略悶）
// - 吉他另外模擬撥弦位置：激發訊號減去延遲 β·N 的自己（梳狀濾波），讓音色帶有撥在弦上某處的特徵
//
// 雷射：加法合成的鋸齒波（前 8 個泛音，避免疊頻），起音時音高從高八度快速滑到目標音，再加輕微顫音
const MAX_VOICES = 24;

const KS_PRESETS = {
  harp: { t60: 4.0, brightMul: 0.75, pickPos: 0 },
  guitar: { t60: 2.4, brightMul: 1.0, pickPos: 0.13 },
};

function panGains(pan) {
  const angle = ((pan + 1) / 2) * (Math.PI / 2);
  return [Math.cos(angle), Math.sin(angle)];
}

class KsVoice {
  // sustain：餘音長度倍率（粗弦較長、細弦較短），沒給就是 1
  constructor(sr, { freq, velocity, brightness, pan, timbre, sustain = 1 }) {
    const preset = KS_PRESETS[timbre] || KS_PRESETS.harp;
    const t60 = preset.t60 * sustain;
    this.delay = sr / freq - 0.5;
    this.size = Math.ceil(this.delay) + 4;
    this.buf = new Float32Array(this.size);
    this.w = 0;
    this.prevOut = 0;
    this.rho = Math.pow(0.001, 1 / (freq * t60));
    this.life = Math.ceil(sr * (t60 + 0.3));
    [this.gl, this.gr] = panGains(pan);

    // 激發訊號：白噪音經一階低通，越亮越少濾波
    const a = 0.08 + 0.87 * Math.min(1, brightness * preset.brightMul);
    const n = Math.ceil(this.delay);
    let y = 0;
    const exc = new Float32Array(this.size);
    for (let i = 0; i < this.size; i++) {
      y += a * (Math.random() * 2 - 1 - y);
      exc[i] = y;
    }
    // 撥弦位置（吉他）：x[i] − x[i − β·N]
    const d = Math.round(preset.pickPos * n);
    if (d > 0) for (let i = this.size - 1; i >= d; i--) exc[i] -= exc[i - d];
    let mean = 0;
    for (let i = 0; i < this.size; i++) mean += exc[i];
    mean /= this.size;
    let peak = 1e-9;
    for (let i = 0; i < this.size; i++) {
      exc[i] -= mean;
      peak = Math.max(peak, Math.abs(exc[i]));
    }
    // 力度已有下限（約 0.35），這裡線性對應即可；後面有壓縮器控制峰值
    const amp = 0.25 + 0.55 * velocity;
    for (let i = 0; i < this.size; i++) this.buf[i] = (exc[i] * amp) / peak;
  }

  next() {
    // 讀取 delay 個樣本之前的值（線性內插）
    let rp = this.w - this.delay;
    while (rp < 0) rp += this.size;
    const i0 = Math.floor(rp);
    const frac = rp - i0;
    const i1 = (i0 + 1) % this.size;
    const out = this.buf[i0] * (1 - frac) + this.buf[i1] * frac;
    this.buf[this.w] = this.rho * 0.5 * (out + this.prevOut);
    this.prevOut = out;
    this.w = (this.w + 1) % this.size;
    this.life--;
    return out;
  }
}

class LaserVoice {
  constructor(sr, { freq, velocity, brightness, pan, sustain = 1 }) {
    this.sr = sr;
    this.freq = freq;
    this.t = 0;
    this.phase = 0;
    this.decay = 0.7 * sustain;             // 秒
    this.life = Math.ceil(sr * 2.6);
    this.amp = (0.15 + 0.3 * velocity) * 0.5;
    // 泛音數：越亮越多，但不超過 Nyquist
    const maxH = Math.max(1, Math.floor(sr / 2 / (freq * 2)));
    this.harmonics = Math.max(2, Math.min(maxH, Math.round(3 + 5 * brightness)));
    [this.gl, this.gr] = panGains(pan);
  }

  next() {
    const t = this.t;
    // 音高：從高八度（×2）快速滑到目標音（時間常數 40ms），再加 5.5Hz、±0.6% 顫音（起音後才出現）
    const sweep = 1 + Math.exp(-t / 0.04);
    const vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / 0.3);
    const f = this.freq * sweep * vib;
    this.phase += f / this.sr;
    if (this.phase > 1) this.phase -= Math.floor(this.phase);
    let s = 0;
    for (let k = 1; k <= this.harmonics; k++) s += Math.sin(2 * Math.PI * k * this.phase) / k;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / this.decay);
    this.t += 1 / this.sr;
    this.life--;
    return s * env * this.amp;
  }
}

// 節拍聲：短促的正弦提示音（重拍高一點、大聲一點）
class ClickVoice {
  constructor(sr, { accent = false }) {
    this.sr = sr;
    this.freq = accent ? 1760 : 1320;
    this.amp = accent ? 0.22 : 0.13;
    this.t = 0;
    this.life = Math.ceil(sr * 0.08);
    this.gl = this.gr = Math.SQRT1_2;
  }

  next() {
    const s = Math.sin(2 * Math.PI * this.freq * this.t) * Math.exp(-this.t / 0.012) * this.amp;
    this.t += 1 / this.sr;
    this.life--;
    return s;
  }
}

class StringProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.voices = [];
    this.port.onmessage = (e) => {
      const d = e.data;
      let v;
      if (d.type === 'click') v = new ClickVoice(sampleRate, d);
      else if (d.type === 'pluck') v = d.timbre === 'laser' ? new LaserVoice(sampleRate, d) : new KsVoice(sampleRate, d);
      else return;
      // at：指定的音訊時間（秒）。照取樣點準時開始：先等 wait 個取樣（主執行緒提前約 0.1 秒送來，見 web.dev〈A tale of two clocks〉）
      v.wait = d.at === undefined ? 0 : Math.max(0, Math.round(d.at * sampleRate) - currentFrame);
      this.voices.push(v);
      if (this.voices.length > MAX_VOICES) this.voices.shift();
    };
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const L = out[0];
    const R = out[1] || out[0];
    for (let n = 0; n < L.length; n++) {
      let l = 0, r = 0;
      for (let v = 0; v < this.voices.length; v++) {
        const voice = this.voices[v];
        if (voice.wait > 0) { voice.wait--; continue; } // 還沒到開始的時間
        const s = voice.next();
        l += s * voice.gl;
        r += s * voice.gr;
      }
      // 柔性限幅，多弦同時響時不爆音
      L[n] = Math.tanh(l);
      if (R !== L) R[n] = Math.tanh(r);
    }
    this.voices = this.voices.filter((v) => v.life > 0);
    return true;
  }
}

registerProcessor('karplus-strong', StringProcessor);

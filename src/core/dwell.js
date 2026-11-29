// 懸停按鈕：指尖（或滑鼠）停在按鈕上滿 dwellMs 才觸發一次；觸發後要先離開才能再觸發。
export class DwellButton {
  constructor({ dwellMs = 800 } = {}) {
    this.dwellMs = dwellMs;
    this.since = null;
    this.latched = false;
  }
  update(inside, t) {
    if (!inside) {
      this.since = null;
      this.latched = false;
      return { progress: 0, fired: false };
    }
    if (this.latched) return { progress: 0, fired: false };
    if (this.since === null) this.since = t;
    const progress = Math.min(1, (t - this.since) / this.dwellMs);
    if (progress >= 1) {
      this.latched = true;
      return { progress: 1, fired: true };
    }
    return { progress, fired: false };
  }
}

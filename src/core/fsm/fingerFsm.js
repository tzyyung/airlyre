// 每根手指的狀態機：決定這根手指能不能撥弦。
// 比例 = 指尖到手腕距離 ÷ 第二指節到手腕距離（伸直時明顯大於 1，收起時小於 1）。
//   curled ──比例>extendAt 持續 extendMs──▶ extended ──比例<curlAt（立即）──▶ curled
// 收起立即生效：寧可漏撥，也不要讓收起的手指誤撥（使用者回報過）。
// 快速移動時單幀誤判成收起的問題，在主程式處理（不能撥的那一幀不丟掉撥弦判定的上一幀位置）。
export class FingerFSM {
  constructor({ extendAt = 1.2, curlAt = 1.05, extendMs = 50 } = {}) {
    Object.assign(this, { extendAt, curlAt, extendMs });
    this.state = 'curled';
    this.since = null;
  }
  update(ratio, t) {
    if (this.state === 'extended') {
      if (ratio < this.curlAt) {
        this.state = 'curled';
        this.since = null;
      }
    } else if (ratio > this.extendAt) {
      if (this.since === null) this.since = t;
      if (t - this.since >= this.extendMs) this.state = 'extended';
    } else {
      this.since = null;
    }
    return this.state;
  }
}

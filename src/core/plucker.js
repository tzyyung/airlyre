import { segmentIntersection, distance, pointSegmentDistance } from './geometry.js';

// 撥弦判定：每個指尖記住上一幀位置，這一幀的移動路徑與弦相交就觸發。
// 不只檢查「指尖有沒有碰到弦」，因為 30fps 下快速揮手會在兩幀之間直接跳過弦。
export class Plucker {
  constructor({
    cooldownMs = 80,
    maxJump = 300,
    maxGapMs = 150,
    fullSpeed = 2000,
    minSpeed = 150,
    minVelocity = 0,
    rearmDistance = 12,
    endMargin = 0,
  } = {}) {
    this.cooldownMs = cooldownMs;       // 同一指尖撥同一條弦的最短間隔
    this.maxJump = maxJump;             // 兩幀間移動超過這個距離（px）視為追蹤跳點，不算撥弦
    this.maxGapMs = maxGapMs;           // 兩幀間隔超過這個時間視為手曾消失，不算撥弦
    this.fullSpeed = fullSpeed;         // 達到這個速度（px/s）力度為 1
    this.minSpeed = minSpeed;           // 低於這個速度（px/s）視為手停著時的追蹤漂移，不算撥弦
    this.minVelocity = minVelocity;     // 力度下限：輕撥也要聽得到
    this.rearmDistance = rearmDistance; // 撥過後指尖要離開弦這麼遠（px）才能再撥同一條，擋住停在弦上的抖動
    this.endMargin = endMargin;         // 弦端外延容錯（弦長比例）
    this.prev = new Map();              // tipKey → { p, t }
    this.lastHit = new Map();           // `${tipKey}:${stringId}` → t
    this.disarmed = new Set();          // `${tipKey}:${stringId}`：撥過、還沒離開弦
    this.resetStats();
  }

  // 診斷：路徑確實穿過弦時，觸發或被擋掉的次數與原因
  resetStats() {
    this.stats = { hit: 0, slow: 0, gap: 0, jump: 0, disarmed: 0, cooldown: 0 };
  }

  forget(tipKey) {
    this.prev.delete(tipKey);
  }

  update(tipKey, p, t, strings) {
    for (const s of strings) {
      const key = `${tipKey}:${s.id}`;
      if (this.disarmed.has(key) && pointSegmentDistance(p, s.a, s.b) > this.rearmDistance) {
        this.disarmed.delete(key);
      }
    }

    const last = this.prev.get(tipKey);
    this.prev.set(tipKey, { p, t });
    if (!last) return [];
    const dt = t - last.t;
    if (dt <= 0) return [];
    const moved = distance(last.p, p);
    const speed = moved / (dt / 1000);

    const events = [];
    for (const s of strings) {
      const hit = segmentIntersection(last.p, p, s.a, s.b, this.endMargin);
      if (!hit) continue;
      const key = `${tipKey}:${s.id}`;
      if (dt > this.maxGapMs) { this.stats.gap++; continue; }
      if (moved > this.maxJump) { this.stats.jump++; continue; }
      if (speed < this.minSpeed) { this.stats.slow++; continue; }
      if (this.disarmed.has(key)) { this.stats.disarmed++; continue; }
      const prevHit = this.lastHit.get(key);
      if (prevHit !== undefined && t - prevHit < this.cooldownMs) { this.stats.cooldown++; continue; }
      this.lastHit.set(key, t);
      if (this.rearmDistance > 0) this.disarmed.add(key);
      this.stats.hit++;
      const v = Math.min(1, speed / this.fullSpeed);
      events.push({
        stringId: s.id,
        // 手指真正劃過弦的時刻：上一幀與這一幀之間，依交點在路徑上的位置內插（節奏判定用，不受處理快慢影響）
        t: last.t + dt * hit.t,
        position: hit.u,
        direction: hit.side,
        velocity: this.minVelocity + (1 - this.minVelocity) * v,
      });
    }
    return events;
  }
}

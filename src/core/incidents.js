// 異常自動留存：發生異常（拉弦中途掉、劃過弦沒出聲）時，留下前後一段除錯紀錄。
// 原因：除錯紀錄是環狀的（約 30 秒），使用者要記得馬上按 S 才存得到，今天好幾次晚按就被蓋掉。
// 只存在頁面記憶體裡（window.__incidents），重新載入就沒了；按 S 存檔時一起帶上。
//
// 一份留存 = 第一個異常前 beforeMs 到最後一個異常後 afterMs；
// 還在等「之後那段」時又發生異常，就併進同一份（最長 maxSpanMs，避免一直延長）。
export class IncidentLog {
  constructor({ beforeMs = 10000, afterMs = 3000, maxSpanMs = 30000, max = 20 } = {}) {
    Object.assign(this, { beforeMs, afterMs, maxSpanMs, max });
    this.pending = null; // { start, due, events: [{ t, kind, detail }] }
    this.done = [];      // [{ events, from, to, entries }]
  }

  report(kind, t, detail = null) {
    const ev = { t, kind, detail };
    if (this.pending && t <= this.pending.due) {
      this.pending.events.push(ev);
      this.pending.due = Math.min(Math.max(this.pending.due, t + this.afterMs), this.pending.start + this.maxSpanMs);
      return;
    }
    this.pending = { start: t, due: t + this.afterMs, events: [ev] };
  }

  // 每幀呼叫：時間到了就從環狀紀錄切出那一段存起來。回傳這一幀是否存了一份
  tick(now, diag) {
    const p = this.pending;
    if (!p || now < p.due) return false;
    const from = p.start - this.beforeMs;
    const to = p.due;
    this.done.push({ events: p.events, from, to, entries: diag.filter((e) => e.t >= from && e.t <= to) });
    if (this.done.length > this.max) this.done.shift();
    this.pending = null;
    return true;
  }
}

// 劃過弦沒出聲的原因裡，這些是刻意的設計，不算異常
const EXPECTED_MISS = [/^冷卻中$/, /^還沒離開弦$/, /^動作角色：(edit|build|spent|armed)$/];
export const isUnexpectedMiss = (reason) => !EXPECTED_MISS.some((re) => re.test(reason));

// 拿著弦（抓弦 edit、拉弦 build）卻不是正常放開就結束：被取消或手被判離開
export const isDroppedHold = (roleBefore, events) =>
  (roleBefore === 'edit' || roleBefore === 'build') && (events.includes('pinchCancel') || events.includes('gone'));

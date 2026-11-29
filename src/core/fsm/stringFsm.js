// 弦的狀態機與擁有權。每條弦同一時間只有一個擁有者，避免兩隻手（或手和滑鼠）搶同一條弦。
// 通用原則：有擁有者的弦，任何操作都必須由擁有者本人執行；只有整體清除（換場景、清空）可以強制。
//
//   drafting（拉弦中，屬於拉弦動作）──commit──▶ resting ⇄ ringing（撥弦後振動，時間到回 resting）
//   resting / ringing ──hold(擁有者)──▶ held ──release(同一擁有者)──▶ resting
//   drafting ──cancel──▶ 移除
//   沒有擁有者的狀態 ──dissolve──▶ dissolving（不能互動）──動畫結束──▶ 移除
//   有擁有者的狀態（drafting、held）只能被強制 dissolve（換場景、清空這類整體清除）：
//   曾經允許任何狀態直接消失，關卡清理時把玩家正在拉的弦清掉（使用者回報：拉到一半弦不見了）
const PLAYABLE = new Set(['resting', 'ringing']);

export class StringStore {
  constructor({ max = 8, ringMs = 1500, dissolveMs = 600 } = {}) {
    Object.assign(this, { max, ringMs, dissolveMs });
    this.items = [];
    this.nextId = 1;
  }

  all() { return this.items; }
  get(id) { return this.items.find((s) => s.id === id) ?? null; }
  // 可以撥、可以抓的弦
  pluckable() { return this.items.filter((s) => PLAYABLE.has(s.state)); }
  pickable() { return this.pluckable(); }

  draft(a, b, owner) {
    const s = { id: this.nextId++, a: { ...a }, b: { ...b }, state: 'drafting', owner, until: 0 };
    this.items.push(s);
    return s;
  }

  commit(id, t, owner) {
    const s = this.get(id);
    if (!s || s.state !== 'drafting' || s.owner !== owner) return false; // 只有擁有者能固定
    s.state = 'resting';
    s.owner = null;
    // 超過上限：讓最舊的閒置弦消失（被抓著的、固定的不動）
    const live = this.items.filter((x) => x.state !== 'dissolving');
    if (live.length > this.max) {
      const oldest = live.find((x) => PLAYABLE.has(x.state) && x !== s && !x.pinned);
      if (oldest) this.dissolve(oldest.id, t);
    }
    return true;
  }

  cancel(id, owner, { force = false } = {}) {
    const s = this.get(id);
    if (!s || s.state !== 'drafting' || (!force && s.owner !== owner)) return false; // 只有擁有者能取消
    this.items = this.items.filter((x) => x !== s);
    return true;
  }

  hold(id, owner) {
    const s = this.get(id);
    if (!s || !PLAYABLE.has(s.state)) return false;
    s.state = 'held';
    s.owner = owner;
    return true;
  }

  release(id, owner) {
    const s = this.get(id);
    if (!s || s.state !== 'held' || s.owner !== owner) return false;
    s.state = 'resting';
    s.owner = null;
    return true;
  }

  pluck(id, t) {
    const s = this.get(id);
    if (!s || !PLAYABLE.has(s.state)) return false;
    s.state = 'ringing';
    s.until = t + this.ringMs;
    return true;
  }

  dissolve(id, t, { force = false } = {}) {
    const s = this.get(id);
    if (!s || s.state === 'dissolving') return false;
    if (s.owner && !force) return false; // 有人正在用（拉弦中、被抓著）：不能被一般清除叫走
    s.ownerAtDissolve = s.owner;
    s.forced = force;
    s.state = 'dissolving';
    s.owner = null;
    s.until = t + this.dissolveMs;
    s.dissolveT = t;
    return true;
  }

  // 立即移除（不播消失動畫）：給場景重新排版用，例如視窗大小改變時重擺選項弦
  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((x) => x.id !== id);
    return this.items.length < before;
  }

  // 整體清除（換場景、清空）：強制，連有擁有者的弦也一起清
  clearAll(t) {
    for (const s of [...this.items]) this.dissolve(s.id, t, { force: true });
  }

  tick(t) {
    for (const s of this.items) if (s.state === 'ringing' && t >= s.until) s.state = 'resting';
    this.items = this.items.filter((s) => !(s.state === 'dissolving' && t >= s.until));
  }
}

// 作答完、該清掉的弦：玩家拉出並已固定的弦。
// 正在拉（drafting）的不清：回饋期間就開始拉下一條時，回饋結束會把它清掉（使用者回報：拉到一半弦不見了）
// 場景固定的弦（pinned）、已在消失中的也不動
export function finishedStrings(strings) {
  return strings.filter((s) => !s.pinned && s.state !== 'drafting' && s.state !== 'dissolving');
}

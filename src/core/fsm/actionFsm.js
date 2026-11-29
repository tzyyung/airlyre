// 動作狀態機：只吃手的事件，決定全域模式與每隻手的角色。一隻手同一時間只屬於一個動作。
//
// 模式：idle / building（兩手拉弦）/ clearing（雙手握拳清空）
// 角色：free（可撥弦）/ armed（空白處捏住，等另一隻手）/ build（拉弦中）
//       edit（抓著弦）/ spent（拉弦結束時仍捏著，要先放開）/ fist
//
// world 介面（由主程式提供，負責實際操作弦）：
//   pick(p) → { stringId, part, ... } | null
//   hold(id, owner) → bool；release(id, owner)；drag(id, target, p)
//   draftStart(a, b) → id；draftMove(id, a, b)；commit(id)；cancel(id)；clearAll()
export class ActionFSM {
  // startDistance：第二隻手捏住時，兩個捏合點要在這個距離（px）內才開始拉弦（雙手先靠近再拉開）
  // convertMs：另一隻手捏過來時，剛抓起不到這麼久的弦會放回去、改成拉新弦（兩手捏在一起 = 拉弦，優先於抓弦）
  constructor({ world, clearHoldMs = 800, startDistance = Infinity, convertMs = 800 }) {
    this.world = world;
    this.clearHoldMs = clearHoldMs;
    this.startDistance = startDistance;
    this.convertMs = convertMs;
    // 依場景開放的動作（選單只能撥弦；練習只能拉弦作答；自由演奏全開）
    this.allow = { build: true, edit: true, clear: true };
    this.mode = 'idle';
    this.roles = new Map();
    this.edits = new Map();   // key → 抓取目標
    this.build = null;        // { keys: [k1, k2], id }
    this.clear = null;        // { since, fired }
    this.clearProgress = 0;
  }

  role(key) {
    return this.roles.get(key) ?? 'free';
  }

  // 這隻手能不能當拉弦的夥伴（另一隻手在 startDistance 內捏下去，就開始一起拉新弦）。
  // 拉弦判定與畫面上的範圍圈共用這個規則，兩者永遠一致。
  // 夥伴：在空白處捏著（armed）、捏著但閒置（spent：例如上一條弦剛固定，另一手還捏著）、剛抓起弦不到 convertMs。
  // spent 也算：實測上一條弦剛放開、另一手還捏著時馬上再捏，原本會變成抓走旁邊的舊弦
  canPartner(key, hands, t) {
    if (!this.allow.build || this.mode !== 'idle') return false;
    const r = this.role(key);
    if (r === 'armed') return true;
    if (r === 'spent') return !!hands.get(key)?.pinching;
    if (r === 'edit') return t - (this.edits.get(key)?.since ?? -Infinity) <= this.convertMs;
    return false;
  }

  canPluck(key) {
    return this.mode !== 'clearing' && this.role(key) === 'free';
  }

  // 外部（按鈕、鍵盤）清空時呼叫：結束拉弦與編輯，還捏著的手要先放開
  abort(hands) {
    // 正式放下抓著的弦、取消拉弦中的弦，不能只改角色（否則弦會一直卡在被抓著的狀態）
    for (const key of [...this.edits.keys()]) this.#endEdit(key);
    if (this.build) this.world.cancel(this.build.id);
    for (const [key, r] of this.roles) {
      if (r === 'build' || r === 'edit' || r === 'armed') this.roles.set(key, hands.get(key)?.pinching ? 'spent' : 'free');
    }
    this.build = null;
    if (this.mode === 'building') this.mode = 'idle';
    // 清空中也要結束：否則換到不允許清空的場景（選單、關卡）後倒數走完，會把選項弦清掉
    // （模型檢查找到的反例：兩手握拳 → 換到選單）。握拳的手維持 fist，放開拳頭就回 free。
    if (this.mode === 'clearing') { this.mode = 'idle'; this.clear = null; this.clearProgress = 0; }
  }

  step(t, hands, events) {
    for (const [key, evs] of events) for (const ev of evs) this.#on(key, ev, hands, t);

    // 每幀：拖曳、拉弦預覽、清空進度
    for (const [key, target] of this.edits) {
      const h = hands.get(key);
      if (h?.visible) this.world.drag(target.stringId, target, h.pp);
    }
    if (this.mode === 'building') {
      const [k1, k2] = this.build.keys;
      const a = hands.get(k1)?.pp, b = hands.get(k2)?.pp;
      if (a && b) this.world.draftMove(this.build.id, a, b);
    }
    if (this.mode === 'clearing') {
      if (!this.clear.fired) {
        this.clearProgress = Math.min(1, (t - this.clear.since) / this.clearHoldMs);
        if (this.clearProgress >= 1 && this.allow.clear) {
          this.world.clearAll();
          this.clear.fired = true;
          this.clearProgress = 0;
        }
      }
    } else {
      this.clearProgress = 0;
    }
  }

  #partnerOf(key) {
    const [k1, k2] = this.build.keys;
    return k1 === key ? k2 : k1;
  }

  #endBuild(key, hands, commit) {
    const other = this.#partnerOf(key);
    if (commit) this.world.commit(this.build.id);
    else this.world.cancel(this.build.id);
    this.roles.set(other, hands.get(other)?.pinching ? 'spent' : 'free');
    this.build = null;
    this.mode = 'idle';
  }

  #endEdit(key) {
    const target = this.edits.get(key);
    if (target) this.world.release(target.stringId, key);
    this.edits.delete(key);
  }

  // 事件處理。正常情況下手的狀態機保證事件順序，但這裡不依賴這個保證：
  // 不合時宜的事件一律安全忽略，不讓狀態被弄亂。
  #on(key, ev, hands, t) {
    const role = this.role(key);
    switch (ev) {
      case 'pinchStart': {
        if (role !== 'free') break; // 已經在捏、握拳中：忽略
        if (this.mode === 'clearing' || (!this.allow.build && !this.allow.edit)) { this.roles.set(key, 'spent'); break; }
        const h = hands.get(key);
        if (!h?.pp) break;
        // 兩手捏在一起 = 拉新弦，優先於抓弦（使用者回報：弦一多，很難找到空位捏出新弦）。
        // 另一隻手如果剛抓起一條弦（convertMs 內），把弦放回原位、改成一起拉新弦。
        if (this.allow.build && this.mode === 'idle') {
          const partner = [...this.roles.keys()].find((k) => k !== key && this.canPartner(k, hands, t));
          const pp2 = partner ? hands.get(partner)?.pp : null;
          if (pp2 && Math.hypot(pp2.x - h.pp.x, pp2.y - h.pp.y) <= this.startDistance) {
            if (this.role(partner) === 'edit') {
              const target = this.edits.get(partner);
              this.world.revert?.(target.stringId, partner);
              this.#endEdit(partner);
            }
            this.mode = 'building';
            const id = this.world.draftStart(pp2, h.pp);
            this.build = { keys: [partner, key], id };
            this.roles.set(partner, 'build');
            this.roles.set(key, 'build');
            break;
          }
        }
        const target = this.allow.edit ? this.world.pick(h.pp) : null;
        if (target && this.world.hold(target.stringId, key)) {
          this.roles.set(key, 'edit');
          this.edits.set(key, { ...target, since: t });
          break;
        }
        if (!this.allow.build) { this.roles.set(key, 'spent'); break; }
        this.roles.set(key, 'armed');
        break;
      }
      case 'pinchEnd':
        if (role === 'fist') break;
        if (role === 'edit') this.#endEdit(key);
        if (role === 'build') this.#endBuild(key, hands, true);
        this.roles.set(key, 'free');
        break;
      case 'pinchCancel':
        if (role === 'fist') break;
        if (role === 'edit') this.#endEdit(key);
        if (role === 'build') this.#endBuild(key, hands, false);
        this.roles.set(key, 'free');
        break;
      case 'gone':
        if (role === 'edit') this.#endEdit(key);
        if (role === 'build') this.#endBuild(key, hands, false);
        this.roles.delete(key);
        if (this.mode === 'clearing') this.mode = 'idle';
        break;
      case 'fistStart': {
        // 少了 pinchCancel 的情況：先結束進行中的動作
        if (role === 'edit') this.#endEdit(key);
        if (role === 'build') this.#endBuild(key, hands, false);
        this.roles.set(key, 'fist');
        const keys = [...hands.keys()];
        if (this.allow.clear && this.mode === 'idle' && keys.length === 2 && keys.every((k) => this.role(k) === 'fist')) {
          this.mode = 'clearing';
          this.clear = { since: t, fired: false };
        }
        break;
      }
      case 'fistEnd':
        if (role !== 'fist') break;
        this.roles.set(key, 'free');
        if (this.mode === 'clearing') this.mode = 'idle';
        break;
      // lost / found：狀態凍結，什麼都不做
    }
  }
}

// 狀態機交互的模型檢查（explicit-state model checking）：
// 把兩隻手、動作狀態機、弦的狀態機、滑鼠、關卡清理、整體清除組合成一個「組合狀態」，
// 從初始狀態用廣度優先搜尋窮舉所有可到達的組合狀態，每一個都檢查交互的不變條件。
// 狀態空間有限（位置抽象成幾個點、弦數有上限、時間只抽象出「清空倒數已滿」），所以是完整的證明，不是抽樣。
// 動作狀態機與弦的狀態機用的是真正的程式碼，不是另外寫的簡化版本。
import { ActionFSM } from './actionFsm.js';
import { StringStore, finishedStrings } from './stringFsm.js';
import { pickTarget } from '../editor.js';

// 抽象位置：A、B 互相靠近（可以開始拉弦）；F 遠離；S 在弦旁（可以抓弦）
// T：在 S 旁邊（兩手可以捏在一起），也碰得到同一條弦——用來驗證「兩手捏在一起改成拉新弦」
const POS = { A: { x: 100, y: 100 }, B: { x: 120, y: 100 }, F: { x: 800, y: 100 }, S: { x: 300, y: 300 }, T: { x: 320, y: 300 } };
const HAND_DRAFT = [{ x: 300, y: 300 }, { x: 500, y: 300 }]; // 手拉出的弦（抽象：固定位置）
const MOUSE_DRAFT = [{ x: 300, y: 600 }, { x: 500, y: 600 }];
export const SCENES = {
  free: { build: true, edit: true, clear: true },
  menu: { build: false, edit: true, clear: false },
  lesson: { build: true, edit: false, clear: false },
};
const KEYS = ['h1', 'h2'];

function makeWorld(store) {
  return {
    pick: (p) => pickTarget(p, store.pickable(), { end: 30, body: 20 }),
    hold: (id, owner) => store.hold(id, owner),
    revert: () => {}, // 位置在模型裡是抽象的，放回原位不影響任何狀態
    release: (id, owner) => store.release(id, owner),
    drag: () => {},
    draftStart: () => store.draft(HAND_DRAFT[0], HAND_DRAFT[1], 'build').id,
    draftMove: () => {},
    commit: (id) => store.commit(id, 0, 'build'),
    cancel: (id) => store.cancel(id, 'build'),
    // 和主程式相同：握拳清空時滑鼠的狀態一起結束（step 之後讀這個旗標）
    clearAll: () => { store.clearAll(0); store.clearedByGesture = true; },
  };
}

// ---- 組合狀態 ----
export function initial(opts = {}) {
  const store = new StringStore({ max: 2, ringMs: 1, dissolveMs: 0 });
  const action = new ActionFSM({ world: makeWorld(store), clearHoldMs: 800, startDistance: 150 });
  return {
    opts, store, action, t: 0, scene: 'free',
    hands: { h1: { s: 'absent', from: null, pos: 'A' }, h2: { s: 'absent', from: null, pos: 'B' } },
    mouseDraft: null, mouseGrab: null,
  };
}

export function clone(st) {
  const store = new StringStore({ max: 2, ringMs: 1, dissolveMs: 0 });
  store.items = st.store.items.map((s) => ({ ...s, a: { ...s.a }, b: { ...s.b } }));
  store.nextId = st.store.nextId;
  const action = new ActionFSM({ world: makeWorld(store), clearHoldMs: 800, startDistance: 150 });
  action.mode = st.action.mode;
  action.roles = new Map(st.action.roles);
  action.edits = new Map([...st.action.edits].map(([k, v]) => [k, { ...v }]));
  action.convertMs = st.action.convertMs;
  action.build = st.action.build ? { keys: [...st.action.build.keys], id: st.action.build.id } : null;
  action.clear = st.action.clear ? { ...st.action.clear } : null;
  action.clearProgress = st.action.clearProgress;
  action.allow = { ...st.action.allow };
  return {
    opts: st.opts, store, action, t: st.t, scene: st.scene,
    hands: { h1: { ...st.hands.h1 }, h2: { ...st.hands.h2 } },
    mouseDraft: st.mouseDraft, mouseGrab: st.mouseGrab,
  };
}

// 行為抽象：對動作狀態機來說，lost（看不到）與 paused（貼邊）是同一個行為「凍結」——
// ActionFSM 不處理 lost/found/paused/resumed（狀態凍結，什麼都不做），visible 只影響拖曳（模型裡是空操作）。
// 兩者在 HandFSM 內部的差別由 HandFSM 的轉換表逐格證明（fsm.exhaustive.test.js），這裡不重複展開。
// hand：{ s: 'absent'|'open'|'pinched'|'fist'|'frozen', from（frozen 之前）, pos }
const effective = (h) => (h.s === 'frozen' ? h.from : h.s);
const pinching = (h) => effective(h) === 'pinched';
const isFist = (h) => effective(h) === 'fist';

function handKey(h) {
  if (h.s === 'absent') return ['absent'];
  // 位置只在捏住時有意義（開始拉弦、抓弦、拖曳）；張開、握拳時不影響任何狀態機
  return [h.s, h.s === 'frozen' ? h.from : null, effective(h) === 'pinched' ? h.pos : null];
}

// 標準化的狀態鍵：弦的 id 依出現順序重新編號；兩隻手互換（對稱）視為同一個狀態，取字典序較小的那個
export function keyOf(st) {
  const ids = new Map(st.store.all().map((s, i) => [s.id, i]));
  const rid = (id) => (id === null || id === undefined ? null : ids.has(id) ? ids.get(id) : 'x');
  const shared = {
    sc: st.scene, m: st.action.mode, cf: st.action.clear?.fired ?? null,
    md: rid(st.mouseDraft), mg: rid(st.mouseGrab),
  };
  const variant = (order) => {
    const rename = (k) => (k === order[0] ? 'p' : k === order[1] ? 'q' : k);
    return JSON.stringify({
      ...shared,
      h: order.map((k) => handKey(st.hands[k])),
      r: order.map((k) => st.action.role(k)),
      // 抓弦：哪一條、是不是剛抓起（convertMs 內可以改成拉新弦）
      e: order.map((k) => {
        const e = st.action.edits.get(k);
        return e ? [rid(e.stringId), st.t - e.since <= st.action.convertMs] : null;
      }),
      b: st.action.build ? [st.action.build.keys.map(rename), rid(st.action.build.id)] : null,
      s: st.store.all().map((s) => [s.state, rename(s.owner)]),
    });
  };
  const x = variant(['h1', 'h2']);
  const y = variant(['h2', 'h1']);
  return x < y ? x : y;
}

function view(st) {
  return new Map(KEYS.filter((k) => st.hands[k].s !== 'absent').map((k) => [k, {
    pp: POS[st.hands[k].pos], pinching: pinching(st.hands[k]), visible: st.hands[k].s !== 'frozen',
  }]));
}

// 時間抽象：一般步驟不推進時間；只有 time+1s 推進。
// 這樣「倒數已經過多久」「抓起多久」都只有兩種值（未滿、已滿），合併狀態時不會失真。
function step(st, events) {
  st.action.step(st.t, view(st), new Map(Object.entries(events)));
  if (st.store.clearedByGesture) { st.mouseDraft = null; st.mouseGrab = null; st.store.clearedByGesture = false; }
  for (const [k, evs] of Object.entries(events)) if (evs.includes('gone')) st.hands[k] = { s: 'absent', from: null, pos: 'A' };
  st.store.tick(st.t + 1000); // 消失動畫、振動立即結束（抽象掉時間）
}

// ---- 所有合法事件（依手的狀態機保證的順序） ----
export function events(st) {
  const out = [];
  for (const k of KEYS) {
    const h = st.hands[k];
    const go = (name, f) => out.push({ name: `${k}:${name}`, actor: k, ev: name, apply: f });
    const set = (s, patch) => { s.hands[k] = { ...s.hands[k], ...patch }; };
    if (h.s === 'absent') {
      // 新出現的手一定是張開的（HandFSM 從 open 開始），位置之後捏住時才決定
      go('appear', (s) => { s.hands[k] = { s: 'open', from: null, pos: 'A' }; });
      continue;
    }
    if (h.s === 'frozen') {
      go('unfreeze', (s) => { set(s, { s: s.hands[k].from }); step(s, { [k]: ['found'] }); });
      // 離開（gone）只會從看不到發生（HandFSM：看不到超過 graceMs）
      go('gone', (s) => step(s, { [k]: ['gone'] }));
      continue;
    }
    go('freeze', (s) => { set(s, { s: 'frozen', from: h.s }); step(s, { [k]: ['lost'] }); });
    if (h.s === 'open') {
      for (const pos of ['A', 'B', 'F', 'S', 'T']) go(`pinchStart@${pos}`, (s) => { set(s, { s: 'pinched', pos }); step(s, { [k]: ['pinchStart'] }); });
      go('fistStart', (s) => { set(s, { s: 'fist' }); step(s, { [k]: ['fistStart'] }); });
    }
    if (h.s === 'pinched') {
      go('pinchEnd', (s) => { set(s, { s: 'open' }); step(s, { [k]: ['pinchEnd'] }); });
      go('pinchCancel+fistStart', (s) => { set(s, { s: 'fist' }); step(s, { [k]: ['pinchCancel', 'fistStart'] }); });
      for (const pos of ['A', 'B', 'F', 'S', 'T']) if (pos !== h.pos) go(`move@${pos}`, (s) => { set(s, { pos }); step(s, {}); });
    }
    if (h.s === 'fist') go('fistEnd', (s) => { set(s, { s: 'open' }); step(s, { [k]: ['fistEnd'] }); });
  }
  const add = (name, f) => out.push({ name, actor: 'world', ev: name, apply: f });
  // 時間：清空倒數走完
  // 時間過了 1 秒：清空倒數（0.8 秒）走完；剛抓起的弦（0.8 秒內可改成拉新弦）變成抓很久
  add('time+1s', (s) => { s.t += 1000; step(s, {}); });
  // 滑鼠（只在允許的場景）
  if (st.mouseDraft === null && st.mouseGrab === null && SCENES[st.scene].build) {
    add('mouse:draftStart', (s) => { s.mouseDraft = s.store.draft(MOUSE_DRAFT[0], MOUSE_DRAFT[1], 'mouse').id; });
  }
  if (st.mouseDraft !== null) {
    add('mouse:commit', (s) => { s.store.commit(s.mouseDraft, s.t, 'mouse'); s.mouseDraft = null; });
    add('mouse:cancel', (s) => { s.store.cancel(s.mouseDraft, 'mouse'); s.mouseDraft = null; });
  }
  if (st.mouseDraft === null && st.mouseGrab === null && SCENES[st.scene].edit && st.store.pickable().length) {
    add('mouse:grab', (s) => { const id = s.store.pickable()[0].id; if (s.store.hold(id, 'mouse')) s.mouseGrab = id; });
  }
  if (st.mouseGrab !== null) add('mouse:release', (s) => { s.store.release(s.mouseGrab, 'mouse'); s.mouseGrab = null; });
  // 關卡回饋結束的清理
  add('lessonCleanup', (s) => {
    // opts.buggyCleanup：重現舊缺陷（清理不看擁有者、什麼弦都清），用來證明模型檢查抓得到
    const targets = s.opts.buggyCleanup ? s.store.all() : finishedStrings(s.store.all());
    for (const x of [...targets]) s.store.dissolve(x.id, s.t, { force: !!s.opts.buggyCleanup });
    s.store.tick(s.t + 1000);
  });
  // 整體清除（換場景、按清空）：主程式會一起結束動作與滑鼠
  for (const sc of Object.keys(SCENES)) {
    add(`scene→${sc}`, (s) => {
      s.store.clearAll(s.t);
      s.store.tick(s.t + 1000);
      s.action.abort(view(s));
      s.action.allow = { ...SCENES[sc] };
      s.scene = sc;
      s.mouseDraft = null;
      s.mouseGrab = null;
    });
  }
  return out;
}

// ---- 交互的不變條件：回傳違反的條件名稱（空陣列 = 全部成立） ----
export function violations(st) {
  const bad = [];
  const { action, store } = st;
  if (!['idle', 'building', 'clearing'].includes(action.mode)) bad.push('mode 不合法');
  if (action.mode === 'clearing' && !action.allow.clear) bad.push('不允許清空的場景卻在清空中（倒數走完會清掉選項弦）');
  if (action.mode === 'building') {
    const d = store.get(action.build?.id);
    if (d?.state !== 'drafting' || d.owner !== 'build') bad.push('拉弦中：動作的弦不見了或不是拉弦中');
    if (KEYS.filter((k) => action.role(k) === 'build').length !== 2) bad.push('拉弦中：不是剛好兩隻手');
  } else if (KEYS.some((k) => action.role(k) === 'build')) bad.push('沒在拉弦，卻有手是 build');
  if (st.mouseDraft !== null && store.get(st.mouseDraft)?.state !== 'drafting') bad.push('滑鼠拉弦中：弦不見了');
  if (st.mouseGrab !== null && store.get(st.mouseGrab)?.owner !== 'mouse') bad.push('滑鼠抓著：弦不在滑鼠手上');
  for (const s of store.all()) {
    if (s.state === 'held' && !(s.owner === 'mouse' || action.role(s.owner) === 'edit')) bad.push('被抓著的弦，擁有者不是正在編輯的手或滑鼠');
    if (s.state === 'drafting' && !['build', 'mouse'].includes(s.owner)) bad.push('拉弦中的弦沒有正確的擁有者');
    if (s.state === 'drafting' && s.owner === 'build' && action.build?.id !== s.id) bad.push('孤兒：屬於拉弦動作，但動作沒在拉它');
    if (s.state === 'drafting' && s.owner === 'mouse' && st.mouseDraft !== s.id) bad.push('孤兒：屬於滑鼠，但滑鼠沒在拉它');
  }
  for (const k of KEYS) {
    const h = st.hands[k];
    const role = action.role(k);
    if (h.s === 'absent' && role !== 'free') bad.push(`${k} 已離開，卻還有角色 ${role}`);
    if (['armed', 'build', 'edit', 'spent'].includes(role) && !pinching(h)) bad.push(`${k} 角色 ${role}，手卻沒在捏`);
    if (h.s !== 'absent' && (role === 'fist') !== isFist(h)) bad.push(`${k} 握拳角色與手的狀態不一致`);
    if (role === 'edit') {
      const e = action.edits.get(k);
      if (!e || store.get(e.stringId)?.owner !== k) bad.push(`${k} 在編輯，但弦不在它手上`);
    }
    if (action.canPluck(k) && role !== 'free') bad.push(`${k} 不是 free 卻能撥弦`);
  }
  return bad;
}

// ---- 窮舉 ----
// 投影：把組合狀態縮成人看得懂的幾個維度，用來產生交互矩陣
export function project(st) {
  return `${st.scene}/${st.action.mode}`;
}
const eventType = (name) => name.replace(/^h[12]:/, '手:').replace(/@[ABFST]$/, '');

export function explore({ limit = 3000000, onLevel = null, ...opts } = {}) {
  const start = initial(opts);
  const seen = new Set([keyOf(start)]);
  let queue = [start];
  let transitions = 0;
  const failures = new Map(); // 違反的條件 → 第一個反例（最短路徑，因為是廣度優先）
  const matrix = new Map();   // 投影狀態 → 事件種類 → 結果投影的集合
  const parent = new Map();   // 狀態鍵 → [上一個狀態鍵, 事件]：還原反例路徑
  while (queue.length) {
    const next = [];
    for (const st of queue) {
      const fromKey = keyOf(st);
      const fromP = project(st);
      for (const e of events(st)) {
        const n = clone(st);
        e.apply(n);
        n.store.tick(n.t + 1000); // 實際程式每一幀都會推進弦的動畫；模型裡每個事件後推進一次
        transitions++;
        const toKey = keyOf(n);
        const row = matrix.get(fromP) ?? new Map();
        matrix.set(fromP, row);
        const cell = row.get(eventType(e.name)) ?? new Set();
        row.set(eventType(e.name), cell);
        cell.add(project(n));
        if (!seen.has(toKey)) {
          if (seen.size >= limit) throw new Error(`狀態超過上限 ${limit}`);
          seen.add(toKey);
          parent.set(toKey, [fromKey, e.name]);
          next.push(n);
          for (const b of violations(n)) if (!failures.has(b)) failures.set(b, { to: toKey, path: pathTo(parent, toKey) });
        }
      }
    }
    queue = next;
    onLevel?.({ states: seen.size, frontier: next.length, transitions });
  }
  return { states: seen.size, transitions, failures, matrix };
}

function pathTo(parent, key) {
  const path = [];
  while (parent.has(key)) { const [prev, ev] = parent.get(key); path.unshift(ev); key = prev; }
  return path;
}

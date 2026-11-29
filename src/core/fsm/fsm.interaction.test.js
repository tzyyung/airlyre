// 狀態機之間的交互：成功與失敗的路徑都要測。
// 曾經出過的問題：動作狀態機正在拉弦，關卡回饋結束的清理把那條弦清掉（使用者回報：拉到一半弦不見了）。
// 當時弦的狀態機允許任何人讓弦消失，交互的地方沒有測試，單一狀態機的測試全部通過。
import { describe, it, expect } from 'vitest';
import { HandFSM } from './handFsm.js';
import { ActionFSM } from './actionFsm.js';
import { StringStore, finishedStrings } from './stringFsm.js';
import { pickTarget } from '../editor.js';

const HO = { enter: 0.18, exit: 0.4, holdMs: 0, releaseMs: 0, fistMs: 120, graceMs: 250 };

// 和主程式相同的接法：動作狀態機用 'build' 的身分操作拉弦中的弦
function makeWorld(store) {
  return {
    pick: (p) => pickTarget(p, store.pickable(), { end: 30, body: 20 }),
    hold: (id, owner) => store.hold(id, owner),
    release: (id, owner) => store.release(id, owner),
    drag: (id, target, p) => {
      const s = store.get(id);
      if (s?.state === 'held') s[target.part === 'body' ? 'a' : target.part] = { ...p };
    },
    draftStart: (a, b) => store.draft(a, b, 'build').id,
    draftMove: (id, a, b) => {
      const s = store.get(id);
      if (s?.state === 'drafting') { s.a = { ...a }; s.b = { ...b }; }
    },
    commit: (id) => store.commit(id, 0, 'build'),
    cancel: (id) => store.cancel(id, 'build'),
    clearAll: () => store.clearAll(0),
  };
}

function setup() {
  const store = new StringStore({ max: 8, ringMs: 300, dissolveMs: 200 });
  const action = new ActionFSM({ world: makeWorld(store), clearHoldMs: 800 });
  const view = (pp1, pp2, pinching = true) => new Map([
    ['h1', { pp: pp1, pinching, visible: true }],
    ['h2', { pp: pp2, pinching, visible: true }],
  ]);
  return { store, action, view };
}

// 讓兩隻手開始拉弦，回傳拉弦中的弦
function startBuilding({ store, action, view }) {
  action.step(0, view({ x: 100, y: 100 }, { x: 120, y: 100 }), new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
  action.step(16, view({ x: 100, y: 100 }, { x: 400, y: 100 }), new Map());
  return store.all().find((s) => s.state === 'drafting' && s.owner === 'build');
}

describe('交互：拉弦中 × 關卡清理', () => {
  it('成功：回饋結束的清理不會清掉正在拉的弦；放開後照常固定', () => {
    const ctx = setup();
    const draft = startBuilding(ctx);
    expect(ctx.action.mode).toBe('building');
    // 關卡清理（主程式：回饋結束時）
    for (const s of finishedStrings(ctx.store.all())) ctx.store.dissolve(s.id, 20);
    expect(draft.state).toBe('drafting');
    ctx.action.step(40, ctx.view({ x: 100, y: 100 }, { x: 400, y: 100 }), new Map([['h1', ['pinchEnd']]]));
    expect(draft.state).toBe('resting');
  });

  it('失敗：就算清理程式誤把拉弦中的弦叫去消失，弦的狀態機也會拒絕', () => {
    const ctx = setup();
    const draft = startBuilding(ctx);
    expect(ctx.store.dissolve(draft.id, 20)).toBe(false);
    expect(draft.state).toBe('drafting');
  });
});

describe('交互：拉弦中 × 整體清除（換場景、清空）', () => {
  it('強制清除後動作狀態機要跟著結束，之後放開不會固定任何東西', () => {
    const ctx = setup();
    const draft = startBuilding(ctx);
    ctx.store.clearAll(20);
    ctx.action.abort(ctx.view({ x: 100, y: 100 }, { x: 400, y: 100 }));
    expect(ctx.action.mode).toBe('idle');
    expect(ctx.action.role('h1')).toBe('spent');
    ctx.action.step(40, ctx.view({ x: 100, y: 100 }, { x: 400, y: 100 }, false), new Map([['h1', ['pinchEnd']], ['h2', ['pinchEnd']]]));
    expect(ctx.store.all().filter((s) => s.state === 'resting')).toHaveLength(0);
    expect(draft.state).toBe('dissolving');
  });
});

describe('交互：清空中 × 換場景（模型檢查找到的反例）', () => {
  it('兩手握拳清空到一半換到選單：清空中要結束，倒數走完也不會清掉任何弦', () => {
    const ctx = setup();
    const s = ctx.store.draft({ x: 100, y: 300 }, { x: 400, y: 300 }, 'scene');
    ctx.store.commit(s.id, 0, 'scene');
    const fists = new Map([['h1', { pp: { x: 0, y: 0 }, pinching: false, visible: true }], ['h2', { pp: { x: 50, y: 0 }, pinching: false, visible: true }]]);
    ctx.action.step(0, fists, new Map([['h1', ['fistStart']], ['h2', ['fistStart']]]));
    expect(ctx.action.mode).toBe('clearing');
    // 換場景（主程式 enterScene）：結束動作、改成選單允許的動作
    ctx.action.abort(fists);
    ctx.action.allow = { build: false, edit: true, clear: false };
    expect(ctx.action.mode).toBe('idle');
    ctx.action.step(2000, fists, new Map());
    expect(s.state).toBe('resting');
  });
});

describe('交互：手 × 滑鼠搶同一條弦', () => {
  function withRestingString() {
    const ctx = setup();
    const s = ctx.store.draft({ x: 100, y: 300 }, { x: 400, y: 300 }, 'mouse');
    ctx.store.commit(s.id, 0, 'mouse');
    return { ...ctx, s };
  }

  it('手抓著時：滑鼠抓不走、撥不了、放不掉、叫不走', () => {
    const ctx = withRestingString();
    expect(ctx.store.hold(ctx.s.id, 'h1')).toBe(true);
    expect(ctx.store.hold(ctx.s.id, 'mouse')).toBe(false);
    expect(ctx.store.pluck(ctx.s.id, 10)).toBe(false);
    expect(ctx.store.release(ctx.s.id, 'mouse')).toBe(false);
    expect(ctx.store.dissolve(ctx.s.id, 10)).toBe(false);
    expect(ctx.s.owner).toBe('h1');
  });

  it('滑鼠拉弦中：手的動作不能固定或取消滑鼠的弦', () => {
    const ctx = setup();
    const mouseDraft = ctx.store.draft({ x: 0, y: 0 }, { x: 200, y: 0 }, 'mouse');
    expect(ctx.store.commit(mouseDraft.id, 0, 'build')).toBe(false);
    expect(ctx.store.cancel(mouseDraft.id, 'build')).toBe(false);
    expect(mouseDraft.state).toBe('drafting');
    expect(ctx.store.commit(mouseDraft.id, 0, 'mouse')).toBe(true);
  });

  it('手離開畫面（gone）：只取消手自己的弦，滑鼠拉弦中的弦不受影響', () => {
    const ctx = setup();
    const mouseDraft = ctx.store.draft({ x: 0, y: 500 }, { x: 200, y: 500 }, 'mouse');
    const handDraft = startBuilding(ctx);
    ctx.action.step(40, ctx.view({ x: 100, y: 100 }, { x: 400, y: 100 }), new Map([['h2', ['gone']]]));
    expect(ctx.store.get(handDraft.id)).toBeNull(); // 取消就移除
    expect(mouseDraft.state).toBe('drafting');
  });
});

// ============================================================================
// 擴充整合壓力測試：手 × 動作 × 弦 × 滑鼠 × 關卡清理 × 整體清除
// ============================================================================
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pickOne = (r, arr) => arr[Math.floor(r() * arr.length)];

describe('整合壓力測試：所有會操作弦的角色交錯進行', () => {
  for (let seed = 1; seed <= 30; seed++) {
    it(`種子 ${seed}：3000 幀，交互的不變條件都成立`, () => {
      const r = rng(seed);
      const store = new StringStore({ max: 5, ringMs: 300, dissolveMs: 200 });
      const action = new ActionFSM({ world: makeWorld(store), clearHoldMs: 800, startDistance: 150 });
      const hands = new Map();
      let nextKey = 1;
      let mouseDraftId = null; // 滑鼠拉弦中
      let mouseGrabId = null;  // 滑鼠抓著
      let t = 0;

      for (let frame = 0; frame < 3000; frame++) {
        t += 10 + Math.floor(r() * 30);
        if (hands.size < 2 && r() < 0.05) hands.set(`h${nextKey++}`, { fsm: new HandFSM(HO), pp: { x: 0, y: 0 }, visible: true });
        const events = new Map();
        for (const [key, h] of hands) {
          if (r() < 0.3) h.pp = { x: Math.floor(r() * 10) * 50, y: Math.floor(r() * 10) * 50 };
          h.visible = r() > 0.08;
          events.set(key, h.fsm.update(h.visible ? { visible: true, atEdge: r() < 0.05, ratio: pickOne(r, [0.05, 0.15, 0.3, 0.5, 1]), fist: r() < 0.1, t } : { visible: false, t }));
        }
        const view = new Map([...hands].map(([k, h]) => [k, { pp: h.pp, pinching: h.fsm.pinching, visible: h.visible }]));
        action.step(t, view, events);
        for (const [key, evs] of events) if (evs.includes('gone')) hands.delete(key);

        // 滑鼠：拉弦、放開、抓弦、放開
        const mp = { x: Math.floor(r() * 10) * 50, y: Math.floor(r() * 10) * 50 };
        if (mouseDraftId === null && mouseGrabId === null && r() < 0.03) mouseDraftId = store.draft(mp, mp, 'mouse').id;
        else if (mouseDraftId !== null && r() < 0.05) {
          if (r() < 0.5) store.commit(mouseDraftId, t, 'mouse');
          else store.cancel(mouseDraftId, 'mouse');
          mouseDraftId = null;
        } else if (mouseDraftId === null && mouseGrabId === null && r() < 0.03) {
          const target = pickTarget(mp, store.pickable(), { end: 30, body: 20 });
          if (target && store.hold(target.stringId, 'mouse')) mouseGrabId = target.stringId;
        } else if (mouseGrabId !== null && r() < 0.05) {
          store.release(mouseGrabId, 'mouse');
          mouseGrabId = null;
        }

        // 關卡清理（回饋結束）
        if (r() < 0.02) for (const s of finishedStrings(store.all())) store.dissolve(s.id, t);
        // 一般清除：亂叫任何一條弦消失（有擁有者的應該被拒絕）
        if (r() < 0.02 && store.all().length) store.dissolve(pickOne(r, store.all()).id, t);
        // 整體清除（換場景、按清空）：主程式會一起結束動作與滑鼠
        if (r() < 0.003) {
          store.clearAll(t);
          action.abort(view);
          mouseDraftId = null;
          mouseGrabId = null;
        }
        store.tick(t);

        // ---- 交互的不變條件 ----
        // 動作在拉弦中：它的弦一定還在、還是拉弦中、屬於拉弦動作
        if (action.mode === 'building') {
          const d = store.get(action.build.id);
          expect(d?.state).toBe('drafting');
          expect(d?.owner).toBe('build');
        }
        // 滑鼠拉弦中：它的弦一定還在
        if (mouseDraftId !== null) expect(store.get(mouseDraftId)?.state).toBe('drafting');
        // 滑鼠抓著：那條弦一定還被滑鼠抓著
        if (mouseGrabId !== null) expect(store.get(mouseGrabId)?.owner).toBe('mouse');
        for (const s of store.all()) {
          // 被抓著的弦：擁有者一定是正在編輯的手，或滑鼠
          if (s.state === 'held') expect(s.owner === 'mouse' || action.role(s.owner) === 'edit').toBe(true);
          // 有擁有者時被叫走的弦，一定是整體清除強制的
          if (s.state === 'dissolving' && s.ownerAtDissolve) expect(s.forced).toBe(true);
        }
      }
    });
  }
});

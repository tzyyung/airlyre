import { describe, it, expect } from 'vitest';
import { HandFSM } from './handFsm.js';
import { StringStore, finishedStrings } from './stringFsm.js';
import { ActionFSM } from './actionFsm.js';
import { AppFSM } from './appFsm.js';
// 真手實測的放開（含真實時間戳記）
import REAL_RELEASES from './fixtures/real-releases-2026-11-29.json';
import KEY_GRIP from './fixtures/drag-key-grip-2026-11-29.json';

const HAND_OPTS = { enter: 0.18, exit: 0.4, holdMs: 60, releaseMs: 50, fistMs: 120, graceMs: 250 };
const open = (t) => ({ visible: true, ratio: 1, fist: false, t });
const pinch = (t, ratio = 0.1) => ({ visible: true, ratio, fist: false, t });
const fist = (t) => ({ visible: true, ratio: 0.3, fist: true, t });
const gone = (t) => ({ visible: false, t });

// 依序餵入一串輸入，回傳所有事件
function feed(fsm, inputs) {
  return inputs.flatMap((i) => fsm.update(i));
}

describe('HandFSM：每隻手的姿勢', () => {
  it('捏住要持續 60ms 才送 pinchStart', () => {
    const h = new HandFSM(HAND_OPTS);
    expect(feed(h, [open(0), pinch(10), pinch(40)])).toEqual([]);
    expect(h.state).toBe('pinchPending');
    expect(feed(h, [pinch(70)])).toEqual(['pinchStart']);
    expect(h.pinching).toBe(true);
  });

  it('比例單幀跳過放開門檻，不送 pinchEnd', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [pinch(0), pinch(60)]);
    expect(feed(h, [pinch(80, 0.5), pinch(96, 0.2), pinch(112, 0.5), pinch(128, 0.3)])).toEqual([]);
    expect(h.pinching).toBe(true);
    expect(feed(h, [pinch(150, 0.5), pinch(205, 0.5)])).toEqual(['pinchEnd']);
  });

  it('手短暫消失：凍結狀態，回來繼續捏，不送 pinchEnd', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [pinch(0), pinch(60)]);
    expect(feed(h, [gone(100), gone(200)])).toEqual(['lost']);
    expect(h.pinching).toBe(true);
    expect(feed(h, [pinch(300)])).toEqual(['found']);
    expect(h.pinching).toBe(true);
  });

  it('消失超過 250ms 送 gone', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [pinch(0), pinch(60)]);
    expect(feed(h, [gone(100), gone(400)])).toEqual(['lost', 'gone']);
    expect(h.state).toBe('gone');
  });

  it('握拳要持續 120ms；拿著弦時握拳不算（食指彎著夾），要先放開', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [pinch(0), pinch(60)]);
    expect(feed(h, [fist(100), fist(150), fist(400)])).toEqual([]);
    expect(h.pinching).toBe(true);
    feed(h, [open(450), open(520)]);
    expect(h.pinching).toBe(false);
    expect(feed(h, [fist(600), fist(730)])).toEqual(['fistStart']);
    // 放開拳頭也要持續 100ms
    expect(feed(h, [open(300)])).toEqual([]);
    expect(h.state).toBe('fistExitPending');
    expect(feed(h, [open(400)])).toEqual(['fistEnd']);
    expect(h.state).toBe('open');
  });

  it('握拳只閃一下（誤判）不影響捏住', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [pinch(0), pinch(60)]);
    expect(feed(h, [fist(80), pinch(100)])).toEqual([]);
    expect(h.state).toBe('pinched');
  });

  it('forceGone 立即離開，只送一次', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [pinch(0), pinch(60), gone(100)]);
    expect(h.forceGone()).toEqual(['gone']);
    expect(h.forceGone()).toEqual([]);
  });

  it('只有 open 姿勢可以撥弦', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [open(0)]);
    expect(h.canPluck).toBe(true);
    feed(h, [pinch(10)]);
    expect(h.canPluck).toBe(false); // 快要捏也不撥
  });
});

describe('StringStore：弦的狀態與擁有權', () => {
  const mk = () => {
    const st = new StringStore({ max: 3, ringMs: 1000, dissolveMs: 500 });
    return st;
  };

  it('拉弦中（drafting）不能撥、不能抓；固定後才可以', () => {
    const st = mk();
    const s = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'build');
    expect(s.state).toBe('drafting');
    expect(st.pluckable().map((x) => x.id)).toEqual([]);
    expect(st.hold(s.id, 'h1')).toBe(false);
    st.commit(s.id, 0, 'build');
    expect(s.state).toBe('resting');
    expect(st.pluckable().map((x) => x.id)).toEqual([s.id]);
  });

  it('被一隻手抓著時，另一隻手抓不走，也不能撥', () => {
    const st = mk();
    const s = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'build');
    st.commit(s.id, 0, 'build');
    expect(st.hold(s.id, 'h1')).toBe(true);
    expect(st.hold(s.id, 'h2')).toBe(false);
    expect(st.pluckable()).toEqual([]);
    expect(st.release(s.id, 'h2')).toBe(false); // 不是擁有者不能放
    expect(st.release(s.id, 'h1')).toBe(true);
    expect(s.state).toBe('resting');
  });

  it('撥弦進入 ringing，時間到回 resting', () => {
    const st = mk();
    const s = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'build');
    st.commit(s.id, 0, 'build');
    expect(st.pluck(s.id, 100)).toBe(true);
    expect(s.state).toBe('ringing');
    st.tick(500);
    expect(s.state).toBe('ringing');
    st.tick(1200);
    expect(s.state).toBe('resting');
  });

  it('消失中（dissolving）不能互動，動畫結束才移除', () => {
    const st = mk();
    const s = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'build');
    st.commit(s.id, 0, 'build');
    st.dissolve(s.id, 100);
    expect(st.hold(s.id, 'h1')).toBe(false);
    expect(st.pluck(s.id, 150)).toBe(false);
    expect(st.all()).toHaveLength(1);
    st.tick(700);
    expect(st.all()).toHaveLength(0);
  });

  it('超過上限時，固定新弦會讓最舊的閒置弦消失', () => {
    const st = mk();
    const ids = [];
    for (let i = 0; i < 4; i++) {
      const s = st.draft({ x: 0, y: i }, { x: 100, y: i }, 'build');
      st.commit(s.id, i, 'build');
      ids.push(s.id);
    }
    expect(st.get(ids[0]).state).toBe('dissolving');
    expect(st.get(ids[3]).state).toBe('resting');
  });

  it('上限淘汰不會動到固定的弦（例如練習的「再聽一次」）', () => {
    const st = mk();
    const pinned = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'lesson');
    st.commit(pinned.id, 0, 'lesson');
    pinned.pinned = true;
    for (let i = 1; i < 6; i++) st.commit(st.draft({ x: 0, y: i }, { x: 100, y: i }, 'build').id, i, 'build');
    expect(pinned.state).toBe('resting');
  });

  it('上限淘汰不會動到被抓著的弦', () => {
    const st = mk();
    const first = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'build');
    st.commit(first.id, 0, 'build');
    st.hold(first.id, 'h1');
    for (let i = 1; i < 4; i++) st.commit(st.draft({ x: 0, y: i }, { x: 100, y: i }, 'build').id, i, 'build');
    expect(first.state).toBe('held');
  });
});

// 測試用的世界：記錄動作狀態機對弦做了什麼
function fakeWorld(strings) {
  const calls = [];
  return {
    calls,
    strings,
    pick: (p) => (p.nearString ? { stringId: 1, part: 'a' } : null),
    hold: (id, owner) => { calls.push(['hold', id, owner]); return true; },
    release: (id, owner) => calls.push(['release', id, owner]),
    drag: (id, target, p) => calls.push(['drag', id]),
    draftStart: (a, b) => { calls.push(['draftStart']); return 99; },
    draftMove: (id, a, b) => calls.push(['draftMove', id]),
    commit: (id) => calls.push(['commit', id]),
    cancel: (id) => calls.push(['cancel', id]),
    clearAll: () => calls.push(['clearAll']),
  };
}
const names = (w) => w.calls.map((c) => c[0]);

describe('ActionFSM：動作與手的角色', () => {
  const H = (pp, extra = {}) => ({ pp, pinching: true, visible: true, ...extra });

  it('兩手在空白處捏住 → 拉弦；一手放開 → 固定；另一手還捏著時，離很遠再捏不會組成新的拉弦', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
    const near = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 40, y: 0 })]]);
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, near, new Map([['h1', ['pinchStart']]]));
    expect(a.mode).toBe('idle');
    expect(a.role('h1')).toBe('armed');
    a.step(16, near, new Map([['h2', ['pinchStart']]]));
    expect(a.mode).toBe('building');
    expect(names(w)).toContain('draftStart');
    a.step(32, hands, new Map([['h1', ['pinchEnd']]]));
    expect(a.mode).toBe('idle');
    expect(names(w)).toContain('commit');
    expect(a.role('h2')).toBe('spent');
    // 拉開後（相距 300 > 150）再捏：spent 的手離太遠，不組成新的拉弦（靠近時會，見「兩手捏在一起」的測試）
    a.step(48, hands, new Map([['h1', ['pinchStart']]]));
    expect(a.mode).toBe('idle');
    a.step(64, hands, new Map([['h2', ['pinchEnd']]]));
    expect(a.role('h2')).toBe('free');
  });

  it('拉弦中手短暫消失（lost）不會固定也不會取消', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800 });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
    a.step(16, hands, new Map([['h2', ['lost']]]));
    a.step(100, hands, new Map([['h2', ['found']]]));
    expect(a.mode).toBe('building');
    expect(names(w)).not.toContain('commit');
    expect(names(w)).not.toContain('cancel');
  });

  it('拉弦中手離開（gone）或握拳（pinchCancel）→ 取消', () => {
    for (const ev of ['gone', 'pinchCancel']) {
      const w = fakeWorld();
      const a = new ActionFSM({ world: w, clearHoldMs: 800 });
      const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
      a.step(16, hands, new Map([['h2', [ev]]]));
      expect(a.mode).toBe('idle');
      expect(names(w)).toContain('cancel');
      expect(names(w)).not.toContain('commit');
    }
  });

  it('在弦附近捏住（另一隻手在遠處）→ 抓弦編輯，不會開始拉弦', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
    const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
    expect(a.role('h1')).toBe('edit');
    expect(a.role('h2')).toBe('armed');
    expect(a.mode).toBe('idle');
    a.step(16, hands, new Map());
    expect(names(w)).toContain('drag');
    a.step(32, hands, new Map([['h1', ['pinchEnd']]]));
    expect(names(w)).toContain('release');
  });

  describe('兩手捏在一起 = 拉新弦，優先於抓弦（使用者回報：弦一多很難找到空位）', () => {
    const withRevert = () => {
      const w = fakeWorld();
      w.revert = (id, owner) => w.calls.push(['revert', id, owner]);
      return w;
    };

    it('一手剛抓起弦，另一手捏過來 → 弦放回原位、放開，改成一起拉新弦', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })], ['h2', H({ x: 40, y: 0, nearString: true })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']]]));
      expect(a.role('h1')).toBe('edit');
      a.step(200, hands, new Map([['h2', ['pinchStart']]]));
      expect(a.mode).toBe('building');
      expect(a.role('h1')).toBe('build');
      expect(a.role('h2')).toBe('build');
      const n = names(w);
      expect(n.indexOf('revert')).toBeLessThan(n.indexOf('release'));
      expect(n.indexOf('release')).toBeLessThan(n.indexOf('draftStart'));
    });

    it('兩手同一幀捏在弦上 → 拉新弦，不會有一隻手抓走弦', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })], ['h2', H({ x: 40, y: 0, nearString: true })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
      expect(a.mode).toBe('building');
      expect(a.edits.size).toBe(0);
    });

    it('失敗路徑：已經抓著弦超過 0.8 秒，另一手捏過來不會搶走（照常抓弦或準備）', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })], ['h2', H({ x: 40, y: 0 })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']]]));
      a.step(900, hands, new Map([['h2', ['pinchStart']]]));
      expect(a.mode).toBe('idle');
      expect(a.role('h1')).toBe('edit');
      expect(names(w)).not.toContain('revert');
    });

    it('失敗路徑：另一手在遠處捏 → 不改成拉弦', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })], ['h2', H({ x: 400, y: 0 })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']]]));
      a.step(100, hands, new Map([['h2', ['pinchStart']]]));
      expect(a.role('h1')).toBe('edit');
      expect(a.mode).toBe('idle');
    });

    it('上一條弦剛固定、另一手還捏著（spent），再捏一次 → 接著拉下一條（實測：原本會抓走旁邊的舊弦）', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 40, y: 0, nearString: true })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
      expect(a.mode).toBe('building');
      a.step(100, hands, new Map([['h2', ['pinchEnd']]])); // h2 放開 → 固定；h1 還捏著 → spent
      expect(a.role('h1')).toBe('spent');
      a.step(260, hands, new Map([['h2', ['pinchStart']]]));
      expect(a.mode).toBe('building');
      expect(a.edits.size).toBe(0);
    });

    it('spent 的手已經放開（沒在捏）：不算夥伴', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      a.roles.set('h1', 'spent');
      const hands = new Map([['h1', H({ x: 0, y: 0 }, { pinching: false })], ['h2', H({ x: 40, y: 0 })]]);
      a.step(0, hands, new Map([['h2', ['pinchStart']]]));
      expect(a.mode).toBe('idle');
    });

    it('canPartner（畫面範圍圈也用它）：armed、還在捏的 spent、剛抓起的 edit 才算；拉弦中、選單裡都不算', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      const pinching = new Map([['h1', H({ x: 0, y: 0 })]]);
      const released = new Map([['h1', H({ x: 0, y: 0 }, { pinching: false })]]);
      a.roles.set('h1', 'armed');
      expect(a.canPartner('h1', pinching, 0)).toBe(true);
      a.roles.set('h1', 'spent');
      expect(a.canPartner('h1', pinching, 0)).toBe(true);
      expect(a.canPartner('h1', released, 0)).toBe(false);
      a.roles.set('h1', 'edit');
      a.edits.set('h1', { stringId: 1, part: 'a', since: 0 });
      expect(a.canPartner('h1', pinching, 500)).toBe(true);
      expect(a.canPartner('h1', pinching, 900)).toBe(false);
      a.roles.set('h1', 'armed');
      a.mode = 'building';
      expect(a.canPartner('h1', pinching, 0)).toBe(false);
      a.mode = 'idle';
      a.allow = { build: false, edit: true, clear: false };
      expect(a.canPartner('h1', pinching, 0)).toBe(false);
    });

    it('不允許拉弦的場景（選單）：另一手捏過來不改成拉弦', () => {
      const w = withRevert();
      const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 150 });
      a.allow = { build: false, edit: true, clear: false };
      const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })], ['h2', H({ x: 40, y: 0 })]]);
      a.step(0, hands, new Map([['h1', ['pinchStart']]]));
      a.step(100, hands, new Map([['h2', ['pinchStart']]]));
      expect(a.role('h1')).toBe('edit');
      expect(a.mode).toBe('idle');
    });
  });

  it('雙手握拳持續 0.8 秒清空一次；放開才能再清', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800 });
    const hands = new Map([['h1', H({ x: 0, y: 0 }, { pinching: false })], ['h2', H({ x: 300, y: 0 }, { pinching: false })]]);
    a.step(0, hands, new Map([['h1', ['fistStart']], ['h2', ['fistStart']]]));
    expect(a.mode).toBe('clearing');
    a.step(400, hands, new Map());
    expect(a.clearProgress).toBeCloseTo(0.5);
    a.step(800, hands, new Map());
    a.step(1600, hands, new Map());
    expect(names(w).filter((n) => n === 'clearAll')).toHaveLength(1);
    a.step(1700, hands, new Map([['h1', ['fistEnd']]]));
    expect(a.mode).toBe('idle');
  });

  it('只有一隻手握拳不清空', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800 });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['fistStart']]]));
    a.step(2000, hands, new Map());
    expect(a.mode).toBe('idle');
    expect(names(w)).not.toContain('clearAll');
  });

  it('只有 free 角色可以撥弦', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800 });
    const hands = new Map([['h1', H({ x: 0, y: 0 })]]);
    expect(a.canPluck('h1')).toBe(true);
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    expect(a.canPluck('h1')).toBe(false);
  });
});

describe('AppFSM：遊戲狀態', () => {
  it('開場 → 載入 → 鏡頭模式', () => {
    const app = new AppFSM();
    expect(app.state).toBe('intro');
    expect(app.send('start')).toBe(true);
    expect(app.state).toBe('loading');
    expect(app.send('start')).toBe(false); // 載入中重複按無效
    app.send('cameraReady');
    expect(app.state).toBe('camera');
  });

  it('鏡頭失敗 → 滑鼠模式', () => {
    const app = new AppFSM();
    app.send('start');
    app.send('cameraFailed');
    expect(app.state).toBe('mouse');
  });

  it('不合法的事件被拒絕', () => {
    const app = new AppFSM();
    expect(app.send('cameraReady')).toBe(false);
    expect(app.state).toBe('intro');
  });
});

describe('ActionFSM：雙手要先靠近才能開始拉弦', () => {
  const H = (pp) => ({ pp, pinching: true, visible: true });

  it('第二隻手捏住時距離在範圍內 → 開始拉弦', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 100 });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 80, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    a.step(16, hands, new Map([['h2', ['pinchStart']]]));
    expect(a.mode).toBe('building');
  });

  it('距離太遠 → 不拉弦，兩隻手都停在 armed', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 100 });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    a.step(16, hands, new Map([['h2', ['pinchStart']]]));
    expect(a.mode).toBe('idle');
    expect(a.role('h1')).toBe('armed');
    expect(a.role('h2')).toBe('armed');
    expect(w.calls.map((c) => c[0])).not.toContain('draftStart');
  });

  it('距離太遠後，捏著移近不會自動開始；要放開一隻手、靠近再捏', () => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800, startDistance: 100 });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
    hands.set('h2', H({ x: 50, y: 0 }));
    a.step(16, hands, new Map());
    expect(a.mode).toBe('idle');
    a.step(32, hands, new Map([['h2', ['pinchEnd']]]));
    a.step(48, hands, new Map([['h2', ['pinchStart']]]));
    expect(a.mode).toBe('building');
  });
});

describe('ActionFSM：依場景限制可用的動作', () => {
  const H = (pp) => ({ pp, pinching: true, visible: true });
  const mk = (allow) => {
    const w = fakeWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800 });
    a.allow = allow;
    return [a, w];
  };

  it('不能拉弦：雙手捏住也不會開始拉弦', () => {
    const [a, w] = mk({ build: false, edit: true, clear: true });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 10, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']], ['h2', ['pinchStart']]]));
    expect(a.mode).toBe('idle');
    expect(w.calls.map((c) => c[0])).not.toContain('draftStart');
  });

  it('不能改弦：在弦旁捏住不會抓弦，改成等另一隻手拉弦', () => {
    const [a, w] = mk({ build: true, edit: false, clear: true });
    const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    expect(a.role('h1')).toBe('armed');
    expect(w.calls.map((c) => c[0])).not.toContain('hold');
  });

  it('不能清空：雙手握拳不進入清空', () => {
    const [a, w] = mk({ build: true, edit: true, clear: false });
    const hands = new Map([['h1', H({ x: 0, y: 0 })], ['h2', H({ x: 300, y: 0 })]]);
    a.step(0, hands, new Map([['h1', ['fistStart']], ['h2', ['fistStart']]]));
    a.step(2000, hands, new Map());
    expect(a.mode).toBe('idle');
    expect(w.calls.map((c) => c[0])).not.toContain('clearAll');
  });

  it('什麼都不能做（選單）：捏住的手變 spent，放開後回到 free，仍然可以撥弦', () => {
    const [a] = mk({ build: false, edit: false, clear: false });
    const hands = new Map([['h1', H({ x: 0, y: 0, nearString: true })]]);
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    expect(a.role('h1')).toBe('spent');
    a.step(16, hands, new Map([['h1', ['pinchEnd']]]));
    expect(a.canPluck('h1')).toBe(true);
  });
});

describe('HandFSM.firm：手指開始鬆開時，位置要凍結', () => {
  it('緊緊捏住才算 firm；比例開始變大（鬆開中）就不是', () => {
    const h = new HandFSM({ ...HAND_OPTS, loosenAt: 0.26 });
    feed(h, [pinch(0), pinch(60)]);
    expect(h.firm).toBe(true);
    feed(h, [pinch(80, 0.3)]); // 還算捏住（< 0.4），但已經在鬆開
    expect(h.pinching).toBe(true);
    expect(h.firm).toBe(false);
    feed(h, [pinch(96, 0.15)]); // 又捏緊
    expect(h.firm).toBe(true);
    feed(h, [pinch(112, 0.5)]); // 放開確認中
    expect(h.firm).toBe(false);
  });

  it('沒在捏的手不是 firm', () => {
    const h = new HandFSM(HAND_OPTS);
    feed(h, [open(0)]);
    expect(h.firm).toBe(false);
  });
});

// 實測資料（2026-11-29 捏合測試：左手捏住、只動其他三指，全程沒有放開）
// 每幀約 33ms 的捏合比例。其他手指一動，模型以為整隻食指移開，比例短暫超過放開門檻 0.40
const WIGGLE_NO_RELEASE = '0.13 0.11 0.12 0.09 0.09 0.09 0.10 0.10 0.11 0.12 0.12 0.29 0.52 0.51 0.14 0.08 0.11 0.12 0.12 0.13 0.12 0.12 0.12 0.27 0.55 0.61 0.62 0.68 0.08 0.09 0.09 0.08 0.54 0.44 0.14 0.09 0.11 0.13 0.11 0.08 0.11 0.12 0.14 0.15 0.12 0.10 0.07 0.09 0.12 0.12 0.11 0.11 0.08 0.10 0.15 0.15 0.74 0.62 0.38 0.20 0.16 0.15 0.22 0.14 0.14 0.14 0.11 0.11 0.11 0.11 0.12 0.10 0.12 0.07 0.12 0.30 0.33 0.21 0.13 0.10 0.09 0.08 0.08 0.13 0.14 0.14 0.12'.split(' ').map(Number);
// 實測的真正放開：越過門檻後一直維持張開
const REAL_RELEASE = [0.11, 0.12, 0.10, 0.10, 0.09, 0.10, 0.11, 0.11, 0.13, 0.38, 0.50, 0.56, 0.57, 0.55, 0.52, 0.50, 0.53, 0.55, 0.54, 0.56, 0.55];

// 真手實測的假放開（2026-11-29）：比例跳到 0.55 又掉回 0.15，其他三指 2.6–3.6；每幀約 33ms（當時沒有記錄時間戳記）
const REAL_FALSE_RELEASE = [[0.07, 0.0], [0.13, 2.7], [0.1, 3.7], [0.54, 2.9], [0.55, 2.6], [0.44, 3.6], [0.33, 3.2], [0.15, 2.1], [0.16, 1.3], [0.18, 0.2], [0.17, 0.4], [0.17, 0.7], [0.17, 0.5], [0.14, 0.8], [0.15, 0.6]];

describe('HandFSM：只動其他三指不算放開（實測資料）', () => {
  const run = (series, releaseMs) => {
    const h = new HandFSM({ ...HAND_OPTS, releaseMs });
    feed(h, [pinch(0), pinch(60)]);
    return series.flatMap((r, i) => h.update({ visible: true, ratio: r, fist: false, t: 100 + i * 33 }));
  };

  it('放開要持續 200ms：其他手指亂動時的短暫跳動（最長約 145ms）不會被當成放開', () => {
    expect(run(WIGGLE_NO_RELEASE, 200)).not.toContain('pinchEnd');
  });

  it('真的放開仍然會被判定', () => {
    expect(run(REAL_RELEASE, 200)).toContain('pinchEnd');
  });

  it('手掌離鏡頭近：張開時比例只在 0.4 上下抖，也要在一秒內判定放開（使用者截圖量得約 0.41）', () => {
    const hover = [0.11, 0.10, 0.12, 0.33, 0.41, 0.38, 0.43, 0.39, 0.42, 0.37, 0.41, 0.39, 0.44, 0.38, 0.40, 0.42, 0.39, 0.41, 0.38, 0.43, 0.40, 0.39, 0.41, 0.38, 0.42, 0.39, 0.41, 0.40, 0.38, 0.42, 0.39, 0.41];
    const h = new HandFSM({ ...HAND_OPTS, releaseMs: 200 });
    feed(h, [pinch(0), pinch(60)]);
    let at = null;
    hover.forEach((r, i) => { if (h.update({ visible: true, ratio: r, fist: false, t: 100 + i * 33 }).includes('pinchEnd') && at === null) at = i; });
    expect(at).not.toBeNull();
    expect((at - 3) * 33).toBeLessThan(1000);
  });

  it('捏著但稍微鬆（比例 0.2 左右）不會被當成放開', () => {
    const h = new HandFSM({ ...HAND_OPTS, releaseMs: 200 });
    feed(h, [pinch(0), pinch(60)]);
    const evs = Array.from({ length: 90 }, (_, i) => h.update({ visible: true, ratio: [0.2, 0.24, 0.22, 0.25][i % 4], fist: false, t: 100 + i * 33 })).flat();
    expect(evs).not.toContain('pinchEnd');
  });

  it('序貫檢定：門檻由誤放開率 α、漏判率 β 決定（A = ln((1−β)/α)）', () => {
    expect(new HandFSM({ alpha: 0.01, beta: 0.05 }).threshold).toBeCloseTo(Math.log(0.95 / 0.01));
    // α 越小（越不能誤放開），門檻越高
    expect(new HandFSM({ alpha: 0.001 }).threshold).toBeGreaterThan(new HandFSM({ alpha: 0.01 }).threshold);
  });

  const runWith = (frames, opts = {}) => {
    const h = new HandFSM({ ...HAND_OPTS, releaseMs: 200, ...opts });
    feed(h, [pinch(0), pinch(60)]);
    let at = null;
    frames.forEach(([r, others = 0], i) => {
      if (h.update({ visible: true, ratio: r, others, fist: false, t: 100 + i * 33 }).includes('pinchEnd') && at === null) at = i;
    });
    return { h, at };
  };

  it('單向張開：比例跳高又快速掉回來（每秒降超過 3）會扣證據', () => {
    // 張開 4 幀後快速收回、再張開 3 幀：沒有扣證據的話會累積到 7 幀 ≈ 放開
    const spikes = [0.1, 0.5, 0.55, 0.6, 0.62, 0.3, 0.5, 0.55, 0.6, 0.1].map((r) => [r]);
    expect(runWith(spikes).at).toBeNull();
  });

  it('其他三指在動時，放開證據打折；三指沒動時同樣的比例照常放開', () => {
    const open = Array.from({ length: 9 }, () => 0.55);
    expect(runWith([[0.1], ...open.map((r) => [r, 0])]).at).not.toBeNull();
    expect(runWith([[0.1], ...open.map((r) => [r, 6])]).at).toBeNull();
    // 打折不是擋住：持續張開仍會放開（約 0.5 秒）
    expect(runWith([[0.1], ...Array.from({ length: 20 }, () => [0.55, 6])]).at).not.toBeNull();
  });

  it('放開時間回推：記錄證據開始累積的時間與確認延遲', () => {
    const { h, at } = runWith([[0.1], [0.5], [0.55], [0.56], [0.57], [0.55], [0.56], [0.55], [0.56]]);
    expect(at).not.toBeNull();
    expect(h.lastRelease.at).toBe(100 + 1 * 33);
    expect(h.lastRelease.latency).toBe(at * 33 - 33);
  });

  it('真手實測：每一次放開都要判定，而且在 0.7 秒內（用真實時間戳記重播）', () => {
    for (const [n, { frames }] of REAL_RELEASES.releases.entries()) {
      const h = new HandFSM({ ...HAND_OPTS, releaseMs: 200 });
      feed(h, [pinch(-200), pinch(-140)]); // 序列開始時正捏著
      let at = null;
      frames.forEach(([t, r, others]) => { if (h.update({ visible: true, ratio: r, others, fist: false, t }).includes('pinchEnd') && at === null) at = t; });
      expect(at, `第 ${n + 1} 次`).not.toBeNull();
      expect(h.lastRelease.latency, `第 ${n + 1} 次`).toBeLessThan(700);
    }
  });

  it('真手實測：比例跳到 0.55 又掉回去、繼續捏著，不算放開', () => {
    expect(runWith(REAL_FALSE_RELEASE, { releaseMs: 200 }).at).toBeNull();
  });

  it('對照：舊設定 50ms 會把這段誤判成放開', () => {
    expect(run(WIGGLE_NO_RELEASE, 50)).toContain('pinchEnd');
  });
});

describe('finishedStrings：回饋結束時只清掉作答完的弦', () => {
  it('正在拉（drafting）的弦不清（使用者回報：拉到一半弦不見了）；固定的、消失中的也不動', () => {
    const st = new StringStore({ max: 8 });
    const answered = st.draft({ x: 0, y: 0 }, { x: 100, y: 0 }, 'build');
    st.commit(answered.id, 0, 'build');
    const pulling = st.draft({ x: 0, y: 50 }, { x: 100, y: 50 }, 'build');
    const replay = st.draft({ x: 0, y: 90 }, { x: 0, y: 190 }, 'scene');
    st.commit(replay.id, 0, 'build');
    replay.pinned = true;
    const fading = st.draft({ x: 0, y: 70 }, { x: 100, y: 70 }, 'build');
    st.commit(fading.id, 0, 'build');
    st.dissolve(fading.id, 0);
    expect(finishedStrings(st.all()).map((s) => s.id)).toEqual([answered.id]);
    expect(pulling.state).toBe('drafting');
  });
});

describe('HandFSM：從畫面邊緣出去的手等比較久（實測：手掌大半出鏡頭時整隻手偵測不到）', () => {
  const start = () => {
    const h = new HandFSM({ enter: 0.18, exit: 0.4, holdMs: 0, releaseMs: 200, graceMs: 250 }); // 用預設的 edgeGraceMs
    h.update({ visible: true, ratio: 0.05, fist: false, t: 0 });
    h.update({ visible: true, ratio: 0.05, fist: false, t: 10 });
    return h;
  };

  it('貼邊暫停後消失：2.2 秒才回來（實測最久的一次），仍然是捏住（沒有送出 gone）', () => {
    const h = start();
    h.update({ visible: true, ratio: 0.05, fist: false, t: 20, atEdge: true });
    expect(h.state).toBe('paused');
    const evs = [30, 1000, 2240].flatMap((t) => h.update({ visible: false, t }));
    expect(evs).not.toContain('gone');
    h.update({ visible: true, ratio: 0.05, fist: false, t: 2250 });
    expect(h.pinching).toBe(true);
  });

  it('貼邊暫停後消失超過 3 秒：算離開', () => {
    const h = start();
    h.update({ visible: true, ratio: 0.05, fist: false, t: 20, atEdge: true });
    const evs = [30, 1000, 3100].flatMap((t) => h.update({ visible: false, t }));
    expect(evs).toContain('gone');
  });

  it('拉弦時指尖還沒碰到邊緣、只有小指那側接近邊緣就整隻手消失：也等 3 秒（使用者回報：左手移出去弦不見）', () => {
    const h = start();
    h.update({ visible: true, ratio: 0.05, fist: false, t: 20, nearEdge: true }); // 沒有暫停，只是接近邊緣
    expect(h.state).toBe('pinched');
    const evs = [30, 1000, 2000].flatMap((t) => h.update({ visible: false, t }));
    expect(evs).not.toContain('gone');
    h.update({ visible: true, ratio: 0.05, fist: false, t: 2100 });
    expect(h.pinching).toBe(true);
  });

  it('在畫面中間消失（不是從邊緣出去）：維持 0.25 秒就算離開', () => {
    const h = start();
    const evs = [30, 300].flatMap((t) => h.update({ visible: false, t }));
    expect(evs).toContain('gone');
  });
});

describe('拉著弦時食指彎下去（改用拇指壓食指側邊夾）：還算拿著（使用者回報：拖到一半會掉）', () => {
  // 跟 main.js 的設定一致
  const OPTS = { enter: 0.18, exit: 0.4, holdMs: 60, releaseMs: 200, fistMs: 300, fistExitMs: 100, graceMs: 250 };
  const CURL_AT = 0.95;
  const run = (frames) => {
    const h = new HandFSM(OPTS);
    // 先捏住（片段從 pinched 那一幀開始）
    h.update({ visible: true, ratio: 0.1, fist: false, t: -100 });
    h.update({ visible: true, ratio: 0.1, fist: false, t: -30 });
    expect(h.pinching).toBe(true);
    return frames.map(([t, ratio, fist, idx]) => ({
      idx, ev: h.update({ visible: true, ratio, fist: !!fist, indexCurled: idx < CURL_AT, t }), pinching: h.pinching, firm: h.firm,
    }));
  };

  for (const seg of KEY_GRIP.segments.filter((s) => s.kind === 'keyGrip')) {
    it(`實測 ${seg.from}ms：食指彎著的整段都還拿著、位置照樣跟手，不會判成握拳`, () => {
      const out = run(seg.frames);
      const evs = out.flatMap((o) => o.ev);
      expect(evs).not.toContain('pinchCancel');
      expect(evs).not.toContain('fistStart');
      for (const o of out.filter((o) => o.idx < CURL_AT)) {
        expect(o.pinching).toBe(true);
        expect(o.firm).toBe(true);
      }
    });
  }

  for (const seg of KEY_GRIP.segments.filter((s) => s.kind === 'release')) {
    it(`實測 ${seg.from}ms：一般張開照樣放開`, () => {
      expect(run(seg.frames).flatMap((o) => o.ev)).toContain('pinchEnd');
    });
  }

  it('食指彎著、比例很大也不放開；食指伸直張開才放開', () => {
    const h = new HandFSM(OPTS);
    h.update({ visible: true, ratio: 0.1, fist: false, t: 0 });
    h.update({ visible: true, ratio: 0.1, fist: false, t: 70 });
    const curled = [];
    for (let t = 100; t <= 2000; t += 33) curled.push(...h.update({ visible: true, ratio: 0.5, fist: true, indexCurled: true, t }));
    expect(curled).toEqual([]);
    expect(h.pinching).toBe(true);
    const opened = [];
    for (let t = 2033; t <= 2400; t += 33) opened.push(...h.update({ visible: true, ratio: 0.8, fist: false, indexCurled: false, t }));
    expect(opened).toEqual(['pinchEnd']);
  });

  it('沒有拿著弦時，食指彎著照樣可以握拳（雙手握拳清空不受影響）', () => {
    const h = new HandFSM(OPTS);
    const evs = [];
    for (let t = 0; t <= 400; t += 33) evs.push(...h.update({ visible: true, ratio: 0.4, fist: true, indexCurled: true, t }));
    expect(evs).toEqual(['fistStart']);
  });
});

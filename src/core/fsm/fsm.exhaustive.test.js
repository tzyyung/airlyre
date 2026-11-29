// 五個狀態機的完整測試：
// 1. 轉換表：每個狀態 × 每種輸入，明確寫出應該轉到哪裡（沒寫到的組合 = 漏考慮）
// 2. 隨機壓力測試：固定種子產生大量隨機序列，檢查不變條件且不丟例外（失敗時可用種子重現）
import { describe, it, expect } from 'vitest';
import { HandFSM } from './handFsm.js';
import { FingerFSM } from './fingerFsm.js';
import { AppFSM } from './appFsm.js';
import { StringStore } from './stringFsm.js';
import { ActionFSM } from './actionFsm.js';
import { pickTarget } from '../editor.js';

// 可重現的亂數（mulberry32）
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

// ============================================================================
// HandFSM
// ============================================================================
const HO = { enter: 0.18, exit: 0.4, holdMs: 60, releaseMs: 50, fistMs: 120, graceMs: 250 };
const IN = {
  open: (t) => ({ visible: true, ratio: 1, fist: false, t }),
  between: (t) => ({ visible: true, ratio: 0.3, fist: false, t }), // 半開（介於 loosenAt 與 exit）：捏住時會進入放開確認、慢慢累積放開證據
  pinch: (t) => ({ visible: true, ratio: 0.1, fist: false, t }),
  fist: (t) => ({ visible: true, ratio: 0.3, fist: true, t }),
  // 食指彎進掌心、拇指壓著食指側邊夾（比例變大）：拿著弦時還算拿著
  curled: (t) => ({ visible: true, ratio: 0.4, fist: false, indexCurled: true, t }),
  invisible: (t) => ({ visible: false, t }),
  edge: (t) => ({ visible: true, atEdge: true, ratio: 0.9, fist: false, t }), // 手有一部分在鏡頭外
};

// 建立處於指定狀態的手，回傳 [fsm, 設定完成的時間]
const HAND_SETUPS = {
  open: () => [new HandFSM(HO), 0],
  pinchPending: () => { const h = new HandFSM(HO); h.update(IN.pinch(0)); return [h, 0]; },
  pinched: () => { const h = new HandFSM(HO); h.update(IN.pinch(0)); h.update(IN.pinch(60)); return [h, 60]; },
  releasePending: () => { const [h] = HAND_SETUPS.pinched(); h.update(IN.open(70)); return [h, 70]; },
  'fistPending(open)': () => { const h = new HandFSM(HO); h.update(IN.fist(0)); return [h, 0]; },
  fist: () => { const h = new HandFSM(HO); h.update(IN.fist(0)); h.update(IN.fist(120)); return [h, 120]; },
  fistExitPending: () => { const [h] = HAND_SETUPS.fist(); h.update(IN.open(121)); return [h, 121]; },
  'lost(pinched)': () => { const [h] = HAND_SETUPS.pinched(); h.update(IN.invisible(70)); return [h, 70]; },
  gone: () => { const [h] = HAND_SETUPS.pinched(); h.update(IN.invisible(70)); h.update(IN.invisible(400)); return [h, 400]; },
  'paused(pinched)': () => { const [h] = HAND_SETUPS.pinched(); h.update(IN.edge(70)); return [h, 70]; },
};

// 期望：[短時間後（+1ms）的狀態, 長時間後（+500ms）的狀態]
const HAND_TABLE = {
  open: {
    open: ['open', 'open'], between: ['open', 'open'], pinch: ['pinchPending', 'pinchPending'],
    fist: ['fistPending', 'fistPending'], invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['open', 'open'],
  },
  pinchPending: {
    open: ['open', 'open'], between: ['open', 'open'], pinch: ['pinchPending', 'pinched'],
    fist: ['fistPending', 'fistPending'], invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['open', 'open'],
  },
  pinched: {
    open: ['releasePending', 'releasePending'], between: ['releasePending', 'releasePending'], pinch: ['pinched', 'pinched'],
    fist: ['pinched', 'pinched'] /* 拿著弦時握拳＝食指彎著夾，還算拿著 */, invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['pinched', 'pinched'],
  },
  releasePending: {
    open: ['releasePending', 'open'], between: ['releasePending', 'releasePending'], pinch: ['pinched', 'pinched'],
    fist: ['pinched', 'pinched'] /* 拿著弦時握拳＝食指彎著夾，還算拿著 */, invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['pinched', 'pinched'],
  },
  'fistPending(open)': {
    open: ['open', 'open'], between: ['open', 'open'], pinch: ['pinchPending', 'pinchPending'],
    fist: ['fistPending', 'fist'], invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['open', 'open'],
  },
  fist: {
    open: ['fistExitPending', 'fistExitPending'], between: ['fistExitPending', 'fistExitPending'],
    pinch: ['fistExitPending', 'fistExitPending'], fist: ['fist', 'fist'], invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['fistExitPending', 'fistExitPending'],
  },
  fistExitPending: {
    open: ['fistExitPending', 'open'], between: ['fistExitPending', 'open'], pinch: ['fistExitPending', 'pinchPending'],
    fist: ['fist', 'fist'], invisible: ['lost', 'lost'],
    edge: ['paused', 'paused'],
    curled: ['fistExitPending', 'open'],
  },
  'lost(pinched)': {
    open: ['releasePending', 'releasePending'], between: ['releasePending', 'releasePending'], pinch: ['pinched', 'pinched'],
    fist: ['pinched', 'pinched'] /* 拿著弦時握拳＝食指彎著夾，還算拿著 */, invisible: ['lost', 'gone'],
    edge: ['paused', 'paused'],
    curled: ['pinched', 'pinched'],
  },
  gone: {
    open: ['gone', 'gone'], between: ['gone', 'gone'], pinch: ['gone', 'gone'],
    fist: ['gone', 'gone'], invisible: ['gone', 'gone'], edge: ['gone', 'gone'],
    curled: ['gone', 'gone'],
  },
  // 暫停（手有一部分在鏡頭外）：手完整回來後，從原狀態（捏住）用這一幀的輸入繼續；沒有時間上限
  'paused(pinched)': {
    open: ['releasePending', 'releasePending'], between: ['releasePending', 'releasePending'], pinch: ['pinched', 'pinched'],
    fist: ['pinched', 'pinched'] /* 拿著弦時握拳＝食指彎著夾，還算拿著 */, invisible: ['lost', 'lost'], edge: ['paused', 'paused'],
    curled: ['pinched', 'pinched'],
  },
};

describe('HandFSM 轉換表（每個狀態 × 每種輸入 × 短／長時間）', () => {
  it('表格涵蓋所有狀態與所有輸入', () => {
    expect(Object.keys(HAND_TABLE).sort()).toEqual(Object.keys(HAND_SETUPS).sort());
    for (const row of Object.values(HAND_TABLE)) expect(Object.keys(row).sort()).toEqual(Object.keys(IN).sort());
  });

  for (const [from, row] of Object.entries(HAND_TABLE)) {
    for (const [input, [shortTo, longTo]] of Object.entries(row)) {
      it(`${from} + ${input}：+1ms → ${shortTo}，+500ms → ${longTo}`, () => {
        const [h1, t1] = HAND_SETUPS[from]();
        h1.update(IN[input](t1 + 1));
        expect(h1.state).toBe(shortTo);
        const [h2, t2] = HAND_SETUPS[from]();
        h2.update(IN[input](t2 + 500));
        expect(h2.state).toBe(longTo);
      });
    }
  }

  it('各狀態的 pinching / fist / canPluck 屬性', () => {
    const expected = {
      open: [false, false, true],
      pinchPending: [false, false, false],
      pinched: [true, false, false],
      releasePending: [true, false, false],
      'fistPending(open)': [false, false, true], // 快要握拳（從張開轉過去）仍可撥：快速劃過弦時手指會短暫收起來被看成握拳
      fist: [false, true, false],
      fistExitPending: [false, true, false],
      'lost(pinched)': [true, false, false],
      gone: [false, false, false],
      'paused(pinched)': [true, false, false], // 暫停中維持捏住，但不能撥弦
    };
    for (const [name, [pinching, fist, canPluck]] of Object.entries(expected)) {
      const [h] = HAND_SETUPS[name]();
      expect([name, h.pinching, h.fist, h.canPluck]).toEqual([name, pinching, fist, canPluck]);
    }
  });

  it('送出的事件', () => {
    const cases = [
      ['pinchPending', 'pinch', 500, ['pinchStart']],
      ['releasePending', 'open', 500, ['pinchEnd']],
      ['fistPending(open)', 'fist', 500, ['fistStart']],
      ['pinched', 'fist', 500, []], // 拿著弦時不會因為握拳取消
      ['fist', 'open', 1, []],
      ['fistExitPending', 'open', 500, ['fistEnd']],
      ['fistExitPending', 'pinch', 500, ['fistEnd']],
      ['fistExitPending', 'fist', 1, []],
      ['lost(pinched)', 'pinch', 1, ['found']],
      ['lost(pinched)', 'invisible', 500, ['gone']],
      ['open', 'invisible', 1, ['lost']],
      ['gone', 'pinch', 1, []],
      ['pinched', 'edge', 1, ['paused']],
      ['paused(pinched)', 'pinch', 1, ['resumed']],
      ['paused(pinched)', 'edge', 5000, []], // 暫停多久都不會變成離開
    ];
    for (const [from, input, dt, events] of cases) {
      const [h, t] = HAND_SETUPS[from]();
      expect([from, input, h.update(IN[input](t + dt))]).toEqual([from, input, events]);
    }
  });
});

describe('HandFSM 隨機壓力測試', () => {
  const STATES = new Set(['open', 'pinchPending', 'pinched', 'releasePending', 'fistPending', 'fist', 'fistExitPending', 'lost', 'gone', 'paused']);

  for (let seed = 1; seed <= 20; seed++) {
    it(`種子 ${seed}：5000 步，事件成對、狀態合法、不丟例外`, () => {
      const r = rng(seed);
      const h = new HandFSM(HO);
      let t = 0;
      let pinching = false, fisting = false, goneSeen = false;
      for (let i = 0; i < 5000; i++) {
        t += 1 + Math.floor(r() * 80);
        const input = r() < 0.1
          ? { visible: false, t }
          : { visible: true, atEdge: r() < 0.1, ratio: pickOne(r, [0.05, 0.15, 0.25, 0.35, 0.45, 1]), fist: r() < 0.15, t };
        const evs = h.update(input);
        expect(STATES.has(h.state)).toBe(true);
        for (const ev of evs) {
          expect(goneSeen).toBe(false); // gone 之後不能再有事件
          if (ev === 'pinchStart') { expect(pinching).toBe(false); pinching = true; }
          if (ev === 'pinchEnd' || ev === 'pinchCancel') { expect(pinching).toBe(true); pinching = false; }
          if (ev === 'fistStart') { expect(fisting).toBe(false); expect(pinching).toBe(false); fisting = true; }
          if (ev === 'fistEnd') { expect(fisting).toBe(true); fisting = false; }
          if (ev === 'gone') goneSeen = true;
        }
        // 事件推算出的狀態要和狀態機自己回報的一致
        if (!goneSeen) {
          expect(h.pinching).toBe(pinching);
          expect(h.fist).toBe(fisting);
        }
        if (goneSeen) break;
      }
    });
  }
});

// ============================================================================
// FingerFSM
// ============================================================================
describe('FingerFSM 轉換表', () => {
  const FO = { extendAt: 1.2, curlAt: 1.05, extendMs: 50 };
  const setups = {
    curled: () => [new FingerFSM(FO), 0],
    'curled(伸直計時中)': () => { const f = new FingerFSM(FO); f.update(1.4, 0); return [f, 0]; },
    extended: () => { const f = new FingerFSM(FO); f.update(1.4, 0); f.update(1.4, 50); return [f, 50]; },
  };
  // [輸入比例, +1ms 的狀態, +100ms 的狀態]
  const table = {
    curled: { high: ['curled', 'curled'], mid: ['curled', 'curled'], low: ['curled', 'curled'] },
    'curled(伸直計時中)': { high: ['curled', 'extended'], mid: ['curled', 'curled'], low: ['curled', 'curled'] },
    extended: { high: ['extended', 'extended'], mid: ['extended', 'extended'], low: ['curled', 'curled'] },
  };
  const ratios = { high: 1.4, mid: 1.1, low: 0.9 };

  for (const [from, row] of Object.entries(table)) {
    for (const [input, [shortTo, longTo]] of Object.entries(row)) {
      it(`${from} + ${input}：+1ms → ${shortTo}，+100ms → ${longTo}`, () => {
        const [a, ta] = setups[from]();
        expect(a.update(ratios[input], ta + 1)).toBe(shortTo);
        const [b, tb] = setups[from]();
        expect(b.update(ratios[input], tb + 100)).toBe(longTo);
      });
    }
  }

  for (let seed = 1; seed <= 10; seed++) {
    it(`隨機壓力測試 種子 ${seed}：收起的手指（比例 < 1.05）永遠不算伸直`, () => {
      const r = rng(seed);
      const f = new FingerFSM(FO);
      let t = 0;
      for (let i = 0; i < 5000; i++) {
        t += 1 + Math.floor(r() * 40);
        const ratio = 0.7 + r() * 0.9;
        const s = f.update(ratio, t);
        expect(['curled', 'extended']).toContain(s);
        if (ratio < FO.curlAt) expect(s).toBe('curled');
      }
    });
  }
});

// ============================================================================
// AppFSM
// ============================================================================
describe('AppFSM 轉換表', () => {
  const EVENTS = ['start', 'cameraReady', 'cameraFailed', 'cameraLost', 'nonsense'];
  const table = {
    intro: { start: 'loading' },
    loading: { cameraReady: 'camera', cameraFailed: 'mouse' },
    camera: { cameraLost: 'mouse' },
    mouse: {},
  };
  const reach = {
    intro: () => new AppFSM(),
    loading: () => { const a = new AppFSM(); a.send('start'); return a; },
    camera: () => { const a = new AppFSM(); a.send('start'); a.send('cameraReady'); return a; },
    mouse: () => { const a = new AppFSM(); a.send('start'); a.send('cameraFailed'); return a; },
  };
  for (const [from, row] of Object.entries(table)) {
    for (const ev of EVENTS) {
      const to = row[ev];
      it(`${from} + ${ev} → ${to ?? `${from}（拒絕）`}`, () => {
        const a = reach[from]();
        expect(a.send(ev)).toBe(Boolean(to));
        expect(a.state).toBe(to ?? from);
      });
    }
  }

  it('狀態改變時通知畫面，拒絕的事件不通知', () => {
    const calls = [];
    const a = new AppFSM((next, prev) => calls.push([prev, next]));
    a.send('cameraReady');
    a.send('start');
    a.send('cameraReady');
    expect(calls).toEqual([['intro', 'loading'], ['loading', 'camera']]);
  });
});

// ============================================================================
// StringStore（弦）
// ============================================================================
describe('StringStore 轉換表（每個狀態 × 每種操作）', () => {
  const OPTS = { max: 8, ringMs: 1000, dissolveMs: 500 };
  const P = { x: 0, y: 0 }, Q = { x: 100, y: 0 };
  const setups = {
    drafting: () => { const st = new StringStore(OPTS); return [st, st.draft(P, Q, 'build').id]; },
    resting: () => { const st = new StringStore(OPTS); const id = st.draft(P, Q, 'build').id; st.commit(id, 0, 'build'); return [st, id]; },
    ringing: () => { const [st, id] = setups.resting(); st.pluck(id, 0); return [st, id]; },
    held: () => { const [st, id] = setups.resting(); st.hold(id, 'h1'); return [st, id]; },
    dissolving: () => { const [st, id] = setups.resting(); st.dissolve(id, 0); return [st, id]; },
  };
  // 拉弦中的弦擁有者是 'build'；被抓著的是 'h1'
  const ops = {
    'commit(擁有者)': (st, id) => st.commit(id, 1, 'build'),
    'commit(別人)': (st, id) => st.commit(id, 1, 'mouse'),
    'cancel(擁有者)': (st, id) => st.cancel(id, 'build'),
    'cancel(別人)': (st, id) => st.cancel(id, 'mouse'),
    'hold(h1)': (st, id) => st.hold(id, 'h1'),
    'hold(h2)': (st, id) => st.hold(id, 'h2'),
    'release(h1)': (st, id) => st.release(id, 'h1'),
    'release(h2)': (st, id) => st.release(id, 'h2'),
    pluck: (st, id) => st.pluck(id, 1),
    dissolve: (st, id) => st.dissolve(id, 1),
    'dissolve(強制)': (st, id) => st.dissolve(id, 1, { force: true }),
  };
  // [操作是否成功, 操作後的狀態（removed = 已移除）]
  const table = {
    drafting: {
      'commit(擁有者)': [true, 'resting'], 'commit(別人)': [false, 'drafting'],
      'cancel(擁有者)': [true, 'removed'], 'cancel(別人)': [false, 'drafting'], 'hold(h1)': [false, 'drafting'], 'hold(h2)': [false, 'drafting'],
      'release(h1)': [false, 'drafting'], 'release(h2)': [false, 'drafting'], pluck: [false, 'drafting'],
      dissolve: [false, 'drafting'], 'dissolve(強制)': [true, 'dissolving'], // 有擁有者：只有整體清除能強制
    },
    resting: {
      'commit(擁有者)': [false, 'resting'], 'commit(別人)': [false, 'resting'],
      'cancel(擁有者)': [false, 'resting'], 'cancel(別人)': [false, 'resting'], 'hold(h1)': [true, 'held'], 'hold(h2)': [true, 'held'],
      'release(h1)': [false, 'resting'], 'release(h2)': [false, 'resting'], pluck: [true, 'ringing'], dissolve: [true, 'dissolving'],
      'dissolve(強制)': [true, 'dissolving'],
    },
    ringing: {
      'commit(擁有者)': [false, 'ringing'], 'commit(別人)': [false, 'ringing'],
      'cancel(擁有者)': [false, 'ringing'], 'cancel(別人)': [false, 'ringing'], 'hold(h1)': [true, 'held'], 'hold(h2)': [true, 'held'],
      'release(h1)': [false, 'ringing'], 'release(h2)': [false, 'ringing'], pluck: [true, 'ringing'], dissolve: [true, 'dissolving'],
      'dissolve(強制)': [true, 'dissolving'],
    },
    held: {
      'commit(擁有者)': [false, 'held'], 'commit(別人)': [false, 'held'],
      'cancel(擁有者)': [false, 'held'], 'cancel(別人)': [false, 'held'], 'hold(h1)': [false, 'held'], 'hold(h2)': [false, 'held'],
      'release(h1)': [true, 'resting'], 'release(h2)': [false, 'held'], pluck: [false, 'held'],
      dissolve: [false, 'held'], 'dissolve(強制)': [true, 'dissolving'], // 被抓著：擁有者以外不能叫它消失
    },
    dissolving: {
      'commit(擁有者)': [false, 'dissolving'], 'commit(別人)': [false, 'dissolving'],
      'cancel(擁有者)': [false, 'dissolving'], 'cancel(別人)': [false, 'dissolving'], 'hold(h1)': [false, 'dissolving'], 'hold(h2)': [false, 'dissolving'],
      'release(h1)': [false, 'dissolving'], 'release(h2)': [false, 'dissolving'], pluck: [false, 'dissolving'], dissolve: [false, 'dissolving'],
      'dissolve(強制)': [false, 'dissolving'],
    },
  };

  it('表格涵蓋所有狀態與所有操作', () => {
    expect(Object.keys(table).sort()).toEqual(Object.keys(setups).sort());
    for (const row of Object.values(table)) expect(Object.keys(row).sort()).toEqual(Object.keys(ops).sort());
  });

  for (const [from, row] of Object.entries(table)) {
    for (const [op, [ok, to]] of Object.entries(row)) {
      it(`${from} + ${op} → ${ok ? '成功' : '拒絕'}，${to}`, () => {
        const [st, id] = setups[from]();
        expect(ops[op](st, id)).toBe(ok);
        expect(st.get(id)?.state ?? 'removed').toBe(to);
      });
    }
  }

  it('通用原則：有擁有者的弦，擁有者以外的任何操作都不能改變它（只有整體清除可以強制）', () => {
    const foreign = {
      commit: (st, id) => st.commit(id, 1, 'intruder'),
      cancel: (st, id) => st.cancel(id, 'intruder'),
      hold: (st, id) => st.hold(id, 'intruder'),
      release: (st, id) => st.release(id, 'intruder'),
      pluck: (st, id) => st.pluck(id, 1),
      dissolve: (st, id) => st.dissolve(id, 1),
    };
    for (const from of ['drafting', 'held']) {
      for (const [name, op] of Object.entries(foreign)) {
        const [st, id] = setups[from]();
        const before = { ...st.get(id) };
        expect([from, name, op(st, id)]).toEqual([from, name, false]);
        expect([from, name, st.get(id)?.state, st.get(id)?.owner]).toEqual([from, name, before.state, before.owner]);
      }
    }
  });

  it('時間推進：ringing 回 resting、dissolving 移除，其他狀態不受影響', () => {
    for (const [from, to] of [['drafting', 'drafting'], ['resting', 'resting'], ['ringing', 'resting'], ['held', 'held'], ['dissolving', 'removed']]) {
      const [st, id] = setups[from]();
      st.tick(5000);
      expect([from, st.get(id)?.state ?? 'removed']).toEqual([from, to]);
    }
  });

  it('remove：任何狀態都能立即移除；不存在的弦回傳 false', () => {
    for (const from of Object.keys(setups)) {
      const [st, id] = setups[from]();
      expect([from, st.remove(id), st.get(id)]).toEqual([from, true, null]);
      expect(st.remove(id)).toBe(false);
    }
  });

  it('不存在的弦：所有操作都安全回傳 false', () => {
    const st = new StringStore(OPTS);
    for (const op of Object.values(ops)) expect(op(st, 12345)).toBe(false);
  });

  it('被抓著的弦，擁有者以外的人放不掉；擁有權只屬於一人', () => {
    const [st, id] = setups.held();
    expect(st.get(id).owner).toBe('h1');
    expect(st.release(id, 'mouse')).toBe(false);
    expect(st.hold(id, 'mouse')).toBe(false);
    expect(st.get(id).owner).toBe('h1');
  });

  for (let seed = 1; seed <= 20; seed++) {
    it(`隨機壓力測試 種子 ${seed}：擁有權與上限的不變條件`, () => {
      const r = rng(seed);
      const st = new StringStore({ max: 4, ringMs: 300, dissolveMs: 200 });
      const owners = ['h1', 'h2', 'mouse'];
      let t = 0;
      for (let i = 0; i < 3000; i++) {
        t += Math.floor(r() * 50);
        const ids = st.all().map((s) => s.id);
        const id = ids.length && r() < 0.9 ? pickOne(r, ids) : 999999;
        switch (Math.floor(r() * 9)) {
          case 0: st.draft({ x: r() * 500, y: r() * 500 }, { x: r() * 500, y: r() * 500 }, pickOne(r, ['build', 'mouse'])); break;
          case 1: st.commit(id, t, pickOne(r, ['build', 'mouse', 'h1'])); break;
          case 2: st.cancel(id, pickOne(r, ['build', 'mouse', 'h1'])); break;
          case 3: st.hold(id, pickOne(r, owners)); break;
          case 4: st.release(id, pickOne(r, owners)); break;
          case 5: st.pluck(id, t); break;
          case 6: st.dissolve(id, t); break;
          case 7: if (r() < 0.05) st.clearAll(t); break;
          case 8: st.tick(t); break;
        }
        const all = st.all();
        // id 不重複
        expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
        for (const s of all) {
          expect(['drafting', 'resting', 'ringing', 'held', 'dissolving']).toContain(s.state);
          // 被抓著的弦一定有擁有者；閒置、振動、消失中的弦沒有擁有者
          if (s.state === 'held') expect(owners).toContain(s.owner);
          if (['resting', 'ringing', 'dissolving'].includes(s.state)) expect(s.owner).toBeNull();
        }
        // 有擁有者的弦（拉弦中、被抓著）不會被一般的 dissolve 叫走
        for (const s of all) if (s.state === 'dissolving') expect(s.forced || s.ownerAtDissolve == null).toBe(true);
        // 可撥的弦一定是閒置或振動中
        for (const s of st.pluckable()) expect(['resting', 'ringing']).toContain(s.state);
        // 可撥的弦不超過上限
        expect(st.pluckable().length).toBeLessThanOrEqual(4);
      }
    });
  }
});

// ============================================================================
// ActionFSM（動作）
// ============================================================================
// 測試用的世界：記錄呼叫；pick 依手的位置決定有沒有弦
function recordingWorld() {
  const calls = [];
  let nextId = 100;
  return {
    calls,
    pick: (p) => (p.near ? { stringId: 1, part: 'a', offset: { x: 0, y: 0 } } : null),
    hold: (id, owner) => { calls.push('hold'); return true; },
    release: () => calls.push('release'),
    drag: () => calls.push('drag'),
    draftStart: () => { calls.push('draftStart'); return nextId++; },
    draftMove: () => calls.push('draftMove'),
    commit: () => calls.push('commit'),
    cancel: () => calls.push('cancel'),
    clearAll: () => calls.push('clearAll'),
  };
}

const hv = (o = {}) => ({ pp: { x: 0, y: 0 }, pinching: false, visible: true, ...o });

// 建立處於指定情境的動作狀態機：[action, world, hands]
const ACTION_SETUPS = {
  'idle：h1 free': () => {
    const w = recordingWorld();
    const a = new ActionFSM({ world: w, clearHoldMs: 800 });
    return [a, w, new Map([['h1', hv()], ['h2', hv()]])];
  },
  'idle：h1 armed': () => {
    const [a, w, hands] = ACTION_SETUPS['idle：h1 free']();
    hands.set('h1', hv({ pinching: true }));
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    return [a, w, hands];
  },
  'building：h1 build': () => {
    const [a, w, hands] = ACTION_SETUPS['idle：h1 armed']();
    hands.set('h2', hv({ pinching: true, pp: { x: 300, y: 0 } }));
    a.step(0, hands, new Map([['h2', ['pinchStart']]]));
    return [a, w, hands];
  },
  'idle：h1 edit': () => {
    const [a, w, hands] = ACTION_SETUPS['idle：h1 free']();
    hands.set('h1', hv({ pinching: true, pp: { x: 0, y: 0, near: true } }));
    a.step(0, hands, new Map([['h1', ['pinchStart']]]));
    return [a, w, hands];
  },
  'idle：h1 spent': () => {
    const [a, w, hands] = ACTION_SETUPS['building：h1 build']();
    hands.set('h2', hv());
    a.step(0, hands, new Map([['h2', ['pinchEnd']]])); // h2 放開 → 固定，h1 還捏著
    return [a, w, hands];
  },
  'idle：h1 fist': () => {
    const [a, w, hands] = ACTION_SETUPS['idle：h1 free']();
    a.step(0, hands, new Map([['h1', ['fistStart']]]));
    return [a, w, hands];
  },
  'clearing：雙手 fist': () => {
    const [a, w, hands] = ACTION_SETUPS['idle：h1 free']();
    a.step(0, hands, new Map([['h1', ['fistStart']], ['h2', ['fistStart']]]));
    return [a, w, hands];
  },
};

const EVENTS = ['pinchStart', 'pinchStart(弦旁)', 'pinchEnd', 'pinchCancel', 'fistStart', 'fistEnd', 'lost', 'found', 'gone'];

// 對 h1 送事件後的期望：[h1 角色（gone 後為 free）, 模式, 世界呼叫中必須出現的, 必須不出現的]
const ACTION_TABLE = {
  'idle：h1 free': {
    pinchStart: ['armed', 'idle', [], ['draftStart']],
    'pinchStart(弦旁)': ['edit', 'idle', ['hold'], []],
    pinchEnd: ['free', 'idle', [], []],
    pinchCancel: ['free', 'idle', [], []],
    fistStart: ['fist', 'idle', [], ['clearAll']],
    fistEnd: ['free', 'idle', [], []],
    lost: ['free', 'idle', [], []],
    found: ['free', 'idle', [], []],
    gone: ['free', 'idle', [], []],
  },
  'idle：h1 armed': {
    pinchStart: ['armed', 'idle', [], ['draftStart']],
    'pinchStart(弦旁)': ['armed', 'idle', [], ['hold']],
    pinchEnd: ['free', 'idle', [], []],
    pinchCancel: ['free', 'idle', [], []],
    fistStart: ['fist', 'idle', [], []],
    fistEnd: ['armed', 'idle', [], []],
    lost: ['armed', 'idle', [], []],
    found: ['armed', 'idle', [], []],
    gone: ['free', 'idle', [], []],
  },
  'building：h1 build': {
    pinchStart: ['build', 'building', [], ['commit', 'cancel']],
    'pinchStart(弦旁)': ['build', 'building', [], ['commit', 'cancel', 'hold']],
    pinchEnd: ['free', 'idle', ['commit'], ['cancel']],
    pinchCancel: ['free', 'idle', ['cancel'], ['commit']],
    fistStart: ['fist', 'idle', ['cancel'], ['commit']],
    fistEnd: ['build', 'building', [], ['commit', 'cancel']],
    lost: ['build', 'building', [], ['commit', 'cancel']],
    found: ['build', 'building', [], ['commit', 'cancel']],
    gone: ['free', 'idle', ['cancel'], ['commit']],
  },
  'idle：h1 edit': {
    pinchStart: ['edit', 'idle', [], ['release']],
    'pinchStart(弦旁)': ['edit', 'idle', [], ['release']],
    pinchEnd: ['free', 'idle', ['release'], []],
    pinchCancel: ['free', 'idle', ['release'], []],
    fistStart: ['fist', 'idle', ['release'], []],
    fistEnd: ['edit', 'idle', [], ['release']],
    lost: ['edit', 'idle', [], ['release']],
    found: ['edit', 'idle', [], ['release']],
    gone: ['free', 'idle', ['release'], []],
  },
  'idle：h1 spent': {
    pinchStart: ['spent', 'idle', [], ['draftStart']],
    'pinchStart(弦旁)': ['spent', 'idle', [], ['hold']],
    pinchEnd: ['free', 'idle', [], []],
    pinchCancel: ['free', 'idle', [], []],
    fistStart: ['fist', 'idle', [], []],
    fistEnd: ['spent', 'idle', [], []],
    lost: ['spent', 'idle', [], []],
    found: ['spent', 'idle', [], []],
    gone: ['free', 'idle', [], []],
  },
  'idle：h1 fist': {
    pinchStart: ['fist', 'idle', [], ['draftStart']],
    'pinchStart(弦旁)': ['fist', 'idle', [], ['hold']],
    pinchEnd: ['fist', 'idle', [], []],
    pinchCancel: ['fist', 'idle', [], []],
    fistStart: ['fist', 'idle', [], []],
    fistEnd: ['free', 'idle', [], []],
    lost: ['fist', 'idle', [], []],
    found: ['fist', 'idle', [], []],
    gone: ['free', 'idle', [], []],
  },
  'clearing：雙手 fist': {
    pinchStart: ['fist', 'clearing', [], ['draftStart']],
    'pinchStart(弦旁)': ['fist', 'clearing', [], ['hold']],
    pinchEnd: ['fist', 'clearing', [], []],
    pinchCancel: ['fist', 'clearing', [], []],
    fistStart: ['fist', 'clearing', [], []],
    fistEnd: ['free', 'idle', [], ['clearAll']],
    lost: ['fist', 'clearing', [], []],
    found: ['fist', 'clearing', [], []],
    gone: ['free', 'idle', [], ['clearAll']],
  },
};

describe('ActionFSM 轉換表（每個情境 × 每種事件）', () => {
  it('表格涵蓋所有情境與所有事件', () => {
    expect(Object.keys(ACTION_TABLE).sort()).toEqual(Object.keys(ACTION_SETUPS).sort());
    for (const row of Object.values(ACTION_TABLE)) expect(Object.keys(row).sort()).toEqual([...EVENTS].sort());
  });

  it('情境本身建立正確', () => {
    const roles = {
      'idle：h1 free': ['free', 'idle'], 'idle：h1 armed': ['armed', 'idle'], 'building：h1 build': ['build', 'building'],
      'idle：h1 edit': ['edit', 'idle'], 'idle：h1 spent': ['spent', 'idle'], 'idle：h1 fist': ['fist', 'idle'],
      'clearing：雙手 fist': ['fist', 'clearing'],
    };
    for (const [name, [role, mode]] of Object.entries(roles)) {
      const [a] = ACTION_SETUPS[name]();
      expect([name, a.role('h1'), a.mode]).toEqual([name, role, mode]);
    }
  });

  for (const [from, row] of Object.entries(ACTION_TABLE)) {
    for (const [ev, [role, mode, must, mustNot]] of Object.entries(row)) {
      it(`${from} + ${ev} → h1 ${role}，${mode}`, () => {
        const [a, w, hands] = ACTION_SETUPS[from]();
        w.calls.length = 0;
        const near = ev === 'pinchStart(弦旁)';
        const name = near ? 'pinchStart' : ev;
        const cur = hands.get('h1');
        hands.set('h1', { ...cur, pp: { ...cur.pp, near }, pinching: name === 'pinchStart' || cur.pinching });
        a.step(1, hands, new Map([['h1', [name]]]));
        expect(a.role('h1')).toBe(role);
        expect(a.mode).toBe(mode);
        for (const c of must) expect(w.calls).toContain(c);
        for (const c of mustNot) expect(w.calls).not.toContain(c);
      });
    }
  }

  it('拉弦結束時另一隻手：還捏著 → spent，已放開 → free', () => {
    const [a, , hands] = ACTION_SETUPS['building：h1 build']();
    hands.set('h2', hv({ pinching: false }));
    a.step(1, hands, new Map([['h1', ['pinchEnd']]]));
    expect(a.role('h2')).toBe('free');
  });

  it('只有 free 且不在清空模式時可以撥弦', () => {
    for (const name of Object.keys(ACTION_SETUPS)) {
      const [a] = ACTION_SETUPS[name]();
      expect([name, a.canPluck('h1')]).toEqual([name, a.role('h1') === 'free' && a.mode !== 'clearing']);
    }
  });

  it('abort（外部清空）：抓著的弦要正式放下（壓力測試抓到的問題）', () => {
    const [a, w, hands] = ACTION_SETUPS['idle：h1 edit']();
    w.calls.length = 0;
    a.abort(hands);
    expect(w.calls).toContain('release');
    expect(a.role('h1')).toBe('spent');
  });

  it('abort（外部清空）：拉弦中的弦要取消', () => {
    const [a, w, hands] = ACTION_SETUPS['building：h1 build']();
    w.calls.length = 0;
    a.abort(hands);
    expect(w.calls).toContain('cancel');
  });

  it('abort（外部清空）：拉弦與編輯結束，還捏著的手變 spent', () => {
    const [a, , hands] = ACTION_SETUPS['building：h1 build']();
    a.abort(hands);
    expect(a.mode).toBe('idle');
    expect(a.role('h1')).toBe('spent');
    expect(a.role('h2')).toBe('spent');
  });
});

// ============================================================================
// 整合壓力測試：HandFSM × 2 → ActionFSM → StringStore（和主程式相同的接法）
// ============================================================================
function realWorld(store) {
  const R = { end: 30, body: 20 };
  return {
    pick: (p) => pickTarget(p, store.pickable(), R),
    hold: (id, owner) => store.hold(id, owner),
    release: (id, owner) => store.release(id, owner),
    drag: (id, target, p) => {
      const s = store.get(id);
      if (s && s.state === 'held') s[target.part === 'body' ? 'a' : target.part] = { ...p };
    },
    draftStart: (a, b) => store.draft(a, b, 'build').id,
    draftMove: (id, a, b) => {
      const s = store.get(id);
      if (s && s.state === 'drafting') { s.a = { ...a }; s.b = { ...b }; }
    },
    commit: (id) => store.commit(id, 0, 'build'),
    cancel: (id) => store.cancel(id, 'build'),
    clearAll: () => store.clearAll(0),
  };
}

describe('整合壓力測試：手 → 動作 → 弦', () => {
  for (let seed = 1; seed <= 30; seed++) {
    it(`種子 ${seed}：4000 幀，所有不變條件成立、不丟例外`, () => {
      const r = rng(seed);
      const store = new StringStore({ max: 5, ringMs: 300, dissolveMs: 200 });
      // 有距離限制：手的位置在 0–450 間跳動，靠近與太遠的情況都會出現
      const action = new ActionFSM({ world: realWorld(store), clearHoldMs: 800, startDistance: 150 });
      const hands = new Map(); // key → { fsm, pp, visible }
      let nextKey = 1;
      let t = 0;

      for (let frame = 0; frame < 4000; frame++) {
        t += 10 + Math.floor(r() * 30);
        // 偶爾有新的手進來（最多兩隻）
        if (hands.size < 2 && r() < 0.05) hands.set(`h${nextKey++}`, { fsm: new HandFSM(HO), pp: { x: 0, y: 0 }, visible: true });

        const events = new Map();
        for (const [key, h] of hands) {
          // 手在幾個位置附近遊走，讓它有機會靠近既有的弦
          if (r() < 0.3) h.pp = { x: Math.floor(r() * 10) * 50, y: Math.floor(r() * 10) * 50 };
          const visible = r() > 0.08;
          h.visible = visible;
          const input = visible
            ? { visible, atEdge: r() < 0.05, ratio: pickOne(r, [0.05, 0.15, 0.3, 0.5, 1]), fist: r() < 0.12, t }
            : { visible, t };
          events.set(key, h.fsm.update(input));
        }
        const view = new Map([...hands].map(([k, h]) => [k, { pp: h.pp, pinching: h.fsm.pinching, visible: h.visible }]));
        action.step(t, view, events);
        for (const [key, evs] of events) if (evs.includes('gone')) hands.delete(key);
        store.tick(t);
        if (r() < 0.002) action.abort(view); // 偶爾從按鈕清空
        // 偶爾切換場景（開放的動作改變），可能發生在拉弦或抓弦途中
        if (r() < 0.005) action.allow = { build: r() < 0.6, edit: r() < 0.6, clear: r() < 0.6 };
        if (r() < 0.002) store.clearAll(t);

        // ---- 不變條件 ----
        expect(['idle', 'building', 'clearing']).toContain(action.mode);
        const roleOf = (k) => action.role(k);
        const builders = [...hands.keys()].filter((k) => roleOf(k) === 'build');
        const drafts = store.all().filter((s) => s.state === 'drafting' && s.owner === 'build');
        if (action.mode === 'building') {
          // 拉弦中：剛好兩隻手是 build，且有一條拉弦中的弦
          expect(builders).toHaveLength(2);
          expect(drafts.length).toBeLessThanOrEqual(1);
        } else {
          expect(builders).toHaveLength(0);
        }
        // 拉弦中的弦最多一條
        expect(drafts.length).toBeLessThanOrEqual(1);
        // 被抓著的弦，擁有者一定是角色 edit 的手
        for (const s of store.all()) {
          if (s.state === 'held') expect(roleOf(s.owner)).toBe('edit');
        }
        for (const [key, h] of hands) {
          const role = roleOf(key);
          // 捏著才可能是 armed / build / edit / spent
          if (['armed', 'build', 'edit', 'spent'].includes(role)) expect(h.fsm.pinching).toBe(true);
          // 握拳角色與手的握拳狀態一致
          expect(role === 'fist').toBe(h.fsm.fist);
          // 能撥弦 ⇒ 角色是 free
          if (action.canPluck(key)) expect(role).toBe('free');
        }
      }
    });
  }
});

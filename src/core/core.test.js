import { describe, it, expect } from 'vitest';
import { fingerRatio, fingerRatio3D, FINGERS, FINGER_3D, relativeTipSpeed, FLICK_SPEED } from './fingers.js';
import { OneEuroFilter } from './oneEuro.js';
import { segmentIntersection } from './geometry.js';
import { lengthToFrequency, quantizeToScale, noteName, usesFlats, PENTATONIC_MAJOR } from './pitch.js';
import { pinchRatio, handScale, tipsOutNext, showsGrabHint } from './pinch.js';
import TIPS_NEAR_EDGE from './fsm/fixtures/tips-near-edge-2026-11-29.json';
import { Plucker } from './plucker.js';
import { coverMapper } from './viewport.js';

describe('OneEuroFilter', () => {
  it('第一個樣本原樣輸出', () => {
    const f = new OneEuroFilter({ minCutoff: 1, beta: 0 });
    expect(f.filter(5, 0)).toBe(5);
  });

  it('靜止時壓低抖動', () => {
    const f = new OneEuroFilter({ minCutoff: 1, beta: 0 });
    let out = 0;
    for (let i = 0; i < 60; i++) out = f.filter(i % 2 === 0 ? 0.49 : 0.51, i / 30);
    expect(Math.abs(out - 0.5)).toBeLessThan(0.006);
  });

  it('beta 越大，快速移動時落後越少', () => {
    const slow = new OneEuroFilter({ minCutoff: 1, beta: 0 });
    const fast = new OneEuroFilter({ minCutoff: 1, beta: 10 });
    let a = 0, b = 0;
    for (let i = 0; i <= 10; i++) {
      const x = i * 0.1; // 3 單位/秒
      a = slow.filter(x, i / 30);
      b = fast.filter(x, i / 30);
    }
    expect(1 - b).toBeLessThan(1 - a);
  });

  it('reset 後重新從新值開始', () => {
    const f = new OneEuroFilter({ minCutoff: 1, beta: 0 });
    f.filter(0, 0);
    f.filter(0, 0.03);
    f.reset();
    expect(f.filter(9, 1)).toBe(9);
  });
});

describe('segmentIntersection', () => {
  it('十字交叉回傳兩段上的位置與方向', () => {
    const hit = segmentIntersection({ x: 5, y: -5 }, { x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(hit).not.toBeNull();
    expect(hit.t).toBeCloseTo(0.5);
    expect(hit.u).toBeCloseTo(0.5);
    const back = segmentIntersection({ x: 5, y: 5 }, { x: 5, y: -5 }, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(Math.sign(back.side)).toBe(-Math.sign(hit.side));
  });

  it('沒碰到弦就不算', () => {
    expect(segmentIntersection({ x: 15, y: -5 }, { x: 15, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
    expect(segmentIntersection({ x: 5, y: 1 }, { x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
  });

  it('平行線不算', () => {
    expect(segmentIntersection({ x: 0, y: 1 }, { x: 10, y: 1 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
  });
});

describe('pitch', () => {
  it('弦越短音越高，且與長度成反比', () => {
    const opts = { longest: 800, f0: 130.81, maxRatio: 4 };
    expect(lengthToFrequency(800, opts)).toBeCloseTo(130.81);
    expect(lengthToFrequency(400, opts)).toBeCloseTo(261.62);
  });

  it('長度超出範圍時夾在兩個八度內', () => {
    const opts = { longest: 800, f0: 100, maxRatio: 4 };
    expect(lengthToFrequency(2000, opts)).toBeCloseTo(100);
    expect(lengthToFrequency(10, opts)).toBeCloseTo(400);
  });

  it('量化到五聲音階', () => {
    // 277 Hz ≈ C#4，五聲音階沒有 C#，應落在 C4 或 D4
    const q = quantizeToScale(277.18, PENTATONIC_MAJOR);
    expect([60, 62]).toContain(q.midi);
    expect(q.freq).toBeCloseTo(440 * 2 ** ((q.midi - 69) / 12));
    expect(quantizeToScale(440, PENTATONIC_MAJOR).midi).toBe(69);
  });

  it('音名', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(69)).toBe('A4');
  });

  it('音名照調號寫（使用者：用成學音樂的）', () => {
    const name = (midi, scale, root) => noteName(midi, { flats: usesFlats(scale, root) });
    expect(name(70, 'major', 5)).toBe('B♭4'); // F 大調的 Fa
    expect(name(70, 'minor', 2)).toBe('B♭4'); // D 小調（關係大調 F）
    expect(name(66, 'major', 7)).toBe('F#4'); // G 大調的 Ti
    expect(name(63, 'major', 3)).toBe('E♭4'); // E♭ 大調的主音
    expect(usesFlats('minor', 9)).toBe(false); // A 小調（關係大調 C）
    expect(usesFlats('major', 6)).toBe(false); // G♭／F# 取 F#
    expect(['C4', 'D4'].map((_, i) => noteName(60 + 2 * i))).toEqual(['C4', 'D4']);
    expect([61, 61].map(noteName)).toEqual(['C#4', 'C#4']); // .map 傳進來的索引不能被當成要用降記號
  });
});

describe('pinchRatio', () => {
  it('捏合比例以手掌大小正規化，與手離鏡頭遠近無關', () => {
    const hand = (s) => {
      const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
      lm[0] = { x: 0, y: 0 };
      lm[9] = { x: 0, y: 10 * s };
      lm[4] = { x: 0, y: 0 };
      lm[8] = { x: 2 * s, y: 0 };
      return lm;
    };
    expect(pinchRatio(hand(1))).toBeCloseTo(pinchRatio(hand(3)));
  });
});

describe('Plucker', () => {
  const string = { id: 1, a: { x: 0, y: 100 }, b: { x: 200, y: 100 } };
  const opts = { cooldownMs: 80, maxJump: 300, maxGapMs: 150, fullSpeed: 2000, minSpeed: 0, rearmDistance: 0 };

  it('指尖路徑穿過弦時觸發，帶速度與撥弦位置', () => {
    const pl = new Plucker(opts);
    expect(pl.update('tip', { x: 50, y: 80 }, 0, [string])).toEqual([]);
    const ev = pl.update('tip', { x: 50, y: 120 }, 20, [string]);
    expect(ev).toHaveLength(1);
    expect(ev[0].stringId).toBe(1);
    expect(ev[0].position).toBeCloseTo(0.25);
    expect(ev[0].velocity).toBeGreaterThan(0);
    expect(ev[0].velocity).toBeLessThanOrEqual(1);
  });

  it('快速揮過（兩幀間跳過弦）也抓得到', () => {
    const pl = new Plucker(opts);
    pl.update('tip', { x: 100, y: 0 }, 0, [string]);
    expect(pl.update('tip', { x: 100, y: 250 }, 33, [string])).toHaveLength(1);
  });

  it('停在弦上抖動不重複觸發，離開弦一段距離後才能再撥', () => {
    const pl = new Plucker({ ...opts, minSpeed: 0, rearmDistance: 12 });
    pl.update('tip', { x: 50, y: 98 }, 0, [string]);
    expect(pl.update('tip', { x: 50, y: 102 }, 16, [string])).toHaveLength(1);
    // 在弦附近來回抖動，即使超過冷卻時間也不再觸發
    expect(pl.update('tip', { x: 50, y: 98 }, 120, [string])).toHaveLength(0);
    expect(pl.update('tip', { x: 50, y: 103 }, 240, [string])).toHaveLength(0);
    // 離開弦超過 12px 後重新上膛
    pl.update('tip', { x: 50, y: 130 }, 260, [string]);
    expect(pl.update('tip', { x: 50, y: 80 }, 280, [string])).toHaveLength(1);
  });

  it('移動太慢（追蹤漂移）不算撥弦', () => {
    const pl = new Plucker({ ...opts, minSpeed: 150 });
    pl.update('tip', { x: 50, y: 99 }, 0, [string]);
    // 2px / 33ms ≈ 60 px/s
    expect(pl.update('tip', { x: 50, y: 101 }, 33, [string])).toHaveLength(0);
  });

  it('手消失後重新出現（間隔太久或距離太遠）不算撥弦', () => {
    const pl = new Plucker(opts);
    pl.update('tip', { x: 50, y: 80 }, 0, [string]);
    expect(pl.update('tip', { x: 50, y: 120 }, 500, [string])).toHaveLength(0);
    pl.update('tip', { x: 50, y: 0 }, 520, [string]);
    expect(pl.update('tip', { x: 50, y: 400 }, 540, [string])).toHaveLength(0);
  });

  it('forget 後下一幀只記位置', () => {
    const pl = new Plucker(opts);
    pl.update('tip', { x: 50, y: 80 }, 0, [string]);
    pl.forget('tip');
    expect(pl.update('tip', { x: 50, y: 120 }, 20, [string])).toHaveLength(0);
  });
});

describe('coverMapper', () => {
  it('影像填滿畫布並左右鏡像', () => {
    // 640x480 影像放進 1280x720 畫布：縮放 2，上下各裁掉 120
    const map = coverMapper(640, 480, 1280, 720);
    expect(map(0, 0)).toEqual({ x: 1280, y: -120 });
    expect(map(1, 1)).toEqual({ x: 0, y: 840 });
    expect(map(0.5, 0.5)).toEqual({ x: 640, y: 360 });
  });
});

describe('handScale：當尺用的點出界時換備用的尺', () => {
  // 一隻手：手腕 (0,200)、食指根部 (-40,40)、中指根部 (0,40)、小指根部 (60,40) ⇒ 掌長 160、掌寬 100
  const hand = (wristY = 200, width = 100) => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
    lm[0] = { x: 0, y: wristY };
    lm[9] = { x: 0, y: 40 };
    lm[5] = { x: -width * 0.4, y: 40 };
    lm[17] = { x: width * 0.6, y: 40 };
    return lm;
  };
  const none = new Set();
  const learned = () => { const memo = {}; handScale(hand(), none, memo); return memo; };

  it('都在鏡頭內：用掌長，並學到「掌長 ÷ 掌寬」', () => {
    const memo = {};
    expect(handScale(hand(), none, memo)).toBeCloseTo(160);
    expect(memo.k).toBeCloseTo(1.6);
  });

  it('手腕出界：MediaPipe 把手腕猜得太近（掌長縮短 18%）也不影響，改用掌寬 × 學到的比例', () => {
    expect(handScale(hand(200 - 160 * 0.18), new Set([0]), learned())).toBeCloseTo(160);
  });

  it('手轉側面（掌寬變窄）：不低於最後一次掌長的 80%，避免比例被放大成誤放開', () => {
    expect(handScale(hand(200, 30), new Set([0]), learned())).toBeCloseTo(128);
  });

  it('手腕和小指根部都出界：沿用最後一次掌長', () => {
    expect(handScale(hand(300, 10), new Set([0, 17]), learned())).toBeCloseTo(160);
  });

  it('一出現手腕就在畫面外、還沒學過：先用一般人的比例（掌寬 × 1.45），不暫停', () => {
    expect(handScale(hand(), new Set([0]), {})).toBeCloseTo(145);
  });

  it('還沒學過、小指根部也出界（從側邊進來）：用食指根部到中指根部 × 3.9（實測 h49 因此卡在暫停約 1 秒）', () => {
    // hand() 的食指根部 (-40,40)、中指根部 (0,40) ⇒ 相距 40
    expect(handScale(hand(), new Set([0, 17]), {})).toBeCloseTo(156);
  });

  it('還沒學過、連手掌中央的指根都出界：回傳 null（呼叫端暫停）', () => {
    expect(handScale(hand(), new Set([0, 9, 17]), {})).toBeNull();
  });

  it('實測數字：手腕出界時用掌長算的比例會越過放開門檻，換尺之後不會', () => {
    // 手腕在畫面內：掌長 241、比例 0.39；出界後掌長被猜成 198，同樣的指尖距離
    const gap = 0.39 * 241;
    expect(gap / 198).toBeGreaterThan(0.4);
    const memo = { k: 241 / 150, last: 241 }; // 掌寬約 150
    expect(gap / handScale(hand(40 + 198, 150), new Set([0]), memo)).toBeLessThan(0.4);
  });
});

describe('tipsOutNext：指尖貼邊暫停（時間遲滯）', () => {
  const run = (margins, dt = 33) => {
    const memo = {};
    return margins.map((m, i) => tipsOutNext(memo, m, i * dt));
  };

  it('0.03 以內暫停；要連續 200ms 都在 0.04 以外才恢復', () => {
    const states = run([0.05, 0.02, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05]);
    // 第 2 幀（66ms）起回到 0.04 以外，從這時開始計時
    expect(states[1]).toBe(true);
    expect(states[8]).toBe(true);  // 264ms：只穩定了 198ms，還不夠
    expect(states[9]).toBe(false); // 297ms：穩定 231ms，恢復
  });

  it('實測的亂跳（離邊緣的距離一幀內從 −0.11 跳到 0.13）：中間那些幀都維持暫停', () => {
    // 摘自 recordings/wrist-out-test.json 的 h8
    const margins = [0.07, 0.07, -0.024, 0.001, 0.031, 0.076, -0.112, 0.092, -0.023, 0.133, 0.017, 0.123, 0.015, 0.054, 0.003];
    const states = run(margins);
    expect(states.slice(2)).toEqual(Array(margins.length - 2).fill(true));
  });

  it('真手實測重播：剛從邊緣回來 300ms 內的假讀數（比例 > 0.4）從 31 幀降到 5 幀以內，切換不超過 15 次', () => {
    let bogus = 0, flips = 0;
    for (const seq of Object.values(TIPS_NEAR_EDGE.hands)) {
      const memo = {};
      let prev = false, lastNear = -Infinity;
      for (const [t, margin, ratio] of seq) {
        const paused = tipsOutNext(memo, margin, t);
        flips += paused !== prev;
        prev = paused;
        if (margin < 0.03) lastNear = t;
        if (!paused && t - lastNear < 300 && ratio > 0.4) bogus++;
      }
    }
    expect(bogus).toBeLessThanOrEqual(5);
    expect(flips).toBeLessThanOrEqual(15);
  });

  it('從來沒貼邊：不暫停', () => {
    expect(run([0.05, 0.035, 0.06])).toEqual([false, false, false]);
  });
});

describe('showsGrabHint：抓取提示圈只在手指靠近時出現', () => {
  it('手張開（比例 1 以上）：不出現，就算捏合點剛好落在弦上（使用者回報）', () => {
    expect(showsGrabHint(1.2, 'open')).toBe(false);
    expect(showsGrabHint(0.6, 'open')).toBe(false);
  });
  it('手指靠近（比例 < 0.45）或已經快要捏住：出現', () => {
    expect(showsGrabHint(0.3, 'open')).toBe(true);
    expect(showsGrabHint(0.5, 'pinchPending')).toBe(true);
  });
});

describe('Plucker：記錄手指真正劃過弦的時刻（節奏判定用）', () => {
  it('在前後兩幀之間，依交點在路徑上的位置內插', () => {
    const pl = new Plucker({ minSpeed: 0, rearmDistance: 0 });
    const s = { id: 1, a: { x: 100, y: 0 }, b: { x: 100, y: 200 } }; // 直的弦在 x = 100
    pl.update('i', { x: 0, y: 100 }, 1000, [s]);
    const [ev] = pl.update('i', { x: 200, y: 100 }, 1040, [s]); // 走過 200px（不超過跳點上限），弦在一半處
    expect(ev.t).toBeCloseTo(1020);
  });
});

describe('Plucker：中間有一幀不能撥（快速移動時手指被誤判成彎起來），仍然抓得到跨過弦的那一下', () => {
  it('不呼叫 update 的那一幀被跳過，下一幀用前後兩幀的路徑判斷；時間照路徑內插', () => {
    const pl = new Plucker({ minSpeed: 0, rearmDistance: 0 });
    const s = { id: 1, a: { x: 100, y: 0 }, b: { x: 100, y: 200 } };
    pl.update('i', { x: 40, y: 100 }, 1000, [s]);
    // 1033：這一幀手指被誤判成彎起來，主程式不呼叫 update（也不 forget）
    const [ev] = pl.update('i', { x: 160, y: 100 }, 1066, [s]);
    expect(ev).toBeDefined();
    expect(ev.t).toBeCloseTo(1033);
  });

  it('真的彎著一段時間（超過兩幀最長間隔）：恢復時那段路徑不算，彎著的手指撥不到', () => {
    const pl = new Plucker({ minSpeed: 0, rearmDistance: 0, maxGapMs: 200 });
    const s = { id: 1, a: { x: 100, y: 0 }, b: { x: 100, y: 200 } };
    pl.update('i', { x: 40, y: 100 }, 1000, [s]);
    expect(pl.update('i', { x: 160, y: 100 }, 1400, [s])).toEqual([]);
  });
});

describe('手指伸直用 3D 判斷（使用者回報：伸食指對著鏡頭就判成沒伸直）', () => {
  // 食指伸直、指向鏡頭：在 3D 裡沿 z 方向伸出去，2D 投影上指尖和指節疊在一起
  const pointAtCamera = () => {
    const w = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    w[0] = { x: 0, y: 0.08, z: 0 };       // 手腕
    w[5] = { x: 0, y: 0, z: 0 };          // 指根
    w[6] = { x: 0, y: 0, z: -0.04 };      // 第二指節
    w[8] = { x: 0, y: 0, z: -0.08 };      // 指尖
    return w;
  };
  it('3D：指向鏡頭的伸直食指算伸直', () => {
    expect(fingerRatio3D(pointAtCamera(), FINGERS[0])).toBeGreaterThan(FINGER_3D.extendAt);
  });
  it('2D：同一隻手投影到畫面上，比例跟彎起來一樣（所以不能用 2D）', () => {
    const lm = pointAtCamera().map((p) => ({ x: p.x, y: p.y }));
    expect(fingerRatio(lm, FINGERS[0])).toBeLessThan(1.05);
  });
});

import FINGER_ORIENTATION from './fsm/fixtures/finger-orientation-2026-11-29.json';
import { FingerFSM as FingerFSMReplay } from './fsm/fingerFsm.js';

describe('真手實測重播：食指方向（fixtures/finger-orientation-2026-11-29.json）', () => {
  it('3D 判斷：指向鏡頭的伸直食指九成五以上算伸直；握拳完全不算', () => {
    const fsm = {};
    const count = {};
    for (const [label, key, t, [w0, w6, w8]] of FINGER_ORIENTATION.frames) {
      const w = [];
      w[0] = { x: w0[0], y: w0[1], z: w0[2] };
      w[6] = { x: w6[0], y: w6[1], z: w6[2] };
      w[8] = { x: w8[0], y: w8[1], z: w8[2] };
      fsm[key] ??= new FingerFSMReplay(FINGER_3D);
      const st = fsm[key].update(fingerRatio3D(w, FINGERS[0]), t);
      const c = (count[label] ??= { n: 0, ext: 0 });
      c.n++;
      if (st === 'extended') c.ext++;
    }
    expect(count.pointCamera.ext / count.pointCamera.n).toBeGreaterThan(0.95);
    expect(count.pointCameraSwipe.ext / count.pointCameraSwipe.n).toBeGreaterThan(0.95);
    expect(count.fistTest.ext).toBe(0);
  });
});

describe('勾弦：指尖相對手腕的速度', () => {
  const hand = (tipX, tipY, dx = 0) => {
    const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
    lm[0] = { x: 100 + dx, y: 300 };   // 手腕
    lm[9] = { x: 100 + dx, y: 200 };   // 中指根部（手掌長 100）
    lm[8] = { x: tipX + dx, y: tipY }; // 食指指尖
    return lm;
  };

  it('手指勾過去（指尖相對手腕在 33ms 內移動半個手掌長）：速度約 15，超過門檻', () => {
    const v = relativeTipSpeed(hand(100, 120), hand(100, 170), FINGERS[0], 33);
    expect(v).toBeGreaterThan(FLICK_SPEED);
  });

  it('整隻手移過去、手指形狀不變（彎著的手指跟著手動）：相對速度是 0，不會誤撥', () => {
    expect(relativeTipSpeed(hand(100, 260), hand(100, 260, 80), FINGERS[0], 33)).toBe(0);
  });
});

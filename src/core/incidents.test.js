import { describe, it, expect } from 'vitest';
import { IncidentLog, isUnexpectedMiss, isDroppedHold } from './incidents.js';

const diag = Array.from({ length: 2000 }, (_, i) => ({ t: i * 33 }));

describe('IncidentLog：異常前後的紀錄自動留下來', () => {
  it('異常後 afterMs 才存，範圍是前 beforeMs 到後 afterMs', () => {
    const log = new IncidentLog({ beforeMs: 10000, afterMs: 3000 });
    log.report('dropped', 20000);
    expect(log.tick(22000, diag)).toBe(false);
    expect(log.tick(23000, diag)).toBe(true);
    const [inc] = log.done;
    expect(inc.from).toBe(10000);
    expect(inc.to).toBe(23000);
    expect(inc.entries[0].t).toBeGreaterThanOrEqual(10000);
    expect(inc.entries.at(-1).t).toBeLessThanOrEqual(23000);
    expect(inc.events.map((e) => e.kind)).toEqual(['dropped']);
  });

  it('等待中又發生異常：併進同一份並往後延，但不超過最長範圍', () => {
    const log = new IncidentLog({ beforeMs: 1000, afterMs: 3000, maxSpanMs: 5000 });
    log.report('a', 10000);
    log.report('b', 12000);
    expect(log.pending.due).toBe(15000);
    log.report('c', 14500);
    expect(log.pending.due).toBe(15000); // 最多到開始後 5 秒
    log.tick(15000, diag);
    expect(log.done).toHaveLength(1);
    expect(log.done[0].events.map((e) => e.kind)).toEqual(['a', 'b', 'c']);
  });

  it('過了等待時間的異常另開一份；最多留 max 份（丟最舊的）', () => {
    const log = new IncidentLog({ beforeMs: 0, afterMs: 100, max: 2 });
    for (const t of [1000, 2000, 3000]) { log.report('x', t); log.tick(t + 100, diag); }
    expect(log.done.map((d) => d.events[0].t)).toEqual([2000, 3000]);
  });
});

describe('哪些算異常', () => {
  it('劃過弦沒出聲：冷卻、還沒離開弦、手正拿著弦是刻意的，其他算', () => {
    expect(isUnexpectedMiss('冷卻中')).toBe(false);
    expect(isUnexpectedMiss('還沒離開弦')).toBe(false);
    expect(isUnexpectedMiss('動作角色：edit')).toBe(false);
    expect(isUnexpectedMiss('手指沒伸直：curled')).toBe(true);
    expect(isUnexpectedMiss('兩幀間隔太長')).toBe(true);
    expect(isUnexpectedMiss('手的姿勢：fistPending')).toBe(true);
  });

  it('拿著弦卻被取消或手離開才算掉；正常放開不算', () => {
    expect(isDroppedHold('edit', ['pinchCancel', 'fistStart'])).toBe(true);
    expect(isDroppedHold('build', ['gone'])).toBe(true);
    expect(isDroppedHold('edit', ['pinchEnd'])).toBe(false);
    expect(isDroppedHold('free', ['gone'])).toBe(false);
  });
});

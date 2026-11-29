// 狀態機交互的模型檢查：窮舉所有可到達的組合狀態（不是抽樣），每一個都檢查交互的不變條件。
// 模型與化簡方式見 model.js 與 docs/state-machines.md；交互矩陣用 `npm run fsm:matrix` 產生。
import { describe, it, expect } from 'vitest';
import { explore } from './model.js';

describe('模型檢查：手 ×2 × 動作 × 弦 × 滑鼠 × 關卡清理 × 換場景', () => {
  it('所有可到達的組合狀態都滿足交互的不變條件', () => {
    const r = explore();
    const report = [...r.failures].map(([bad, f]) => `${bad}\n  最短路徑：${f.path.join(' → ')}`);
    expect(report).toEqual([]);
    expect(r.states).toBeGreaterThan(1000); // 防止模型被改壞到只剩幾個狀態也「通過」
  }, 120000);

  it('對照：重現舊缺陷（關卡清理什麼弦都清），模型檢查要抓得到「拉到一半弦不見了」', () => {
    const r = explore({ buggyCleanup: true });
    expect([...r.failures.keys()]).toContain('拉弦中：動作的弦不見了或不是拉弦中');
    // 最短反例：兩手出現、捏住開始拉弦、清理
    expect(r.failures.get('拉弦中：動作的弦不見了或不是拉弦中').path.at(-1)).toBe('lessonCleanup');
  }, 120000);
});

// 產生狀態機交互矩陣：node scripts/fsm-matrix.mjs（或 npm run fsm:matrix）→ docs/fsm-interaction-matrix.md
import { writeFileSync } from 'node:fs';
import { explore } from '../src/core/fsm/model.js';

const t0 = Date.now();
const r = explore();
const ms = Date.now() - t0;
const cols = [...r.matrix.keys()].sort();
const events = [...new Set([...r.matrix.values()].flatMap((row) => [...row.keys()]))].sort();
const cell = (from, ev) => {
  const set = r.matrix.get(from)?.get(ev);
  if (!set) return '—';
  const [sc] = from.split('/');
  return [...set].sort().map((to) => (to === from ? '·' : to.startsWith(`${sc}/`) ? to.split('/')[1] : to)).join('、');
};
const lines = [
  '# 狀態機交互矩陣',
  '',
  '由 `scripts/fsm-matrix.mjs` 從模型（`src/core/fsm/model.js`）窮舉產生，請勿手改。',
  '',
  `- 可到達的組合狀態：**${r.states.toLocaleString()}** 個`,
  `- 轉換：${r.transitions.toLocaleString()} 條`,
  `- 違反不變條件：**${r.failures.size}** 條`,
  `- 耗時：${ms} ms`,
  '',
  '## 投影矩陣：事件 × （場景／動作模式）',
  '',
  '欄是組合狀態投影到「場景／動作模式」；格子是事件之後可能到達的投影。',
  '`·` = 不變；只寫模式 = 同場景換模式；`—` = 這個投影下不會發生這個事件。',
  '一格有多個結果，代表結果取決於投影掉的維度（手的角色、弦的狀態等）。',
  '',
  `| 事件 | ${cols.join(' | ')} |`,
  `|---|${cols.map(() => '---').join('|')}|`,
  ...events.map((ev) => `| ${ev} | ${cols.map((c) => cell(c, ev)).join(' | ')} |`),
  '',
];
if (r.failures.size) {
  lines.push('## 反例（最短事件路徑）', '');
  for (const [bad, f] of r.failures) lines.push(`- ${bad}：${f.path.join(' → ')}`);
}
writeFileSync(new URL('../docs/fsm-interaction-matrix.md', import.meta.url), lines.join('\n') + '\n');
console.log(`states ${r.states} failures ${r.failures.size} ${ms}ms → docs/fsm-interaction-matrix.md`);

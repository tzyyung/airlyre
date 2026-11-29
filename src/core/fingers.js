import { distance } from './geometry.js';

// 四根可以撥弦的手指（不含拇指）：指根、第二指節、指尖的關鍵點編號
export const FINGERS = [
  { name: 'index', mcp: 5, pip: 6, tip: 8 },
  { name: 'middle', mcp: 9, pip: 10, tip: 12 },
  { name: 'ring', mcp: 13, pip: 14, tip: 16 },
  { name: 'pinky', mcp: 17, pip: 18, tip: 20 },
];

// 伸直比例：指尖到手腕 ÷ 第二指節到手腕（給 FingerFSM 用）
export function fingerRatio(lm, finger) {
  const pip = distance(lm[0], lm[finger.pip]);
  return pip < 1e-6 ? 0 : distance(lm[0], lm[finger.tip]) / pip;
}

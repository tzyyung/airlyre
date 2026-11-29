// 弦的粗細：跟著長度（也就是音高）走，像真的樂器一樣低音弦粗、高音弦細。
// 粗細同時反映在畫面與聲音上，眼睛看到的和耳朵聽到的一致：
//   粗（長、低音）→ 線比較粗；聲音稍暗、餘音稍長（真實的粗弦較硬，泛音偏離整數倍，聽起來較厚）
//   細（短、高音）→ 線比較細；聲音稍亮、餘音稍短
// 不做成可以另外控制的參數：沒有自然的手勢可以對應（討論後使用者選擇先試這個做法）

// 0（最細）～ 1（最粗）。minLen：最短可以固定的弦長；maxLen：約畫面寬 75% 以上都算最粗
export function gauge(len, { minLen, maxLen }) {
  if (maxLen <= minLen) return 0.5;
  return Math.min(1, Math.max(0, (len - minLen) / (maxLen - minLen)));
}

// 畫面上的線寬（px）
export const lineWidthFor = (g) => 1.5 + 4 * g;

// 聲音：撥弦亮度乘上這個值（越粗越暗，最多暗 35%）
export const brightnessFactor = (g) => 1 - 0.35 * g;

// 聲音：餘音長度乘上這個值（細 0.8 倍 ～ 粗 1.2 倍）
export const sustainFactor = (g) => 0.8 + 0.4 * g;

// 選單的選項弦：每個選項一條水平弦，置中、上下排列
export function menuStrings(items, W, H) {
  const len = Math.max(180, Math.min(0.5 * W, 640));
  const gap = Math.max(70, Math.min(0.14 * H, 110));
  const top = H / 2 - ((items.length - 1) * gap) / 2;
  const x0 = (W - len) / 2 + Math.min(60, 0.08 * W); // 左邊留位置放名稱
  return items.map((it, i) => {
    const y = Math.round(top + i * gap);
    return { choice: it.id, label: it.label, a: { x: Math.round(x0), y }, b: { x: Math.round(Math.min(W - 16, x0 + len)), y } };
  });
}

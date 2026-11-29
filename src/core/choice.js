// 選項弦的選擇方式：捏住一端往外拉長，拉到目標距離就選定
// （先後試過單撥一下、連撥三下、往下拉＋放開確認，都會誤觸或在放開時誤判，使用者回報）

// home：選項弦原本的兩端 { a, b }；part：抓住哪一端（'a' 或 'b'）；p：手的位置
// target：要往外多拉多少才算選定
// 回傳新的兩端與進度（0–1）。只看沿著弦方向的距離：上下晃動不影響，往回推也不會比原本短
export function stretchChoice(home, part, p, target) {
  const fixed = part === 'a' ? home.b : home.a;
  const moving = part === 'a' ? home.a : home.b;
  const homeLen = Math.hypot(moving.x - fixed.x, moving.y - fixed.y) || 1;
  const ux = (moving.x - fixed.x) / homeLen, uy = (moving.y - fixed.y) / homeLen;
  const along = (p.x - fixed.x) * ux + (p.y - fixed.y) * uy;
  const len = Math.max(homeLen, along);
  const end = { x: fixed.x + ux * len, y: fixed.y + uy * len };
  const progress = Math.min(1, (len - homeLen) / target);
  return part === 'a' ? { a: end, b: { ...fixed }, progress } : { a: { ...fixed }, b: end, progress };
}

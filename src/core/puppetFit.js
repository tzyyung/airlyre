// 玩偶頭依頭的比例：大小跟臉寬、中心在眼睛附近，只用一個半徑（小熊不變形）。
// 比例來自使用者在截圖上標示的目標大小（見 puppetFit.test.js）。
// 先前試過：圓形 × 臉框倍數（太大、太低）、縱向壓扁（變形）、為了蓋住頭頂頭髮而放大（太大）。

export const HEAD_SCALE = 0.53; // 小熊頭半徑 ÷ 臉寬（左右臉頰距離）
export const EYE_OFFSET = 0.07; // 中心在兩眼中點往下巴方向移多少個半徑（小熊眼睛略高於圓心）

// 從 FaceLandmarker 的 478 個關鍵點取用的點（索引；多個時取平均）
// A／B 是人的左右，畫在畫面上之後才依 x 座標決定誰是畫面左邊
export const FACE_POINTS = {
  eyeA: [33, 133],
  eyeB: [362, 263],
  sideA: [234],
  sideB: [454],
};

// face：畫面座標的 { eyeL, eyeR, sideL, sideR }（L／R 是畫面上的左右）
// 回傳小熊頭：圓心 (cx, cy)、半徑 r、角度
export function fitPuppet({ eyeL, eyeR, sideL, sideR }) {
  const angle = Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x);
  const r = Math.hypot(sideR.x - sideL.x, sideR.y - sideL.y) * HEAD_SCALE;
  // 往下巴的方向：兩眼連線轉 90 度
  const down = { x: -Math.sin(angle), y: Math.cos(angle) };
  const mid = { x: (eyeL.x + eyeR.x) / 2, y: (eyeL.y + eyeR.y) / 2 };
  return { cx: mid.x + down.x * EYE_OFFSET * r, cy: mid.y + down.y * EYE_OFFSET * r, r, angle };
}

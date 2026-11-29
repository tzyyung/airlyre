# 追蹤與效能

記錄手部追蹤、人像分割、臉部偵測的執行架構與效能量測，避免之後改回較慢的做法。

## 1. 架構：兩個背景執行緒

```
主執行緒                                  背景執行緒 A（手部）     背景執行緒 B（人像＋臉）
─────────                                 ────────────────        ──────────────────────
鏡頭有新畫面（requestVideoFrameCallback）
  └─ A 空著 → createImageBitmap → 轉移 ──▶ HandLandmarker
  └─ 隔一張且 B 空著 → 另一張 bitmap ──────────────────────────▶ ImageSegmenter（320×180）
                                                                  ＋ FaceLandmarker（原尺寸）
收到手部結果 → 手的狀態機 → 動作狀態機 ◀── hands
收到人像結果 → 遮罩、臉的位置           ◀─────────────────────── body
畫面繪製（requestAnimationFrame，60fps，不等推論）
```

- 程式：`src/tracking/vision.worker.js`（兩個執行緒共用同一份程式，依訊息決定做什麼）、`src/tracking/visionClient.js`。
- 每個背景執行緒**一次只處理一張**，還在算就跳過新畫面，不排隊。排隊會讓延遲越積越多。
- 手部結果算完立刻送回，不等人像分割。
- 背景執行緒起不來時，自動退回主執行緒，沿用 `tracker.js`、`bodyTracker.js`。

### 依據與踩過的坑

- **官方做法**：模組型 Worker，搭配 `FilesetResolver.forVisionTasks(路徑, true)` 和 `vision_wasm_module_internal.js`。
  主執行緒送 `ImageBitmap` 並轉移所有權，背景用完一定要 `close()`。
  - 參考：官方範例 [mediapipe-samples-web@6066349](https://github.com/google-ai-edge/mediapipe-samples-web/commit/60663492aced1c45f5c30a32719ed3c521f13b17) 的 `hand-landmarker.worker.ts`。
- **舊版的已知問題**：舊版 tasks-vision 在模組型 Worker 裡會因為 `importScripts` 失敗（[mediapipe #5257](https://github.com/google-ai-edge/mediapipe/issues/5257)）。
  我們用的 1.2.3 已改成失敗時改用 `import()`，這點有讀套件原始碼確認。
- **同一個背景執行緒建第二個任務會失敗**（實測錯誤訊息「ModuleFactory not set.」）：
  - 原因：套件每建好一個任務就清掉 `self.ModuleFactory`；而模組型 Worker 裡第二次 `import()` 同一網址會被快取、不再執行，所以不會重新設定。
  - 修法：建立任務前，若 `ModuleFactory` 已被清掉，就用 `(await import(載入程式)).default` 放回去。官方範例取得它的方式就是這樣。
- **推論停擺不會有任何錯誤**：畫面照樣在畫，數字照樣跳，但全是舊畫面的資料（watermelon 專案踩過）。所以要有：
  - 看門狗：一張畫面超過 1.5 秒沒回來就放棄它，並記一次停擺；
  - 除錯資訊（按 D）顯示「推論每秒幾次」和停擺次數。個位數就是推論停了。

## 2. 只在有新鏡頭畫面時才追蹤

- 即時串流的 `video.currentTime` 會跟著時鐘一直往前走，不是每張新畫面才變。
  用它判斷「有沒有新畫面」會失效：實測追蹤迴圈每 23ms 跑一次，鏡頭卻是 33ms 一張，同一張畫面被重算。
- 改用 `requestVideoFrameCallback`，每張新畫面通知一次（實測 33.3ms）。
  - 續接**無條件**重新登記。watermelon 踩過：續接條件寫錯，整條鏈第一次回呼就斷掉。
  - 超過 0.5 秒沒收到通知，就退回比對 `currentTime`，避免追蹤停擺。

## 3. 量測紀錄（2026-11-29，1440×785 視窗、鏡頭 1280×720 @30fps）

| 情況 | 畫面幀率 | 偏慢的幀（>20ms） | 手部資料 |
|---|---|---|---|
| 主執行緒，玩偶模式，人像每張都做，兩隻手 | 約 37fps | 46–68% | 約 29 筆／秒 |
| 主執行緒，人像隔一張做，兩隻手 | 約 41fps | 39–46% | 約 29 筆／秒 |
| 一個背景執行緒（手＋人像），兩隻手 | 60fps | 0% | **約 22 筆／秒**（每張平均約 38ms，超過 33ms） |
| 兩個背景執行緒，沒有手 | 60fps | 0% | 推論 30 次／秒 |
| 兩個背景執行緒，兩隻手 | 60fps | 0% | 每隻手 26–28 筆／秒（兩個執行緒共用 GPU，人像耗時從 19ms 變 30–44ms） |

- 鏡頭硬體上限是 30fps，手部資料最多每秒 30 筆；運算再快也不會更多。
- 弦的數量不影響幀率：實測 8 條（上限）與少量時相同。
- MediaPipe 本身就是 WebAssembly＋GPU（WebGL）在跑，所謂「改用 WebAssembly」已經是現況。

### 量測方法（避免條件不同造成誤判）

- 要比較兩種做法時，在**同一段時間內交替切換**量測，不要前後各量一次。
  手的數量會大幅影響負擔，前後兩次的條件可能根本不同。
- 除錯開關：`window.__bodyEvery = 1`（人像每張都做）或 `2`（隔一張，預設）。

## 4. 除錯紀錄

- **測完按 S**（或 M 選單的「存下剛才的紀錄」）：把最近約 30 秒的紀錄
  - 下載成檔案 `diag-日期-時間.json`（給使用者保存）；
  - 同時在頁面留一份快照 `window.__snapshots`（最多 5 份，重新載入才清掉），分析時從這裡讀；
  - 快照附畫布與鏡頭尺寸（關鍵點是畫布座標，換算回鏡頭畫面要用到）。
- `window.__diag`：最近約 30 秒每一幀的手部量測，**會被新資料覆蓋**。
  - 使用者說「測完了」時，第一步是存檔：執行 `node scripts/save-diag.mjs 檔名.json`，再從頁面 POST 過去，檔案存在 `recordings/`（不進版本控制）。
- `window.__calib.data`：校正（K）與捏合測試（J）的資料，不會被覆蓋，直到下一次開始校正。
- 每次捏下去會記一筆 `pinchStart`：結果是拉弦、抓弦還是準備中；另一隻手的角色、抓了多久；兩手距離；當時的弦數。

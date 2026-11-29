# 狀態機交互矩陣

由 `scripts/fsm-matrix.mjs` 從模型（`src/core/fsm/model.js`）窮舉產生，請勿手改。

- 可到達的組合狀態：**105,636** 個
- 轉換：1,622,247 條
- 違反不變條件：**0** 條
- 耗時：5210 ms

## 投影矩陣：事件 × （場景／動作模式）

欄是組合狀態投影到「場景／動作模式」；格子是事件之後可能到達的投影。
`·` = 不變；只寫模式 = 同場景換模式；`—` = 這個投影下不會發生這個事件。
一格有多個結果，代表結果取決於投影掉的維度（手的角色、弦的狀態等）。

| 事件 | free/building | free/clearing | free/idle | lesson/building | lesson/idle | menu/idle |
|---|---|---|---|---|---|---|
| lessonCleanup | · | · | · | · | · | · |
| mouse:cancel | · | · | · | · | · | — |
| mouse:commit | · | · | · | · | · | — |
| mouse:draftStart | · | · | · | · | · | — |
| mouse:grab | · | · | · | — | — | — |
| mouse:release | · | · | · | — | — | — |
| scene→free | idle | idle | · | free/idle | free/idle | free/idle |
| scene→lesson | lesson/idle | lesson/idle | lesson/idle | idle | · | lesson/idle |
| scene→menu | menu/idle | menu/idle | menu/idle | menu/idle | menu/idle | · |
| time+1s | · | · | · | · | · | · |
| 手:appear | — | — | · | — | · | · |
| 手:fistEnd | — | idle | · | — | · | · |
| 手:fistStart | — | — | clearing、· | — | · | · |
| 手:freeze | · | · | · | · | · | · |
| 手:gone | idle | idle | · | idle | · | · |
| 手:move | · | — | · | · | · | · |
| 手:pinchCancel+fistStart | idle | — | clearing、· | idle | · | · |
| 手:pinchEnd | idle | — | · | idle | · | · |
| 手:pinchStart | — | — | building、· | — | building、· | · |
| 手:unfreeze | · | · | · | · | · | · |


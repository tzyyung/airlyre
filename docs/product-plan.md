# 空中拉弦樂器：產品規劃

> 草案 · 2026-11-29

## 結論

- 我查到的同類產品，弦都是**程式事先擺好的**，使用者只負責撥。「雙手捏出一條弦、長度決定音高」這個核心互動，在我查到的範圍內沒有人做，這是差異化所在。
- 技術上已有成熟做法：瀏覽器、MediaPipe HandLandmarker、Web Audio。主要風險不在做不做得出來，而在**手感**：延遲、誤觸、捏合判定抖動。
- MVP 做成**免安裝的網頁版**。第一個里程碑只驗證一件事：拉弦加撥弦是否順手。沒過就不往下做。

## 競品研究

七個同類產品都是「固定弦」或「沒有弦」；公開原始碼的只有 neo-theremin（MIT 授權）。

| 產品 | 平台 | 弦怎麼來 | 怎麼撥 | 表現力 | 防抖／延遲處理 | 原始碼 |
| --- | --- | --- | --- | --- | --- | --- |
| [Air Harp（PlayTheNote）](https://playthenote.com/instruments/air-harp) | 網頁，免費 | 固定垂直弦，8／12／16 條 | 指尖越過弦的 x 位置 | 無力度；快掃為刮奏 | 只有環境建議：光線、距離 40–80cm | 未公開 |
| [Reed Laser Harp](https://apps.apple.com/app/id6784916012) | Vision Pro，US$1.99 | 固定 8 條，可整組拖動 | 五指穿過；也可捏合點弦 | 有力度、按住延音、3D 空間音效 | 未說明 | 未公開 |
| [Jasper Bernaers 手勢樂器](https://jasperbernaers.com/hand-tracking-instrument/) | 網頁，免費 | Air Harp 模式為固定弦 | 手指掃過弦 | 速度決定音量與亮度；Karplus-Strong | 手勢穩定約 0.1 秒才確認、平滑與靈敏度滑桿、死區、對齊十六分音符、Web MIDI | 未公開 |
| [Handel](https://contra.com/p/Pe7bv77r-handel-play-music-in-the-air-with-your-webcam-my-own-product) | 網頁 | 沒有弦，抬手決定音高 | 捏合撥出音符 | 未說明 | 平滑避免音符閃爍；未授權鏡頭前先播 demo | 未公開 |
| [gesture.live](https://www.producthunt.com/products/gesture-live) | 網頁，免費 | 沒有弦 | 左手和弦、右手旋律 | 未說明 | 和弦量化到拍點，旋律即時 | 未公開 |
| [neo-theremin](https://github.com/madebysan/neo-theremin) | 網頁 | 沒有弦，捏合距離決定音高 | 張手發聲、握拳靜音 | 21 種音色、5 種音階、音高對齊音階 | HandLandmarker、GPU、VIDEO 模式 | MIT |
| [AirHarp（2012）](https://en.wikipedia.org/wiki/AirHarp) | Leap Motion | 固定 | 手指位置 | 撥弦位置影響音色 | — | 作者稱有，未驗證 |

### 從研究得出的設計原則

1. **一定要對齊音階**：每個產品都這麼做，否則一般人彈出來會走音。
2. **建弦可以延遲確認，撥弦必須立即觸發**：Jasper 的 0.1 秒確認只適合慢動作。
3. **速度決定力度與音色**，是撥弦樂器最重要的表現力來源。
4. **先聽到再授權鏡頭**（Handel 的 demo 模式），降低第一次使用門檻。
5. **環境提示是必要的**：光來自前方、距離約一隻手臂、雙手在畫面內。
6. **「空中很難準確撥到特定音」**是 [Leap Motion 時代的主要負評](https://synthtopia.com/?p=46127)。自己拉的弦位置更不固定，是我們最大的 UX 風險。
7. **撥弦不要等手指停下來**：[Dahl 2015](https://ccrma.stanford.edu/~lukedahl/pdfs/Dahl-StudyingTimingDiscreteAirGestures-CMJ-2015.pdf) 發現空中敲擊時，手停下的時刻平均比節拍晚約 43ms，減速的加速度峰值則早約 14ms 且變異更小。研究對象是敲擊，套用到撥弦需實測。

### 研究補充：PlayTheNote Air Harp 的實作（讀公開前端程式碼）

| 項目 | 做法 | 我們是否採用 |
| --- | --- | --- |
| 撥弦手指 | 食指、中指、無名指、小指都可撥 | 採用，另加「手指伸直才算」，收起的手指不撥 |
| 判定 | 指尖 x 座標跨過弦的 x（只支援垂直弦） | 我們的弦可任意方向，改用路徑與線段相交 |
| 最低速度 | 無 | 保留很低的門檻（0.05 畫面寬／秒）擋追蹤漂移 |
| 力度 | `max(0.3, 速度 × 4)`，有下限 | 採用，下限 0.35 |
| 冷卻 | 每條弦 120ms | 我們用「離開弦才能再撥」＋80ms |
| 音量鏈 | 壓縮器（−18dB、8:1）＋殘響（乾 0.72／濕 0.32） | 採用（−20dB、6:1，乾 0.85／濕 0.3） |
| 撥弦回饋 | 弦變粗、外圈發光約 200ms、音名變亮 | 採用並加強：白熱、振動、光圈、粒子、音名放大 |
| 追蹤信心門檻 | 偵測 0.7、存在 0.7、追蹤 0.6 | 尚未採用，我們用 0.5；誤偵測多時再調高 |

另一個做法來自 Jasper Bernaers：手勢要穩定約 0.1 秒才確認。我們用在「捏住」的判定上（持續 60ms），撥弦則不延遲。

## 產品定位（待決定）

建議先以 **A 展覽／互動裝置 + B 音樂教育** 為主；C 的 MIDI 輸出放下一版。

| 情境 | 設計影響 |
| --- | --- |
| A. 展覽／互動裝置（大螢幕、路人即玩） | 零教學、容錯高、視覺要炫；場地光線可控 |
| B. 音樂教育（理解弦長與音高） | 物理隱喻要正確（弦長與頻率成反比）、顯示音名 |
| C. 創作／表演工具 | 低延遲、MIDI 輸出、儲存弦組、錄音 |
| D. 個人玩具／作品展示 | 錄影分享、好看的視覺 |

## 核心互動規格

### 建弦

- 雙手同時捏合 → 兩個捏合點之間出現一條弦，隨手伸縮，即時顯示**預覽音名**。
- 雙手放開 → 弦固定。捏合距離以手掌長度正規化：小於 0.18 且持續 60ms 才算捏住，大於 0.28 立即算放開。
- 弦長經 f ∝ 1/L 換算成頻率，再量化到所選音階；長度範圍對應約兩個八度。
- 最多 8 條弦，再建時取代最舊的一條。

### 改弦

- 單手捏住弦的一端 → 拖曳改長度，音高即時跟著變，每換一個音輕響一聲。
- 單手捏住弦身 → 整條移動，音高不變。
- 拖出畫面邊緣或拖到太短 → 放開時刪除；拖曳中弦會變成半透明虛線預告。
- 手靠近可抓的位置時，端點出現圓圈、弦身出現光帶，提示捏下去就能抓。

### 手勢狀態機

五個狀態機各管一件事，資源（手、弦）同一時間只有一個擁有者，避免互搶。程式在 `src/core/fsm/`，完整的轉換表與隨機壓力測試在 `fsm.exhaustive.test.js`。

| 狀態機 | 數量 | 狀態 | 負責 |
| --- | --- | --- | --- |
| 遊戲 AppFSM | 1 | intro → loading → camera／mouse | 畫面流程、鏡頭失敗退回滑鼠模式 |
| 手 HandFSM | 每隻手 | open、pinchPending、pinched、releasePending、fistPending、fist、fistExitPending、lost、gone | 原始訊號 → 穩定姿勢，所有防抖 |
| 手指 FingerFSM | 每根手指 | curled、extended | 能不能撥弦（伸直 > 1.2 持續 50ms；收起 < 1.05 立即） |
| 動作 ActionFSM | 1 | idle、building、clearing ＋ 手的角色 | 手勢代表什麼動作，一隻手只屬於一個動作 |
| 弦 StringFSM | 每條弦 | drafting、resting、ringing、held、dissolving | 擁有權：被抓著時只有擁有者能動、不能被撥 |

**第一層：每隻手（HandFSM）**

```mermaid
stateDiagram-v2
  [*] --> open
  open --> pinchPending: 比例 < 0.18
  pinchPending --> open: 比例 ≥ 0.18
  pinchPending --> pinched: 持續 60ms / pinchStart
  pinched --> releasePending: 比例 > 0.40
  releasePending --> pinched: 比例 ≤ 0.40
  releasePending --> open: 持續 50ms / pinchEnd
  open --> fistPending: 握拳
  pinched --> fistPending: 握拳（仍算捏住）
  fistPending --> fist: 持續 120ms / fistStart（從捏住來的先送 pinchCancel）
  fistPending --> open: 不握拳（原本 open）
  fistPending --> pinched: 不握拳（原本 pinched）
  fist --> fistExitPending: 不握拳
  fistExitPending --> fist: 又握拳
  fistExitPending --> open: 持續 100ms / fistEnd
```

任何狀態偵測不到 → `lost`（凍結原狀態）；250ms 內回來 → 回原狀態；超過 → `gone`。

**第二層：互動（Interaction）**

| 全域模式 | 說明 |
| --- | --- |
| idle | 一般狀態，張開的手可撥弦 |
| building | 兩手各捏一端拉弦中 |
| clearing | 雙手握拳，清空進度累積中（0.8 秒） |

| 手的角色 | 進入 | 離開 |
| --- | --- | --- |
| free | 預設 | — |
| edit | 在弦附近 pinchStart | pinchEnd／pinchCancel／gone → 放下弦（拖出畫面或太短就刪除） |
| armed | 在空白處 pinchStart | 另一手 pinchStart 時捏合點在畫面寬 12% 內 → 兩手轉 build（先靠近再拉開）；太遠則維持 armed；pinchEnd → free |
| build | 拉弦中 | pinchEnd → 固定；pinchCancel／gone → 取消 |
| spent | 拉弦結束時仍捏著的另一手 | pinchEnd → free（要先放開才能拉下一條） |
| fist | fistStart | fistEnd |

- 只有 free 角色且姿勢為 open 的手能撥弦。
- 固定弦唯一的觸發點是 pinchEnd（已通過 50ms 放開防抖）；手短暫消失只進 lost，不觸發固定。
- 握拳判斷（門檻來自實測）：四指收起 < 1、食指折起 < 0.8、食指尖到掌心 < 0.7。食指折起程度是區分握拳（0.61–0.77）與捏住（0.85–1.15）的主要依據。

### 場景與練習

開始後先進入選單：每個模式一條水平的「選項弦」，撥哪一條就進入哪個模式。任何模式下，右上角「選單」鈕用伸直的食指尖停留 0.8 秒（或滑鼠點）回到選單。

| 狀態機 | 狀態 | 負責 |
| --- | --- | --- |
| 場景 SceneFSM | menu ⇄ free／各練習 | 模式之間一律經過選單；換場景時清掉弦、結束進行中的動作 |
| 練習 LessonFSM | intro → prompt → attempt → feedback → … → summary | 各練習共用；練習只需提供出題與判定。連對 3 題升級，用完機會降級 |

各場景開放的動作：選單只能撥弦；練習只能拉弦作答；自由演奏全部開放。

練習一：聽音拉弦。播目標音（播兩次），玩家拉弦對準；拉的過程每換一個音輕響一聲。答錯提示「高了，把弦拉長一點」或「低了，把弦拉短一點」，最多 3 次，之後顯示正確長度。右側「再聽一次」弦重播題目；結算時變成「再玩一次」。

規劃中的練習：跟我彈（旋律模仿）、比例的祕密（八度 1/2、五度 2/3、四度 3/4）、音程辨識（撥答案弦作答）。

### 撥弦

- 只有**沒在捏合的手**、而且**伸直的手指**（食指到小指）能撥，避免建弦時誤觸，收起的手指也不撥。
- 判定：上一幀到這一幀的指尖路徑與弦線段**相交**（30fps 下快速揮手會跳過弦，不能只檢查碰觸）。相交方向區分上撥／下撥。
- 穿越速度 → 力度與亮度；撥的位置 → 音色（中段圓潤、近弦端較亮）。
- 同一條弦撥完後冷卻約 80ms，避免抖動重複觸發。

### 回饋

- 弦被撥時有振動動畫（駐波，振幅隨時間衰減）。
- Karplus-Strong 合成；可依弦在畫面左右做立體聲定位。

## 功能範圍

| 優先級 | 功能 |
| --- | --- |
| P0（MVP） | 鏡頭授權與環境提示；雙手捏合建弦；長度對應音高並量化到五聲音階；路徑相交撥弦；速度決定力度；Karplus-Strong 發聲；弦振動動畫；清空所有弦 |
| P1 | 未開鏡頭先看 demo；切換音階與調性；音色切換（豎琴、吉他、雷射）；顯示音名；滑鼠或觸控備援 |
| P2 | Web MIDI 輸出；錄影分享；儲存與載入弦組；平滑與靈敏度設定；展覽 kiosk 模式 |
| 暫不做 | 3D 深度撥弦（單一鏡頭深度不可靠）、帳號系統、手機版最佳化 |

## 技術架構

```mermaid
flowchart LR
  cam[鏡頭影像] --> hl[HandLandmarker<br/>GPU · VIDEO 模式]
  hl --> f[One Euro Filter<br/>平滑]
  f --> sm[手部狀態機<br/>捏合／張開 + 遲滯]
  sm -->|雙手捏合| build[建弦<br/>長度 → 音高 → 量化]
  sm -->|張開手指尖| pluck[撥弦判定<br/>路徑相交 + 速度]
  build --> strings[(弦組)]
  strings --> pluck
  pluck --> audio[Web Audio<br/>AudioWorklet · Karplus-Strong]
  pluck --> draw[Canvas 疊加<br/>弦振動動畫]
  strings --> draw
```

- **追蹤**：MediaPipe Tasks `HandLandmarker`，VIDEO 模式，優先 GPU，最多 2 隻手。可參考 neo-theremin（MIT）的初始化方式，但它的 CDN 寫 `@latest`，我們會釘死版本號。
- **訊號處理**：One Euro Filter；捏合狀態機（含遲滯）；路徑相交；用速度與加速度估計力度並預測位置。
- **聲音**：Web Audio + AudioWorklet 實作 Karplus-Strong（P1 再考慮 Tone.js 或取樣音色）。
- **畫面**：Canvas 2D 疊加在鏡頭畫面上；需要時再換 WebGL。
- **框架**：純 ES modules + Vite，不用框架（可再討論）。
- **隱私**：影像全部在瀏覽器內處理，不上傳。

## 風險與驗證方式

| 風險 | 驗證／對策 |
| --- | --- |
| 從手指動作到聽到聲音的延遲過大 | 第一週就量：手機慢動作錄影，比對手指穿過弦的那一幀與聲音出現的時間差，目標 100ms 以內 |
| 自己拉的弦很難撥準 | 弦有「磁吸」容錯寬度；建弦時可選擇自動對齊水平或垂直 |
| 建弦時誤撥、撥弦時誤建 | 以手的狀態（捏合或張開）區隔兩種操作 |
| 光線差、背景雜亂導致追蹤失準 | 開場做環境檢查；展覽場地控制光線 |
| 舊電腦跑不動 | GPU 不可用時退回 CPU，並降低處理解析度 |

## 里程碑

1. **M1 手感原型（約 1 週）**：建弦、撥弦、發聲，單一音色；量延遲、找 3–5 人試玩。**這一關沒過就不往下做。**
2. **M2 MVP**：完成 P0 全部功能與 onboarding。
3. **M3 情境版本**：依選定情境，做 P1／P2 中對應的功能。

## 待決定事項

- [ ] 主要使用情境（建議 A + B）
- [ ] 只做網頁版，或將來有 Vision Pro／原生 App 打算（影響是否現在就把核心邏輯與介面拆開）

### 2026-11-29 討論：弦的粗細

- **目前決定（暫時保留）**：粗細跟著長度（音高）走，長弦粗、短弦細，像豎琴一樣（預設音色就是豎琴）。
  聲音配合：粗的稍暗、餘音稍長。實作在 `src/core/stringGauge.js`。
- 粗細目前沒有帶來長度以外的資訊，是同一件事的第二種呈現；好處是斜放、交叉的弦也一眼看得出高低。
- 不合適再說的選項：
  - 拿掉，全部同粗細；
  - 讓粗細代表別的東西（例如每條弦的音色，像吉他：同長度、不同粗細）。這需要另外設計控制方式。
    「兩手各抓一端、同時張開」不適合：張開就是放開，而且調完弦本來就會兩手一起放開，容易誤觸發。
- **還沒討論的相關問題**：音感冒險（練耳朵）裡，弦旁邊的音名（G3、C4…）和其他視覺線索，會不會讓玩家用看的而不是用聽的？要不要在練習關卡藏起來？

## 參考資料

- [Air Harp（PlayTheNote）](https://playthenote.com/instruments/air-harp)
- [Reed Laser Harp（App Store）](https://apps.apple.com/app/id6784916012)
- [Jasper Bernaers Hand Tracking Instrument](https://jasperbernaers.com/hand-tracking-instrument/)
- [Handel（Contra）](https://contra.com/p/Pe7bv77r-handel-play-music-in-the-air-with-your-webcam-my-own-product)
- [gesture.live（Synthtopia）](https://www.synthtopia.com/?p=154411)、[Product Hunt](https://www.producthunt.com/products/gesture-live)
- [neo-theremin（GitHub）](https://github.com/madebysan/neo-theremin)
- [AirHarp（Wikipedia）](https://en.wikipedia.org/wiki/AirHarp)、[Synthtopia 2012 報導](https://synthtopia.com/?p=46127)
- [Dahl 2015, Studying the Timing of Discrete Musical Air Gestures](https://ccrma.stanford.edu/~lukedahl/pdfs/Dahl-StudyingTimingDiscreteAirGestures-CMJ-2015.pdf)
- [MediaPipe Hand Landmarker（Python 指南）](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/python)

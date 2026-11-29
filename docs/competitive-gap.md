# 玩法與同類產品的差異

> 2026-11-29 · 對照目前版本（選單、自由演奏、聽音拉弦、三種音色、五種音階）

## 結論

- **我們的定位是「自己蓋的樂器＋音感教學」**。同類產品大多是「拿來演奏的工具或玩具」：弦和音是事先擺好的，使用者負責撥。
- **獨有的三點**：弦是自己拉出來、而且能改；弦長決定音高（延續單弦琴的教學傳統）；用這個關係做音感練習（高了就拉長、低了就拉短）。
- **主要落後的地方**：不能錄下或分享作品、練習只有一種、沒有開鏡頭前的示範。另外有兩個內部品質缺口：握拳的 3D 校正，以及端到端延遲還沒量。

## 逐項比較

| 面向 | 空中拉弦（目前） | 同類產品的做法 |
| --- | --- | --- |
| 弦怎麼來 | 雙手靠近捏住再拉開；能拉長縮短、移動、拖出畫面刪除 | 固定弦：[PlayTheNote Air Harp](https://playthenote.com/instruments/air-harp)（8／12／16 條垂直弦）、[Reed Laser Harp](https://apps.apple.com/app/id6784916012)（8 條，可整組拖動）；沒有弦：[Handel](https://contra.com/p/Pe7bv77r-handel-play-music-in-the-air-with-your-webcam-my-own-product)、[neo-theremin](https://github.com/madebysan/neo-theremin) |
| 音高怎麼定 | 弦長，越短越高，量化到所選音階與調 | 弦的固定順序（Air Harp）、手的高度（Handel）、捏合距離（neo-theremin） |
| 撥弦判定 | 指尖路徑和任意角度的弦相交；只有伸直的手指能撥 | Air Harp 只判斷指尖跨過垂直弦的 x 座標，不檢查手指是否伸直 |
| 表現力 | 速度決定力度與亮度；撥的位置影響音色；弦長與速度決定振幅、光圈、行進波 | Reed、[Jasper Bernaers](https://jasperbernaers.com/hand-tracking-instrument/)：速度決定力度；Air Harp：沒有力度 |
| 音色 | 豎琴、吉他、雷射 | neo-theremin 21 組音色；Jasper 有減法、FM、加法、Karplus-Strong 等合成 |
| 模式 | 選單、自由演奏、聽音拉弦 | Jasper 7 種＋循環錄音；Handel 4 種 |
| 音感／教學 | 聽音拉弦：自動調整難度，提示「拉長／拉短」，最後顯示正確長度 | [AirPiano](https://devpost.com/software/airpiano-jlk6df)：引導課程與落下的音符；[FingerTune](https://devpost.com/software/fingertune)：遊戲化的音符方塊；唱名手勢 App（midiSolfa、SolFa Hand） |
| 用手勢操作介面 | 用手勢開始、撥選項弦選模式、指尖停留回選單、雙手握拳清空 | Jasper：指尖停約 2/3 秒觸發循環錄音鈕；其他多數仍用滑鼠操作設定 |
| 錄音與分享 | 沒有 | Handel：錄 15 秒影片（MP4／WebM）；Jasper：影片、WAV、MIDI |
| MIDI 輸出 | 沒有 | Jasper（Web MIDI） |
| 開鏡頭前示範 | 沒有 | Handel：授權鏡頭前用模擬的手自動演奏 |
| 節拍 | 沒有 | gesture.live：和弦對齊拍點；Jasper：旋律對齊十六分音符 |
| 空間音效 | 左右聲道依弦的位置 | Reed：每條弦都是 3D 空間音效 |

## 從差異推出的下一步

| 優先 | 項目 | 理由 |
| --- | --- | --- |
| 1 | 第二種練習「跟我彈」 | 教學是我們的差異化核心，只有一種練習還撐不起這個定位；框架已經建好 |
| 2 | 錄下來、分享 | 同類產品都有；課堂作業和展覽紀念都需要 |
| 3 | 開鏡頭前的示範 | 降低第一次使用的門檻，也可以當展覽待機畫面 |
| 4 | 節拍量化＋循環錄音 | 讓自由演奏從「發出聲音」變成「做出音樂」 |
| 品質關卡 | 握拳 3D 校正、端到端延遲量測 | 手勢誤判和延遲會直接影響所有玩法的手感 |
| 暫緩 | MIDI 輸出、更多音色 | 對教學和展覽定位的幫助較小 |

## 研究限制

- 比較依據是官方頁面、作品介紹和評論，我沒有實際玩過這些產品。
- AirPiano 和 FingerTune 是黑客松作品，只看到簡短說明，不確定是否持續維護。
- 搜尋範圍內沒有找到「用網路攝影機手勢做音感訓練」的產品；可能還沒檢查到的有：教育機構內部使用的工具、中日韓的教育 App。

# 音樂遊戲研究：可以借用的特點

> 2026-11-29 · 對象：空中拉弦（雙手拉弦、長度定音高、揮手撥弦）

## 結論

查過的音樂遊戲大致分成六類，各有一個核心手法。和「自己拉弦」最契合、又最能拉開差異的三個方向：

1. **共鳴弦**：撥一條弦，和它成協和音程的其他弦會跟著微微振動、發出輕聲。符合真實物理，教學上能「看見和聲」，實作成本低。
2. **落球作曲**：小球從上方落下，碰到弦就彈開並發聲。玩家安排弦的位置、角度和長度，就是在作曲。這是 Electroplankton「Hanenbow」的玩法，但我們的弦是自己拉出來的，等於「自己蓋一台彈珠音樂機」。
3. **節拍量化＋循環錄音**：把撥弦對齊拍點，錄成 2–4 小節循環後疊加。隨手撥也能變成有節奏的音樂。

節奏遊戲模式（音符流過來、照拍子撥）吸引力高，但非常依賴延遲，要等端到端延遲量測通過後再評估。

## 六類音樂遊戲與核心手法

| 類型 | 代表作品 | 核心手法 | 借用到空中拉弦 |
| --- | --- | --- | --- |
| 音樂玩具 | [Blob Opera](https://itsnicethat.com/news/blob-opera-david-li-google-arts-and-culture-digital-161220)、[Bloom](https://en.wikipedia.org/wiki/Bloom_(software))、[Chrome Music Lab](https://experiments.withgoogle.com/song-maker) | 沒有目標、怎麼玩都好聽、影音回饋即時；Bloom 閒置時會自己演奏，搖一搖就清空 | 已經量化到音階；可加「閒置時弦自己輕輕響」當待機與示範畫面 |
| 物理音樂玩具 | [Electroplankton](https://en.wikipedia.org/wiki/Electroplankton)（Hanenbow：彈跳的生物碰到葉子發出鐘聲） | 擺好裝置，讓物理系統替你演奏 | **落球作曲**：弦就是葉子，玩家自己拉 |
| 動作同步音效 | [Rez](https://www.wikipedia.org/wiki/Rez_HD) | 玩家擊中目標時的音效與背景音樂同步 | **節拍量化**：撥弦音延後對齊到最近的拍點（可開關） |
| 組合與解鎖 | [Incredibox](https://en.wikipedia.org/wiki/Incredibox) | 拖曳五個聲音圖示湊出特定組合，會解鎖幾秒鐘的動畫獎勵 | 依序撥出特定和弦或音型，觸發隱藏的視覺特效 |
| 循環與疊加 | [Tenori-on](https://www.yamaha.com/en/tech-design/design/insights/id_005/)、[Jasper Bernaers 的手勢循環錄音](https://jasperbernaers.com/hand-tracking-instrument/) | 錄一段、循環播放、再往上疊 | **循環錄音**：循環播放時由「幽靈手」重撥弦，畫面上看得到 |
| 節奏遊戲 | [Beat Saber](https://www.uploadvr.com/beat-saber-biggest-update-ever-with-flux-spring-2027/)、[Synth Riders](https://www.uploadvr.com/synth-riders-adds-hand-tracking-support-on-quest-3/)、[Fantasia: Music Evolved](https://www.engadget.com/2014/10/21/fantasia-music-evolved-review-the-rhythm-is-gonna-get-you/) | 照音樂節拍打中目標、計分；兩款 VR 作品都已支援徒手追蹤 | 歌曲模式：弦在該撥的時候亮起。依賴低延遲，延遲過關前不做 |
| 共創裝置 | [teamLab Light Chords](https://weburbanist.com/2017/02/17/teamlab-jungle-step-inside-a-massive-musical-instrument-made-of-light/)、[Light Forest Orchestra](https://teamlab.art/w/lightforestorchestra) | 光就是弦，觀眾跳起來碰觸就發聲；聲音與光在整個空間共鳴 | **共鳴弦**；展覽模式支援多人同時拉弦、撥弦 |

## 從研究得到的設計原則

1. **怎麼玩都好聽**：Blob Opera、Bloom、Electroplankton（五聲音階的和聲）都把音高限制在不會走音的範圍。我們已經做到音階量化，要繼續守住。
2. **玩法不要互相打斷**：Fantasia 的評論裡，最常被批評的是「作曲咒語」打斷了節奏遊戲的節奏。我們的自由演奏、落球、節奏模式要分開切換，不能混在同一個流程裡。
3. **觸覺缺席要用影音補**：Beat Saber 的評論指出，控制器震動回饋不明確時，玩家很難判斷自己有沒有切中。我們是徒手，沒有觸覺，撥中與否只能靠聲音和畫面判斷，所以撥弦特效一定要清楚。
4. **能保存、能分享**：Bloom 的使用者一再要求「能存下來」；Song Maker 不用帳號就能用連結分享。做完循環錄音後，下一步就是這個。
5. **待機時也要有生命感**：Bloom 閒置時會自己演化。展覽情境下，沒人時的畫面就是招牌。

## 建議路線

| 優先 | 功能 | 價值 | 成本 | 和定位（展覽＋教育）的關係 |
| --- | --- | --- | --- | --- |
| 1 | 共鳴弦 | 視覺驚喜、看得見和聲 | 低：撥弦時依音程比例觸發其他弦的弱振動與輕聲 | 教育：直觀展示八度、五度為何協和 |
| 2 | 落球作曲 | 讓人停留、反覆調整弦的位置 | 中：簡單 2D 物理（重力、線段反彈） | 展覽：沒人操作時可自動落球當待機畫面 |
| 3 | 節拍量化＋循環錄音 | 從「發出聲音」變成「做出音樂」 | 中：拍點時鐘、事件錄製與重播 | 兩者都適用 |
| 4 | 隱藏組合 | 驚喜與探索 | 低到中 | 展覽 |
| 5 | 保存與分享 | 帶走作品 | 中 | 教育：課堂作業 |
| — | 節奏歌曲模式 | 高 | 高，而且依賴延遲 | 先量端到端延遲再決定 |

## 參考資料

- [Fantasia: Music Evolved 評論（Engadget）](https://www.engadget.com/2014/10/21/fantasia-music-evolved-review-the-rhythm-is-gonna-get-you/)、[GamesRadar](https://www.gamesradar.com/fantasia-music-evolved-review)
- [Blob Opera（It's Nice That）](https://itsnicethat.com/news/blob-opera-david-li-google-arts-and-culture-digital-161220)
- [Bloom（Wikipedia）](https://en.wikipedia.org/wiki/Bloom_(software))
- [Chrome Music Lab: Song Maker](https://experiments.withgoogle.com/song-maker)
- [Electroplankton（Wikipedia）](https://en.wikipedia.org/wiki/Electroplankton)
- [Tenori-on 設計（Yamaha）](https://www.yamaha.com/en/tech-design/design/insights/id_005/)
- [How Sound Shapes changed game music forever（Kill Screen）](https://killscreen.com/how-sound-shapes-changed-game-music-forever)
- [Incredibox（Wikipedia）](https://en.wikipedia.org/wiki/Incredibox)
- [Beat Saber Flux 手部追蹤（UploadVR）](https://www.uploadvr.com/beat-saber-biggest-update-ever-with-flux-spring-2027/)
- [Synth Riders 手部追蹤（UploadVR）](https://www.uploadvr.com/synth-riders-adds-hand-tracking-support-on-quest-3/)
- [Windows VR 控制器玩 Beat Saber（Road to VR）](https://roadtovr.com/windows-vr-controllers-beat-saber-mr-hardest-song/)
- [teamLab Jungle / Light Chords（WebUrbanist）](https://weburbanist.com/2017/02/17/teamlab-jungle-step-inside-a-massive-musical-instrument-made-of-light/)、[Light Forest Orchestra](https://teamlab.art/w/lightforestorchestra)
- [Jasper Bernaers Hand Tracking Instrument](https://jasperbernaers.com/hand-tracking-instrument/)

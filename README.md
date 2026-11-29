# 空中拉弦（airlyre）

用網路攝影機在空中拉出琴弦、撥弦彈奏的瀏覽器樂器。不用安裝，打開網頁就能玩。

**線上玩：** https://tzyyung.github.io/airlyre/

## 可以玩什麼

- **自由演奏**：雙手捏住、拉開，放手就固定成一條弦；弦越短音越高。伸直手指劃過弦就會發聲。可以換音階、調、音色。
- **音感冒險**：用耳朵找音、比高低、拉出聽到的音，還有節奏回聲、跟著拍子撥等節奏關卡。
- **空中鋼琴**：照著五線譜練《兩隻老虎》。下一個要按的鍵會先變色、寫出要用哪根手指，照節奏出現，可以調速度。
- **玩偶模式**：鏡頭畫面裡的臉換成小熊頭，不想入鏡也能玩。

## 怎麼開始

1. 用電腦的 Chrome 打開上面的網址（其他瀏覽器沒有測過）。
2. 瀏覽器問「是否允許使用相機」時，按**允許**。
3. 手離鏡頭約一隻手臂，光從前方照過來。把食指停在「開始」上。

按 **M** 打開功能選單，按 **H** 看按鍵說明。

## 隱私

鏡頭畫面只在你的瀏覽器裡處理，不會上傳到任何地方。第一次打開時會從 Google 與 jsDelivr 下載手部、臉部、人像辨識模型，所以需要網路。

## 開發

需要 Node.js 20.19 以上或 22.12 以上。

```bash
npm ci
npm run dev     # 本機開發，打開顯示的 http://localhost 網址
npm test        # 程式碼檢查＋測試
npm run build   # 建置到 dist/
```

- 瀏覽器只允許 `localhost` 或 `https` 的網址使用鏡頭：從別台裝置用區網 IP 連進本機開發伺服器，鏡頭會被擋掉。
- 推到 `main` 會自動跑測試、建置並發佈到 GitHub Pages（`.github/workflows/pages.yml`）。
- 設計與實測紀錄在 `docs/`，例如手勢狀態機與驗證方式在 `docs/state-machines.md`。

## 授權

程式碼採用 [MIT License](LICENSE)。

用到的第三方資源：

- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe)（Apache 2.0）：手部、臉部、人像辨識，模型在執行時從網路載入。
- [Noto Emoji](https://github.com/googlefonts/noto-emoji)（Apache 2.0）：手勢校正的示意圖，授權在 `public/emoji/LICENSE`。

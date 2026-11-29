# 手勢判定與狀態機驗證：文獻整理

> 撰寫日期：2026-11-29。對象：webcam 雙手捏合拉弦樂器（MediaPipe 約 30fps，關鍵點有雜訊）。
> 規則：每一筆來源都是本次實際抓到頁面或 PDF、讀過相關段落才列入；沒找到的直接寫「搜了 X、Y 沒找到」。
> 搜尋方式：本次 WebSearch／WebFetch 工具額度用盡，改以 DuckDuckGo HTML 搜尋 + curl 抓原文 + PubMed E-utilities + Semantic Scholar API 確認書目。
> 設計紀錄另見 `docs/state-machines.md`。

---

## 1. 手勢起止判定：分段、信心、證據累積

### 1.1 「點擊」的根本難題

- **Jacob, "What You Look at Is What You Get: Eye Movement-based Interaction Techniques", CHI 1990**
  <https://www.cs.tufts.edu/~jacob/papers/chi90.pdf>
  - 是什麼：提出米達斯觸碰問題（Midas touch problem）的原始論文：用眼睛當滑鼠，「看到哪裡就觸發哪裡」。
  - 對本專案：文中的解法是依「選錯的代價」決定停留時間（dwell time）——選錯能立刻覆蓋就用短時間，代價高就用長時間或加按鍵確認。對應到本專案：**「放開＝定弦」代價高，「撥弦」代價低，兩者不必用同一套門檻**。文中也記錄眼球注視（fixation）約 200–600ms，可當「人類一次穩定狀態」的時間尺度參考。

- **Wolf, Gugenheimer, Combosch, Rukzio, "Understanding the Heisenberg Effect of Spatial Interaction: A Selection Induced Error for Spatially Tracked Input Devices", CHI 2020**
  <https://www.uni-ulm.de/fileadmin/website_uni_ulm/iui.inst.100/institut/mitarbeiterbereiche/wolf/HeisenbergCHI20.pdf>
  - 是什麼：量化「按下按鈕這個動作本身把指標推歪」的海森堡效應（Heisenberg effect）。N=16 的 Fitts 式實驗中，它占所有選取錯誤的 30.45%；以資料推出的修正函式可降低 25.4%。也量到 95% 的誤觸發扳機值低於約 0.83。
  - 對本專案：放開時手指張開必然帶動手的位置。**現有「比例 > 0.26 就凍結捏合點」正是這篇的對策方向**；更進一步可在確認放開時，把弦的終點回溯到「最後一個穩定捏緊幀」，而不是確認那一幀。

- **Schwarz, Hudson, Mankoff, Wilson, "A Framework for Robust and Flexible Handling of Inputs with Uncertainty", UIST 2010**
  <https://juliaschwarz.net/publications/2010/10/02/probabilistic-input/>
  - 是什麼：把輸入當成帶機率的多重解讀，介面元件可以先給「暫定」回饋，最後再決定哪個解讀成立。
  - 對本專案：放開確認中（releasePending）可以先給**暫定的視覺回饋**（例如弦變淡），證據累滿才真正提交；被取消時回饋自然消失，使用者不會覺得「卡住」。

### 1.2 證據累積的數學：遲滯、漏積分、SPRT

- **Sequential probability ratio test（SPRT，序貫機率比檢定）— Wikipedia**
  <https://en.wikipedia.org/wiki/Sequential_probability_ratio_test>
  - 是什麼：Wald 的序貫檢定。每個樣本加一次對數概似比：`S_i = S_{i-1} + log Λ_i`；`S_i ≥ b` 判 H1、`S_i ≤ a` 判 H0、中間繼續觀察。門檻由誤判率決定：`a ≈ log(β/(1−α))`、`b ≈ log((1−β)/α)`。
  - 對本專案：現有「半開慢累積、張開快累積、捏緊歸零」其實就是 SPRT 的手工近似——每一段比例對應一個 `log Λ`。改寫成 SPRT 的好處是**門檻有意義**：可以直接說「誤放開率 α、漏放開率 β」，再從錄下來的資料估每段比例的概似比。

- **Leaky integrator（漏積分器）— Wikipedia**
  <https://en.wikipedia.org/wiki/Leaky_integrator>
  - 是什麼：`dx/dt = −A·x + C`，輸入停止後狀態會指數衰減，而不是保持或歸零。
  - 對本專案：目前半開段的證據「只增不減，捏緊才硬歸零」。若加一點漏（leak），短暫的雜訊尖峰累積的證據會自己退掉，不需要靠硬門檻 0.26 來救。

- **A Neural Implementation of Wald's SPRT（PMC4365451）**
  <https://pmc.ncbi.nlm.nih.gov/articles/PMC4365451/>（僅確認存在與題目，未細讀）
  - 對本專案：神經科學把漂移擴散模型（drift-diffusion model）與 SPRT 視為同一件事的連續／離散版本；當作理論背書即可。

- 搜了「drift diffusion model pointing selection HCI」「sequential probability ratio test gesture recognition early detection」「leaky integrator dwell time gaze selection」：**沒找到把 SPRT／漂移擴散直接用在 mid-air 點擊或捏合判定的 HCI 論文**。可能還沒檢的：Kristensson 的連續手勢辨識頁（<https://pokristensson.com/increc.html>，本次被防火牆擋下）、早期手勢偵測（early gesture detection，例如 Mocaër 等人 2024 Pattern Recognition 的 CTC 方法，僅看到搜尋結果）。

### 1.3 業界 XR 平台怎麼做捏合

- **Ultraleap, "Pinch And Grab Detection"**
  <https://docs.ultraleap.com/xr-and-tabletop/xr/unity/plugin/features/pinch-and-grab-detection.html>
  - 是什麼：官方文件。`PinchStrength`／`GrabStrength` 是 0–1 連續值，官方明說「幾乎不會真的到 0 或 1」，並**建議加遲滯**：範例是 > 0.8 進入、< 0.7 離開。另提供 `GetPredictedPinchPosition()`。
  - 對本專案：業界最主流做法只到「遲滯」為止，沒有時間證據；本專案已經多一層。也印證：捏合位置要另外處理（有「預測捏合點」API），不能直接用指尖中點。

- **Meta, OVRHand Class（Unity SDK v78）**
  <https://developers.meta.com/horizon/reference/unity/v78/class_o_v_r_hand/>
  - 是什麼：`GetFingerIsPinching()`（布林）、`GetFingerPinchStrength()`（0–1）、`GetFingerConfidence()`（每根手指 Low/High）、`HandConfidence`、`IsDataHighConfidence`。
  - 對本專案：Meta 把**「追蹤信心」與「捏合強度」分開**。MediaPipe 也有 handedness score 與 landmark presence；低信心幀應該「不計入證據」（現在 lost 時暫停證據的做法同方向），而不是當成「張開」。
  - 文件沒有公開布林 `IsPinching` 的內部門檻數值；搜了 Meta 文件與 Interaction SDK grab 頁面沒找到。

- **Apple, Human Interface Guidelines — Gestures（visionOS 段）**
  <https://developer.apple.com/design/human-interface-guidelines/gestures>
  - 是什麼：visionOS 分間接手勢（看著目標 + 拇指食指快速點一下）與直接手勢。自訂手勢指引：優先舒適、手臂舉高會累、**慎用多指或雙手的複雜手勢**、不要要求特定哪隻手。
  - 對本專案：雙手同時捏合拉弦本身就是 Apple 提醒要慎用的類型；長時間舉手的疲勞會讓捏合變鬆（比例往上飄），門檻設計要容忍「越玩越鬆」。HIG 沒有公開判定門檻或毫秒數。

- **Microsoft, HoloLens 2 gestures（Dynamics 365 Guides）**
  <https://learn.microsoft.com/en-us/dynamics365/mixed-reality/guides/operator-gestures-hl2>
  - 是什麼：air tap＝食指朝上、往下點再快速抬起，搭配注視當作「滑鼠點擊」；有手勢偵測範圍（gesture frame）的概念。
  - 對本專案：HoloLens 也把「點擊」設計成**下壓＋回彈的完整動作**而非單一狀態，與「放開需要完整張開」的想法一致；手出畫面邊緣時判定不可信（現有「貼邊」訊號同方向）。

- **Dube, Ren, Limerick, MacKenzie, Arif, "Push, Tap, Dwell, and Pinch: Evaluation of Four Mid-air Selection Methods Augmented with Ultrasonic Haptic Feedback", ISS 2022**
  <https://www.yorku.ca/mack/iss2022.html>
  - 是什麼：Fitts 實驗比較四種 mid-air 選取。Tap 最快最準；**Pinch 相對快但容易出錯、體力與認知負擔高**；Dwell（800ms）最慢但最準、最不累。
  - 對本專案：直接證據指出捏合是高錯誤率的輸入。沒有觸覺回饋時，視覺／聲音回饋要補上「現在算捏住了沒」。

- **Casiez, Roussel, Vogel, "1€ Filter: A Simple Speed-based Low-pass Filter for Noisy Input in Interactive Systems", CHI 2012**
  <https://gery.casiez.net/1euro/>
  - 是什麼：依速度調整截止頻率的低通濾波器。慢速時低截止頻率去抖動，快速時提高截止頻率減少延遲；兩個參數 `fcmin`、`beta` 有明確調法。
  - 對本專案：捏合比例在判定前先過 1€ filter，能壓掉靜止時的抖動，又不拖慢真正的快速張開。這比把判定時間拉長更划算。

---

## 2. 動作控制／運動學

- **Häger-Ross & Schieber, "Quantifying the Independence of Human Finger Movements: Comparisons of Digits, Hands, and Movement Frequencies", J Neurosci 2000**
  <https://www.jneurosci.org/content/20/22/8542>
  - 是什麼：要求只動一根手指時，其他手指也會動。拇指、食指、小指較獨立；**中指與無名指最不獨立**；3Hz 外部節拍比自主約 2Hz 更不獨立。原因包括手指間被動機械連結、多肌腱肌肉、神經分布控制。
  - 對本專案：直接解釋 `state-machines.md` 記錄的「只動其他三指，比例跳到 0.5–0.74、約 130ms 後回 0.1」。**節奏越快（音樂遊戲正是如此）連動越嚴重**，所以快節奏關卡要更保守。

- **Zatsiorsky, Li, Latash, "Enslaving effects in multi-finger force production", Exp Brain Res 2000**
  <https://pubmed.ncbi.nlm.nih.gov/10766271/>
  - 是什麼：手指連動（enslaving）的力量版：未被要求出力的手指可產生自身最大力量的 67.5%；相鄰手指連動最大；連動效果不可加總。
  - 對本專案：連動不是小雜訊，量級可以跟真正動作相當。只看拇指—食指距離一個訊號無法區分；可以**同時看中指／無名指是否也在動**——它們大動而拇指—食指只是跟著跳，多半是連動而非放開。

- **Li, Wen, Duanmu, Huang, Wan, Hu（PMC10296280）, "Finger Kinematics during Human Hand Grip and Release", Biomimetics 2023**
  <https://pmc.ncbi.nlm.nih.gov/articles/PMC10296280/>
  - 是什麼：22 位健康受試者以感測手套量快速握放。PIP 關節活動範圍與峰值速度最大（屈伸都超過 1000°/s 等級）；**拇指先動、最後才停**，握與放都是如此。
  - 對本專案：真正的放開是「快速、持續的張開」，不是在門檻附近抖。可用**比例的變化速度**當額外證據：真放開時比例在數幀內單向衝高。拇指先動也表示拇指尖位移是放開最早的訊號。

- **Jeannerod, "The timing of natural prehension movements", J Mot Behav 1984**
  <https://pubmed.ncbi.nlm.nih.gov/15151851/>
  - 是什麼：抓取時手指先張開再閉合；手的移動在約 75% 動作時間後進入低速段，手指閉合的起點與低速段起點高度相關。
  - 對本專案：捏合開始前手會減速。可當作「準備捏合」的先兆，用來預先放寬判定或預熱視覺回饋。

- **Flash & Hogan, "The coordination of arm movements: an experimentally confirmed mathematical model", J Neurosci 1985**
  <https://www.jneurosci.org/content/5/7/1688>
  - 是什麼：最小加加速度（minimum-jerk）模型：點對點手臂動作接近直線、速度曲線呈鐘形。
  - 對本專案：拉弦時手的軌跡應接近鐘形速度。偏離很大的跳動（單幀大位移）多半是追蹤錯誤，可據此濾除或降低該幀信心。

- **Buccolieri, Avanzino, Trompetto, Abbruzzese, "Relaxation in distal and proximal arm muscles: a reaction time study", Clin Neurophysiol 2003**
  <https://pubmed.ncbi.nlm.nih.gov/12559239/>
  - 是什麼：遠端肌肉（含第一背側骨間肌 FDI，負責食指動作）的放鬆反應時間與收縮反應時間**沒有顯著差異**；近端肌肉放鬆反而比較快。
  - 對本專案：沒有生理證據顯示「放開本來就比捏合慢」。放開判定比捏合慢，純粹是為了抗雜訊，不是在模擬人體；這段延遲要算進節奏判定的時間補償。

- 沒找到：「捏合放開時的開口速度門檻（mm/s 或 ms）」的直接文獻。搜了「grasp release kinematics finger extension velocity timing」「object release grip aperture opening time to peak velocity」「pinch release time healthy finger force relaxation」（PubMed 無結果）。Gentilucci 等 2004（PMID 15007584）有開口峰值速度隨物體大小縮放的結果，但不是放開。**握持開口預測（grip aperture prediction）**相關論文本次沒找到可用來源。mid-air Fitts 的 SFU 論文（IEEE 9872143）抓不到原文，未列入。

---

## 3. 互動狀態機的組合與驗證：避開狀態爆炸

基本問題：n 個狀態機直接相乘，乘積自動機（product automaton）狀態數 `|S| = ∏ |S_i|`；再乘上資料變數（弦數 × 擁有者 × 計時器），顯式廣度優先搜尋（BFS）很快破百萬。

| 方法 | 怎麼減少狀態 | 來源 |
|---|---|---|
| 階層與正交區域 | 圖面大小從「乘積」降為「總和」 | Harel 1987 |
| 符號模型檢查（BDD） | 不列舉狀態，用布林函數表示集合 | Burch et al. 1990/92 |
| 偏序化簡 | 獨立事件只探索一種順序 | Godefroid 1996 |
| 對稱化簡 | 可互換的元件只留一個代表 | Ip & Dill 1996；TLA+ |
| 抽象／謂詞抽象 | 把資料值換成少數幾個布林謂詞 | Clarke et al. 1994；Graf & Saïdi 1997 |
| 假設—保證 | 拆開分別驗證 | Cobleigh et al. 2003 |
| 介面自動機 | 只檢查元件間的事件相容性 | de Alfaro & Henzinger 2001 |
| Kronecker 表示 | 不展開組合轉移矩陣 | Plateau；Langville & Stewart 2004 |
| Petri 網狀態方程 | 用線性代數檢查不變量 | Murata 1989 |
| 行為層抽象 | 把多步動作壓成一步 | Sutton, Precup, Singh 1999 |

- **Harel, "Statecharts: A Visual Formalism for Complex Systems", Sci. Comput. Program. 1987**
  <https://www.state-machine.com/doc/Harel87.pdf>
  - 是什麼：原文直言平面狀態圖會有「指數成長的狀態數」，解法是群組成超狀態（階層）與正交性（orthogonality，AND 分解）。k 個正交區域各 n_i 個狀態，圖面只要畫 `Σ n_i`，實際語意仍是 `∏ n_i`。
  - 對本專案：**階層只減少「人要讀的」狀態，不減少「驗證要走的」狀態**。它的價值在於讓驗證可以按區域拆開（見下方假設—保證）。

- **Burch, Clarke, McMillan, Dill, Hwang, "Symbolic Model Checking: 10^20 States and Beyond", LICS 1990 / Inf. Comput. 1992**
  <https://www.sciencedirect.com/science/article/pii/089054019290017A>（書目經 Semantic Scholar 確認；原文 PDF 本次抓取失敗）
  - 是什麼：用二元決策圖（BDD, Binary Decision Diagram）表示狀態集合與轉移關係，迭代計算不動點而不逐一列舉。
  - 對本專案：當狀態變數多但結構規則時（例如每條弦各自的擁有者欄位）效果好；JS 生態要自己接工具（例如把模型寫成 TLA+ 或 NuSMV）。

- **Godefroid, "On the Costs and Benefits of using Partial-Order Methods for the Verification of Concurrent Systems", DIMACS 1996**
  <https://patricegodefroid.github.io/public_psfiles/pomiv96.pdf>；另見 <https://en.wikipedia.org/wiki/Partial_order_reduction>
  - 是什麼：偏序化簡（partial order reduction）。兩個轉移若「獨立」（任何順序執行結果相同、不互相開關），只需探索一種交錯順序。變體有 ample set、stubborn set、persistent set。
  - 對本專案：左右手的 HandFSM 內部轉移（比例更新、計時）彼此獨立，交錯順序是爆炸主因之一；**只有碰到共用的 ActionFSM／StringStore 的事件才需要排列**。

- **Ip & Dill, "Better verification through symmetry", Formal Methods in System Design 1996**
  <https://link.springer.com/article/10.1007/BF00625968>；實務：Learn TLA+ <https://learntla.com/topics/optimization.html>
  - 是什麼：可互換的元件只保留正規代表（canonical representative）。Learn TLA+ 的經驗法則：n 個元素設為 symmetry set，狀態約減少 n! 倍。
  - 對本專案：兩隻手若規則對稱，約減半（2! = 2）；**多條弦若身分可互換，n! 倍才是大頭**（例如 4 條弦 → 24 倍）。前提是規則真的不看弦的編號。

- **Clarke, Grumberg, Long, "Model Checking and Abstraction", TOPLAS 1994**
  <https://dl.acm.org/doi/10.1145/186025.186051>
  **Graf & Saïdi, "Construction of Abstract State Graphs with PVS", CAV 1997**
  <https://www.csl.sri.com/papers/grafsaidi97/>
  - 是什麼：用謂詞 φ1…φk 把具體狀態空間分割成至多 `2^k` 個抽象狀態，再建抽象狀態圖。保守抽象下，抽象模型上成立的全稱性質（如 ACTL）在具體模型上也成立。
  - 對本專案：比例是連續值、計時是毫秒——**驗證時根本不該出現在狀態裡**。換成謂詞：比例 ∈ {捏緊, 半開, 張開}、證據 ∈ {0, 累積中, 滿}、lost ∈ {是, 否}。

- **Cobleigh, Giannakopoulou, Pasareanu, "Learning Assumptions for Compositional Verification", TACAS 2003**
  <https://link.springer.com/chapter/10.1007/3-540-36577-X_24>（另有課程投影片 <https://pdfs.semanticscholar.org/891f/296a3e5686da3d8c0e8934dafc7d18fa2101.pdf>）
  - 是什麼：假設—保證（assume-guarantee）規則：`⟨A⟩ M1 ⟨P⟩` 且 `⟨true⟩ M2 ⟨A⟩` ⇒ `⟨true⟩ M1 ‖ M2 ⟨P⟩`；並用 L* 學習演算法自動產生假設 A。
  - 對本專案：成本從 `|M1|×|M2|` 降到約 `|M1|×|A| + |M2|×|A|`。A 就是「HandFSM 對外送出的事件序列長什麼樣」。

- **de Alfaro & Henzinger, "Interface Automata", ESEC/FSE 2001**
  <https://luca.dealfaro.com/papers/01/FSE01.pdf>
  - 是什麼：元件以輸入／輸出動作描述介面，採「樂觀」相容性：只要**存在**某個環境能讓兩者不出錯就算相容，並可算出該環境需要滿足的條件。
  - 對本專案：適合檢查「ActionFSM 會不會在某個狀態收到它不處理的事件」（例如 scene change 時還在 build）。不必展開全系統，只看介面。

- **Plateau 的隨機自動機網路（SAN, Stochastic Automata Networks）— 經 Langville & Stewart, "The Kronecker product and stochastic automata networks", J. Comput. Appl. Math. 2004**
  <https://langvillea.people.charleston.edu/KPpaperReprint.pdf>
  - 是什麼：互不相干的 N 個自動機，組合產生矩陣是 Kronecker 和（Kronecker sum）：
    `Q = ⊕_i Q_i = Σ_i I ⊗ … ⊗ Q_i ⊗ … ⊗ I`（`A ⊕ B = A ⊗ I_nB + I_nA ⊗ B`）。
    加入 E 個同步事件後，SAN 描述子（descriptor）為 `Q = Σ_{j=1}^{2E+N} ⊗_{i=1}^{N} Q_j^{(i)}`——每個同步事件多兩項 Kronecker 積。
  - 對本專案：儲存只要各元件的小矩陣（`Σ n_i²` 而非 `(∏ n_i)²`）。更重要的是**這個公式告訴你爆炸從哪來：同步事件數 E**。每多一個「同時改動多個狀態機」的事件（例如 scene change 同時清 Action、Store、Lesson），描述子就多兩項。減少同步事件＝最直接的減法。

- **Murata, "Petri Nets: Properties, Analysis and Applications", Proc. IEEE 1989**
  <https://docenti.ing.unipi.it/~a009435/issw/extra/murata.pdf>
  - 是什麼：Petri 網的關聯矩陣（incidence matrix）A（n 個轉移 × m 個位置）與狀態方程 `M_k = M_{k−1} + Aᵀ u_k`，累積形式 `M' = M₀ + Aᵀ σ`（σ 為各轉移觸發次數向量）。原文強調：**可達的必要條件**，不是充分條件（解須為非負整數，且忽略觸發順序）。
  - 對本專案：「每個弦操作都要有擁有者」可建成**位置不變量（P-invariant）**：擁有者 token 數 + 無主 token 數 = 弦數，滿足 `yᵀA = 0`。用線性代數檢查一次就涵蓋所有狀態，不必 BFS。

- **Sutton, Precup, Singh, "Between MDPs and Semi-MDPs: A Framework for Temporal Abstraction in Reinforcement Learning", AIJ 1999**
  <https://www.sciencedirect.com/science/article/pii/S0004370299000521>（書目經 Semantic Scholar 確認）
  - 是什麼：選項（options）／巨集動作（macro actions）：把多步低階動作視為一個有起始條件與終止條件的高階動作。
  - 對本專案：「捏合 → 拉 → 放開 → 定弦」在驗證 StringStore 時可以壓成一個巨集事件 `commitString(owner)`，中間幀不必展開。

---

## 4. 遊戲開發的設計實務

- **Nystrom, Game Programming Patterns — "State"**
  <https://gameprogrammingpatterns.com/state.html>
  - 是什麼：從 FSM 講到並行狀態機（concurrent state machines，例：跑跳和持槍各一台）、階層狀態機（事件往父狀態冒泡）、下推自動機（pushdown automata，用堆疊記住「回到哪」）。
  - 對本專案：lesson／暫停／選單覆蓋遊戲畫面適合用下推自動機——結束時 pop 回原狀態，不用每個狀態各寫一條「回去」的轉移。並行狀態機正是左右手各一台 HandFSM 的模式；作者也提醒並行機之間互相查狀態會讓耦合失控。

- **Isla, "Handling Complexity in the Halo 2 AI", GDC 2005**
  <https://www.gamedeveloper.com/programming/gdc-2005-proceeding-handling-complexity-in-the-i-halo-2-i-ai>
  - 是什麼：Halo 2 的 HFSM／行為樹（behavior tree，實為 DAG）。用「衝動」（impulse）把行為重新導向樹中其他位置，而不是複製子樹。
  - 對本專案：全域中斷（scene change、lesson cleanup）應該是**從上層一次導向**，而不是每個子狀態各自處理。

- **Colledanchise & Ögren, "Behavior Trees in Robotics and AI: An Introduction", 2017（arXiv:1709.00084）**
  <https://arxiv.org/abs/1709.00084>
  - 是什麼：行為樹專書，說明 BT 如何一般化 FSM、決策樹等切換結構，並討論安全性、穩健性等性質分析。
  - 對本專案：行為樹擅長 AI 決策；本專案是輸入解讀，FSM 仍較合適。BT 書中「模組化＋可分析」的原則可借用。

- **Mark, "Architecture Tricks: Managing Behaviors in Time, Space, and Depth", GDC 2013**（效用 AI，utility AI）
  <https://gdcvault.com/play/1018040/Architecture-Tricks-Managing-Behaviors-in>；IAUS 說明 <https://gameai.com/iaus.php>（僅確認頁面存在）
  - 對本專案：效用 AI 用連續分數挑行為，概念上接近「依信心決定是否放開」，但本專案只有兩個選項，SPRT 更直接。

- **Orkin, "Three States and a Plan: The A.I. of F.E.A.R.", GDC 2006**
  <https://www.gamedevs.org/uploads/three-states-plan-ai-of-fear.pdf>（僅確認存在）
  - 對本專案：把 FSM 壓到只剩三個狀態、其餘交給規劃器——提醒「狀態越少越好驗」。

- **Thorson, "Celeste & Forgiveness"**
  <https://www.maddymakesgames.com/articles/celeste_and_forgiveness/index.html>
  - 是什麼：Celeste 的寬容設計：郊狼時間（coyote time，離開平台後短時間仍可跳）、跳躍緩衝（jump buffering，落地前按下會在落地那一幀起跳）等。
  - 對本專案：**放開判定的延遲可以「事後補回」**——證據累滿時，把放開時間戳記回溯到證據開始累積那一刻，用來判節奏與弦長。使用者感覺即時，判定仍然保守。撥弦也可做輸入緩衝。文章沒寫具體毫秒數；搜到的部落格（如 salutgames.net）有數字，但非一手來源，未採用。

- **Microsoft, Kinect for Windows Human Interface Guidelines v2.0**
  <https://csilverman.com/hig-files/kinecthig.2.0.pdf>（非官方鏡像；官方已下架）
  - 是什麼：體感手勢設計指引。重點：在誤觸發（false positive）與難以觸發之間取平衡；**信心門檻要配合指令的嚴重性**；徹底測試手勢之間的誤觸發；用方向、手部狀態等明顯差異區分手勢；使用者最多記六個手勢。
  - 對本專案：定弦（高代價）用高門檻、撥弦（低代價）用低門檻；捏合與撥弦的手型要差異夠大。

- **Iftikhar 等, "An automated model based testing approach for platform games", MODELS 2015**
  <https://ieeexplore.ieee.org/document/7338274>（僅確認存在與題目）
  - 對本專案：用 UML 狀態機模型自動產生遊戲測試；方向與「從 FSM 定義產生轉移覆蓋測試」一致。

- 沒找到可靠一手來源：格鬥遊戲輸入緩衝幀數（只找到 Stack Exchange 與 Fandom）；遊戲業「狀態轉移表／矩陣」的專文（Game Programming Patterns 提到表格驅動但沒深談）。

---

## 對本專案的建議

### (a) 放開判定

現況：比例 = 拇指—食指尖距 ÷ 手掌大小；0.18 進入捏合；0.26–0.40 慢累積（600ms 滿），> 0.40 快累積（200ms 滿），≤ 0.26 歸零。

1. **方向正確，有文獻支撐。** 業界（Ultraleap）只做遲滯；本專案「遲滯＋時間證據」是 SPRT 的手工近似，比業界多一層。600ms／200ms 落在人類穩定狀態的時間尺度內（Jacob 的注視 200–600ms 可參考）。
2. **改寫成 SPRT 形式，門檻改由資料決定。** 用已有的錄製資料（`WIGGLE_NO_RELEASE`、`REAL_RELEASE`）估各段比例在「真放開／連動」下的出現機率，得到每段的 `log Λ`；再用想要的 α（誤放開）與 β（漏放開）算門檻 b。600/200 從手調變成可解釋。
3. **加第二個證據：比例的變化速度。** 真放開是快速、單向張開（Grip and Release 運動學；拇指先動）；連動是短暫尖峰後回落（約 130ms，Häger-Ross 的手指不獨立）。速度向上且持續 → 加權累積；先升後降 → 扣分。
4. **加第三個證據：中指／無名指是否同時在動。** 連動量級可達自身最大力量的 67.5%（Zatsiorsky），單看拇指—食指距離分不出來。其他手指大動、拇指—食指只是跟著跳 → 降低放開證據。
5. **半開段改成漏積分**，取代「只增不減、捏緊才硬歸零」。保留 ≤ 0.26 歸零（使用者明確重新捏緊）。
6. **判定前先過 1€ filter**，壓低靜止抖動，比延長判定時間便宜。
7. **時間戳回溯（郊狼時間的反向用法）。** 證據累滿時，把 `pinchEnd` 的時間與位置回溯到證據開始累積的那一幀：節奏判定不吃 200–600ms 延遲，弦的終點也不會被張開動作拖歪（海森堡效應）。
8. **門檻依代價分開。** 定弦用高門檻，撥弦用低門檻（Jacob、Kinect HIG）。
9. **快節奏關卡更保守。** 3Hz 節拍下手指更不獨立；疲勞會讓捏合變鬆（Apple HIG），可以考慮依使用者近期捏合比例的分布，微調進入門檻。

### (b) 驗證 HandFSM ×2、ActionFSM、StringStore、滑鼠、lesson cleanup、scene change

顯式 BFS 破 300 萬狀態，主因推測（未實測）是：連續值／計時進了狀態、兩手交錯順序、弦的身分、同步事件多。建議依序：

1. **抽象（先做，效益最大）。** 驗證模型裡不放比例與毫秒，只放謂詞：比例段 ∈ {捏緊, 半開, 張開}、證據 ∈ {0, 中, 滿}、lost ∈ {是, 否}。HandFSM 對外只剩 `pinchStart / pinchEnd / lost / found` 事件（Clarke 1994；Graf & Saïdi 1997）。
2. **假設—保證拆兩層。** 第一層：只驗 HandFSM，證明它送出的事件序列符合格式 A（例如不會連續兩次 `pinchStart`、`lost` 之後一定先 `found`）。第二層：把 HandFSM 換成 A（一個極小的事件產生器），驗 ActionFSM + StringStore + 滑鼠 + cleanup + scene（Cobleigh et al. 2003）。
3. **擁有權規則用 Petri 網不變量，不靠 BFS。** 擁有者 token 數 + 無主 token 數 = 弦數；檢查所有轉移滿足 `yᵀA = 0`，一次涵蓋全部狀態（Murata 1989）。要注意這只證明「token 守恆」；「沒有擁有者時不會被操作」仍需要轉移的前置條件檢查——可以直接寫成單元測試：列舉每個轉移，斷言前置條件包含 owner。
4. **對稱化簡。** 兩手規則對稱 → ÷2；弦若身分可互換 → ÷n!。若 StringStore 依索引行為不同（例如音高），把音高當資料抽象掉後再套用（Ip & Dill；TLA+ SYMMETRY）。
5. **偏序化簡。** 兩手內部轉移彼此獨立，只有碰到 ActionFSM／StringStore 的事件才需要排列順序（Godefroid）。在自寫 BFS 裡最簡單的做法：每步只展開「一隻手的內部轉移」或「一個共享事件」，不展開兩手內部轉移的所有交錯。
6. **減少同步事件。** SAN 描述子每多一個同步事件就多兩項 Kronecker 積（Plateau；Langville & Stewart）。scene change、lesson cleanup 若改成「上層送一個 reset，各機自行歸位」並在介面上宣告（Halo 2 的上層導向；介面自動機），就能拆開驗證，不必一起展開。
7. **介面相容性檢查。** 對 ActionFSM 每個狀態列出「可能收到的事件」×「有沒有處理」的表，未處理即報錯——這是 de Alfaro & Henzinger 介面自動機的輕量版，也是遊戲業的狀態轉移表做法。
8. **仍不夠時才上工具。** 把抽象後的模型寫成 TLA+（TLC 支援 symmetry set）或 NuSMV（BDD 符號檢查）。以上 1–6 做完，狀態數預期可降到可顯式搜尋的範圍，但**實際降多少需要實測，這裡不給數字**。

### 本次沒找到、可能值得再查

- SPRT／漂移擴散直接用於 mid-air 點擊或捏合的 HCI 論文。
- 捏合放開的開口速度門檻（毫秒或 mm/s）、握持開口預測。
- Meta／Apple 捏合判定的內部門檻（兩家文件都未公開）。
- Kristensson 的連續手勢辨識（網站擋自動抓取）、mid-air Fitts 的 SFU 論文（原文抓不到）。

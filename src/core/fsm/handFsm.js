// 每隻手的姿勢狀態機：把原始訊號（捏合比例、握拳、是否偵測到）轉成穩定姿勢。
// 所有防抖集中在這裡；送出的事件只有：pinchStart / pinchEnd / pinchCancel / fistStart / fistEnd / lost / found / gone
//
//   open ──比例<enter──▶ pinchPending ──持續 holdMs──▶ pinched ──比例>loosenAt──▶ releasePending ──放開證據累滿──▶ open
//   放開判定 = 序貫變化偵測（CUSUM，Page 1954；SPRT 用在偵測改變時的形式）：
//     S ← max(0, S + 證據)，S ≥ A 就放開；A = ln((1−β)/α)，α 誤放開率、β 漏判率（Wald SPRT 的門檻）。
//     證據的累積速度（每毫秒）：
//       比例 ≤ loosenAt：S 歸零（又捏緊了）
//       loosenAt < 比例 ≤ exit（半開）：A / releaseSlowMs
//       比例 > exit（張開）：A / releaseMs
//       比例快速往回收（每秒降超過 closingRate）：−A / releaseMs（真正的放開是單向張開，不會倒回去）
//       其他三指劇烈晃動（others > othersMoving）：正向證據 × othersDiscount（手指互相牽動）
//       ——實測（2026-11-29）真放開時其他三指也在動（0.3–4.7），和假放開（2.6–3.6）重疊，分不開；
//       所以門檻放在 5，只擋極端晃動。擋假放開主要靠「快速往回收」。
//   手掌離鏡頭近時，張開也只在 0.4 上下抖；舊規則「連續 releaseMs 都 > exit」一抖就歸零，永遠放不掉
//   （使用者回報，截圖量得比例約 0.41）。研究與依據見 docs/research/fsm-gesture-literature.md。
//   open / pinched ──握拳──▶ fistPending ──持續 fistMs──▶ fist ──不握拳──▶ fistExitPending ──持續 fistExitMs──▶ open
//   任何狀態 ──偵測不到──▶ lost（凍結原狀態）──graceMs 內回來──▶ 原狀態；超過 ──▶ gone
//            （從畫面邊緣出去的手，也就是消失前在 paused 或有點接近邊緣，等 edgeGraceMs）
//   任何狀態 ──手有一部分在鏡頭外（atEdge）──▶ paused（凍結原狀態、不送事件、沒有時間上限）
//            ──手完整回到畫面內──▶ 原狀態，並用這一幀的輸入繼續
//   （手一半在鏡頭外時，關鍵點位置不可信，會被誤判成放開或握拳：使用者回報）
//   捏住中 ──食指彎進掌心（indexCurled）或握拳──▶ 維持 pinched（keyGrip：不累積放開證據、不進握拳）
//   （拖久了食指會彎下去、改用拇指壓著食指側邊夾：食指尖離開拇指尖，比例升到 0.4、四指都彎，
//    舊規則判成握拳把弦放掉。實測 recordings/drag-drop.json：這種情況食指 3D 伸直比例 0.74–0.88，
//    真放開時食指一定伸直張開 1.22–1.35，分得開。使用者回報：拖到一半會掉）
export class HandFSM {
  // loosenAt：捏住時比例超過這個值，代表手指開始張開（放開途中），位置要凍結
  constructor({ enter = 0.18, exit = 0.4, holdMs = 60, releaseMs = 50, fistMs = 120, fistExitMs = 100, graceMs = 250, edgeGraceMs = 3000, loosenAt = 0.26, releaseSlowMs = 600,
    alpha = 0.01, beta = 0.05, closingRate = 3, othersMoving = 5, othersDiscount = 0.4 } = {}) {
    Object.assign(this, { enter, exit, holdMs, releaseMs, fistMs, fistExitMs, graceMs, edgeGraceMs, loosenAt, releaseSlowMs, closingRate, othersMoving, othersDiscount });
    this.threshold = Math.log((1 - beta) / alpha); // A：約 4.55（α 1%、β 5%）
    this.evidence = 0;      // 放開證據 S（對數概似比的累積）
    this.evidenceT = 0;     // 上次累積的時間
    this.lastRelease = null; // { at：證據開始累積的時間, latency：確認花了多久 }——放開時間回推用
    this.state = 'open';
    this.since = 0;          // 進入 pending 狀態的時間
    this.fistFrom = null;    // fistPending 是從哪個狀態進來的（取消時回去）
    this.lostFrom = null;    // lost 之前的狀態
    this.pausedFrom = null;  // paused 之前的狀態
    this.lostSince = 0;
    this.ratio = Infinity;
    this.keyGrip = false;
  }

  // 目前（或 lost 前）的有效狀態
  get effective() {
    let s = this.state === 'lost' ? this.lostFrom : this.state;
    if (s === 'paused') s = this.pausedFrom;
    return s;
  }

  get pinching() {
    const s = this.effective;
    if (s === 'fistPending') return this.fistFrom === 'pinched' || this.fistFrom === 'releasePending';
    return s === 'pinched' || s === 'releasePending';
  }

  // 緊緊捏住：捏合點可以拿來拖曳。手指張開時拇指尖、食指尖往不同方向分開，
  // 中點會偏移，放開那一下弦就被拖歪（使用者回報誤判），所以鬆開中不算
  // keyGrip（食指彎著夾）時比例很大但手是握緊的，照樣可以拖
  get firm() {
    return this.effective === 'pinched' && (this.ratio <= this.loosenAt || this.keyGrip);
  }

  get fist() {
    const s = this.effective;
    return s === 'fist' || s === 'fistExitPending';
  }

  // 只有張開的手能撥弦（快要捏、捏住、握拳都不行）
  // 「快要握拳」也可以撥：只是過渡狀態，快速劃過弦時手指會短暫收起來被看成握拳（實測），擋掉的話劃過的那一下就沒了。
  // 只限從張開轉過去的；從捏住轉過去的（fistFrom = pinched）不行
  get canPluck() {
    return this.state === 'open' || (this.state === 'fistPending' && this.fistFrom === 'open');
  }

  // 畫面上出現第三隻手時，看不到的那隻立刻視為離開
  forceGone() {
    if (this.state === 'gone') return [];
    this.state = 'gone';
    return ['gone'];
  }

  // others：中指、無名指、小指指尖相對手掌的移動速度（手掌長度／秒），沒有提供就當作沒動
  // nearEdge：手的任何一個點接近畫面邊緣（不只指尖）。消失前若是這樣，也算從邊緣出去，給 edgeGraceMs。
  // 實測：拉弦時手往外移，最先出界的常是小指那一側；指尖還沒碰到邊緣、還沒暫停，整隻手就偵測不到了，
  // 0.25 秒後被當成離開，拉弦被取消、弦不見（使用者回報：左手移出去弦不見，右手的指尖先碰到邊緣所以沒事）
  update({ visible, ratio, fist, t, atEdge = false, nearEdge = false, others = 0, indexCurled = false }) {
    const ev = [];
    if (this.state === 'gone') return ev;

    if (!visible) {
      if (this.state !== 'lost') {
        this.lostFrom = this.state;
        this.lostSince = t;
        this.state = 'lost';
        ev.push('lost');
      } else if (t - this.lostSince > (this.lostFrom === 'paused' || this.nearEdge ? this.edgeGraceMs : this.graceMs)) {
        // 從畫面邊緣出去的手（消失前在暫停中）等比較久：手掌大半出了鏡頭時 MediaPipe 會整隻手偵測不到，
        // 0.25 秒就算離開的話，移回來時捏住已經被取消（實測 recordings/edge-test.json）。
        // 曾設 1.5 秒：重測時有兩次移出去 2.1–2.2 秒才回來（edge-test-2.json），改成 3 秒
        this.state = 'gone';
        ev.push('gone');
      }
      return ev;
    }
    if (this.state === 'lost') {
      this.state = this.lostFrom;
      this.evidenceT = t; // 看不到的那段時間不算放開證據
      ev.push('found');
    }
    this.nearEdge = nearEdge;
    // 手有一部分在鏡頭外：暫停，原狀態凍結（不讀這一幀的比例與握拳）
    if (atEdge) {
      if (this.state !== 'paused') {
        this.pausedFrom = this.state;
        this.state = 'paused';
        ev.push('paused');
      }
      return ev;
    }
    if (this.state === 'paused') {
      this.state = this.pausedFrom;
      this.evidenceT = t; // 暫停的那段時間不算放開證據
      ev.push('resumed');
    }
    const prevRatio = this.ratio;
    const prevT = this.ratioT ?? t;
    this.ratio = ratio;
    this.ratioT = t;

    // 拿著弦時食指彎進掌心：還算拿著（見檔頭 keyGrip）。握拳與放開都不看，等食指伸直再照常判斷
    const holding = this.state === 'pinched' || this.state === 'releasePending';
    // 握拳訊號也算：實測食指伸直比例 0.96–1.04、比例又回到 0.1（改回指尖捏）時握拳訊號仍亮著；
    // 拿著弦時出現的「握拳」都是這種夾法，所以拿著弦時不會因為握拳取消（要清空得先放開弦）
    this.keyGrip = holding && (indexCurled || fist);
    if (this.keyGrip) {
      this.state = 'pinched';
      this.evidence = 0;
      return ev;
    }

    // 握拳優先
    if (fist) {
      if (this.state === 'fist') return ev;
      if (this.state === 'fistExitPending') { this.state = 'fist'; return ev; } // 只是閃一下
      if (this.state !== 'fistPending') {
        this.fistFrom = this.state === 'pinchPending' ? 'open' : this.state;
        this.state = 'fistPending';
        this.since = t;
      }
      if (t - this.since >= this.fistMs) {
        if (this.fistFrom === 'pinched' || this.fistFrom === 'releasePending') ev.push('pinchCancel');
        this.state = 'fist';
        ev.push('fistStart');
      }
      return ev;
    }
    // 放開拳頭也要持續一小段時間（實測握拳時偶爾會有單幀判不到，不能因此取消清空）
    if (this.state === 'fist') {
      this.state = 'fistExitPending';
      this.since = t;
    }
    if (this.state === 'fistExitPending') {
      if (t - this.since < this.fistExitMs) return ev;
      this.state = 'open';
      ev.push('fistEnd');
    } else if (this.state === 'fistPending') {
      this.state = this.fistFrom; // 只是閃一下，回原狀態
    }

    // 捏合（每幀最多推進兩步，讓 0ms 的設定也能立即生效）
    for (let i = 0; i < 2; i++) {
      const before = this.state;
      switch (this.state) {
        case 'open':
          if (ratio < this.enter) { this.state = 'pinchPending'; this.since = t; }
          break;
        case 'pinchPending':
          if (ratio >= this.enter) this.state = 'open';
          else if (t - this.since >= this.holdMs) { this.state = 'pinched'; ev.push('pinchStart'); }
          break;
        case 'pinched':
          if (ratio > this.loosenAt) { this.state = 'releasePending'; this.since = t; this.evidence = 0; this.evidenceT = t; }
          break;
        case 'releasePending': {
          if (ratio <= this.loosenAt) { this.state = 'pinched'; this.evidence = 0; break; }
          const dt = t - this.evidenceT;
          this.evidenceT = t;
          if (dt <= 0) {
            if (ratio > this.exit && this.releaseMs <= 0) this.evidence = Infinity; // 0ms 設定：立即
          } else {
            const A = this.threshold;
            const velocity = Number.isFinite(prevRatio) && t > prevT ? ((ratio - prevRatio) / (t - prevT)) * 1000 : 0;
            let rate;
            if (velocity < -this.closingRate) rate = -A / Math.max(this.releaseMs, 1);
            else {
              rate = ratio > this.exit ? (this.releaseMs > 0 ? A / this.releaseMs : Infinity) : A / this.releaseSlowMs;
              if (others > this.othersMoving) rate *= this.othersDiscount;
            }
            this.evidence = Math.max(0, this.evidence + rate * dt);
          }
          if (this.evidence >= this.threshold) {
            this.lastRelease = { at: this.since, latency: t - this.since };
            this.state = 'open';
            this.evidence = 0;
            ev.push('pinchEnd');
          }
          break;
        }
      }
      if (this.state === before) break;
    }
    return ev;
  }
}

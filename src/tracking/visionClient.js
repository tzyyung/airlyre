// 主執行緒這一側：把鏡頭畫面送到背景執行緒（vision.worker.js），收回手部、人像遮罩、臉部關鍵點。
// - 兩個背景執行緒同時跑：手部一個、人像分割＋臉部一個。實測放在同一個時，平均每張約 38ms，
//   超過鏡頭的 33ms，手部只剩約 22 筆／秒
// - 每個背景執行緒一次只處理一張；還在算就跳過新畫面，不排隊（排隊會讓延遲越積越多）
// - 看門狗：一張畫面超過 STALL_MS 沒回來就放棄它。推論停擺時畫面照樣在畫、數字照樣在跳，
//   從外面完全看不出來（watermelon 專案踩過），所以要能偵測、也要統計「推論每秒更新幾次」
// - 背景執行緒起不來時，退回在主執行緒跑（舊的 HandTracker／BodyTracker）
import { HandTracker } from './tracker.js';
import { BodyTracker } from './bodyTracker.js';

const SMALL_W = 320;
const SMALL_H = 180;
const STALL_MS = 1500;

// 一個背景執行緒：一次一張、看門狗、初始化等待
class Lane {
  constructor(name, onMessage) {
    this.name = name;
    this.worker = new Worker(new URL('./vision.worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'done' && this.inflight?.id === msg.id) this.inflight = null;
      if (msg.type === 'ready' || msg.type === 'bodyReady') this.pending?.resolve(msg);
      if (msg.type === 'error') {
        console.error(`vision worker (${name}) error:`, msg.message);
        this.pending?.reject(new Error(msg.message));
        this.inflight = null;
      }
      onMessage(msg);
    };
    this.inflight = null;
    this.nextId = 1;
    this.stalls = 0;
  }

  call(type) {
    const done = new Promise((resolve, reject) => { this.pending = { resolve, reject }; });
    this.worker.postMessage({ type });
    return done;
  }

  get busy() {
    if (!this.inflight) return false;
    if (performance.now() - this.inflight.since > STALL_MS) {
      console.warn(`vision worker (${this.name}) stalled; dropping frame`, this.inflight.id);
      this.stalls++;
      this.inflight = null;
      return false;
    }
    return true;
  }

  // 送一張畫面（轉成 ImageBitmap、轉移所有權；背景用完會 close）
  send(type, video, ts, extra = {}) {
    if (this.busy) return false;
    const id = this.nextId++;
    this.inflight = { id, since: performance.now() };
    createImageBitmap(video).then(
      (bitmap) => this.worker.postMessage({ type, id, ts, bitmap, ...extra }, [bitmap]),
      (err) => { console.warn('createImageBitmap failed', err); this.inflight = null; },
    );
    return true;
  }

  terminate() {
    this.worker.terminate();
  }
}

export class VisionClient {
  constructor() {
    this.onHands = null;      // (hands, ts) => void
    this.delegate = null;
    this.inferenceMs = 0;
    this.mode = null;         // 'worker' | 'main'
    this.resultTimes = [];    // 最近一秒內收到手部結果的時間（算推論更新率）
    // 給畫面用的人像資料（介面與 BodyTracker 相同）
    this.body = {
      ready: false, hasMask: false, face: null, ms: 0,
      timing: null,  // 人像各段時間（ms）：{ seg, face }
      maskVersion: 0, // 遮罩每更新一次加一（用遮罩算東西的地方，遮罩沒變就不用重算）
      maskCanvas: new OffscreenCanvas(SMALL_W, SMALL_H),
    };
    this.maskCtx = this.body.maskCanvas.getContext('2d');
    this.bodyLoading = null;
  }

  // 推論每秒更新幾次（個位數就是推論停了，其他數字都會騙人）
  get rate() {
    const now = performance.now();
    this.resultTimes = this.resultTimes.filter((t) => now - t < 1000);
    return this.resultTimes.length;
  }

  get stalls() {
    return (this.handLane?.stalls ?? 0) + (this.bodyLane?.stalls ?? 0);
  }

  // 手部的背景執行緒還在算上一張
  get busy() {
    return this.mode === 'worker' && this.handLane.busy;
  }

  init() {
    this.initLoading ??= this.#init();
    return this.initLoading;
  }

  async #init() {
    try {
      this.handLane = new Lane('hands', (msg) => this.#onMessage(msg));
      const { delegate } = await this.handLane.call('initHands');
      this.delegate = delegate;
      this.mode = 'worker';
    } catch (err) {
      console.warn('vision worker unavailable, running on main thread', err);
      this.handLane?.terminate();
      this.handLane = null;
      this.local = new HandTracker();
      await this.local.init();
      this.delegate = this.local.delegate;
      this.mode = 'main';
    }
  }

  initBody() {
    this.bodyLoading ??= (async () => {
      // 先等手部初始化完成，才知道要走背景執行緒還是主執行緒。
      // 曾經在頁面還沒準備好時切換畫面模式：這裡誤判成主執行緒，之後 request 卻走背景執行緒、找不到人像的執行緒而出錯
      await this.init();
      if (this.mode === 'worker') {
        this.bodyLane = new Lane('body', (msg) => this.#onMessage(msg));
        await this.bodyLane.call('initBody');
      } else {
        this.localBody = new BodyTracker();
        await this.localBody.init();
      }
      this.body.ready = true;
    })();
    return this.bodyLoading;
  }

  // 送一張畫面給手部；wantBody 時也送給人像（它還在忙就跳過，不影響手部）
  request(video, ts, { wantBody, wantFace, wantMask = true }) {
    if (this.mode === 'main') return this.#requestLocal(video, ts, wantBody, wantFace);
    if (this.mode !== 'worker') return false;
    const sent = this.handLane.send('hands', video, ts);
    if (wantBody && this.body.ready && this.bodyLane) this.bodyLane.send('body', video, ts, { wantFace, wantMask });
    return sent;
  }

  #requestLocal(video, ts, wantBody, wantFace) {
    const hands = this.local.detect(video, ts);
    this.inferenceMs = this.local.inferenceMs;
    this.resultTimes.push(performance.now());
    if (wantBody && this.localBody?.ready) {
      this.localBody.update(video, ts, wantFace);
      this.body.hasMask = this.localBody.hasMask;
      this.body.maskCanvas = this.localBody.maskCanvas;
      this.body.maskVersion++;
      this.body.face = wantFace ? this.localBody.face : null;
      this.body.ms = this.localBody.ms;
    }
    this.onHands?.(hands, ts);
    return true;
  }

  #onMessage(msg) {
    if (msg.type === 'hands') {
      this.inferenceMs = msg.ms;
      this.resultTimes.push(performance.now());
      this.onHands?.(msg.hands, msg.ts);
    } else if (msg.type === 'body') {
      this.body.ms = msg.ms;
      this.body.timing = msg.timing ?? null;
      if (msg.mask) {
        this.maskCtx.putImageData(new ImageData(msg.mask, SMALL_W, SMALL_H), 0, 0);
        this.body.hasMask = true;
        this.body.maskVersion++;
      }
      // 偵測不到臉的幀沿用最後的結果（玩偶頭停在原地繼續蓋著）；all：這一幀偵測到的每一張臉
      if (msg.faces) this.body.face = { landmarks: msg.faces[0], all: msg.faces, t: msg.ts };
    }
  }

  // 不需要臉時清掉（和 BodyTracker 的行為相同：不是玩偶模式就沒有臉）
  clearFace() {
    this.body.face = null;
  }
}

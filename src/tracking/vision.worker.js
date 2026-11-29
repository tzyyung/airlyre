// 背景執行緒：手部追蹤、人像分割、臉部關鍵點全部在這裡跑，主執行緒只負責畫面與狀態機。
// MediaPipe 的 detectForVideo 是同步呼叫：放在主執行緒時，玩偶模式加兩隻手實測只剩約 40fps、四成畫面幀偏慢。
//
// 依官方範例（google-ai-edge/mediapipe-samples-web @6066349，src/workers/hand-landmarker.worker.ts）：
// 模組型 Worker + forVisionTasks(路徑, true) + vision_wasm_module_internal.js；
// 主執行緒送 ImageBitmap（轉移所有權），這裡用完一定要 close()，否則記憶體會一直漲。
// 舊版在模組型 Worker 裡會因 importScripts 失敗（mediapipe #5257），1.2.3 已改成失敗時用 import()。
import { FilesetResolver, HandLandmarker, ImageSegmenter, FaceLandmarker } from '@mediapipe/tasks-vision';
import { maskToRGBA } from '../core/view.js';

const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const SEGMENTER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SMALL_W = 320;
const SMALL_H = 180;
const SILHOUETTE_RGB = [148, 163, 220];
const MAX_FACES = 5; // 和 aidaface（同樣用 FaceLandmarker、VIDEO 模式）一樣最多 5 張

let fileset = null;
let hands = null;
let handDelegate = null;
let segmenter = null;
let face = null;
let bodyLoading = null;
const lastTs = { hands: -1, seg: -1, face: -1 };
const small = new OffscreenCanvas(SMALL_W, SMALL_H);
const smallCtx = small.getContext('2d');

async function getFileset() {
  if (!fileset) {
    fileset = await FilesetResolver.forVisionTasks(WASM_BASE, /* useEsmModule= */ true);
    fileset.wasmLoaderPath = `${WASM_BASE}/vision_wasm_module_internal.js`;
    fileset.wasmBinaryPath = `${WASM_BASE}/vision_wasm_module_internal.wasm`;
  }
  return fileset;
}

// GPU 失敗（有使用者回報凍結或初始化失敗，mediapipe #5718）就退回 CPU
async function create(Task, path, extra) {
  const fs = await getFileset();
  // 每建立一個任務，套件會載入 wasm 載入程式取得 self.ModuleFactory，用完就清掉。
  // 模組型 Worker 裡第二次載入走 import()，同一個網址的模組被快取、不會再執行，ModuleFactory 就不會重設，
  // 第二個任務會失敗（實測：「ModuleFactory not set.」）。官方範例每個 Worker 只放一個任務所以沒碰到；
  // 它取 ModuleFactory 的方式是 import(載入程式).default，這裡照做，把它放回去
  if (!self.ModuleFactory) self.ModuleFactory = (await import(/* @vite-ignore */ fs.wasmLoaderPath)).default;
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: path, delegate }, runningMode: 'VIDEO', ...extra });
  try {
    return { task: await Task.createFromOptions(fs, opts('GPU')), delegate: 'GPU' };
  } catch (err) {
    console.warn('GPU delegate failed in worker, falling back to CPU', err);
    return { task: await Task.createFromOptions(fs, opts('CPU')), delegate: 'CPU' };
  }
}

// 每個任務的時間戳記必須嚴格遞增
function stamp(name, ts) {
  if (ts <= lastTs[name]) ts = lastTs[name] + 1;
  lastTs[name] = ts;
  return ts;
}

async function initHands() {
  const r = await create(HandLandmarker, HAND_MODEL, {
    numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  hands = r.task;
  handDelegate = r.delegate;
}

function initBody() {
  bodyLoading ??= (async () => {
    segmenter = (await create(ImageSegmenter, SEGMENTER_MODEL, { outputConfidenceMasks: true, outputCategoryMask: false })).task;
    // 每張偵測到的臉都蓋上小熊（曾經只偵測 1 張，第二個人入鏡時臉沒被蓋住）
    face = (await create(FaceLandmarker, FACE_MODEL, { numFaces: MAX_FACES })).task;
  })();
  return bodyLoading;
}

function detectHands(bitmap, ts) {
  const t0 = performance.now();
  const res = hands.detectForVideo(bitmap, stamp('hands', ts));
  const labels = res.handedness ?? res.handednesses ?? [];
  return {
    ms: performance.now() - t0,
    hands: res.landmarks.map((landmarks, i) => ({
      label: labels[i]?.[0]?.categoryName ?? `hand${i}`,
      score: labels[i]?.[0]?.score ?? 0,
      landmarks,
      worldLandmarks: res.worldLandmarks?.[i] ?? null,
    })),
  };
}

// 人像分割在縮小到 320×180 的畫面上跑（遮罩讀回 CPU 的成本跟像素數成正比）；臉用原始解析度（遠一點的臉縮小後偵測不到）
// wantMask：風景模式只要臉的位置，不做人像分割（省 GPU 給手部追蹤）
function detectBody(bitmap, ts, wantFace, wantMask = true) {
  const t0 = performance.now();
  let mask = null;
  if (wantMask) smallCtx.drawImage(bitmap, 0, 0, SMALL_W, SMALL_H);
  if (wantMask) segmenter.segmentForVideo(small, stamp('seg', ts), (result) => {
    const masks = result.confidenceMasks;
    if (!masks?.length) return;
    const person = masks.length > 1 ? masks[1] : masks[0];
    mask = new Uint8ClampedArray(SMALL_W * SMALL_H * 4);
    maskToRGBA(person.getAsFloat32Array(), SILHOUETTE_RGB, mask);
  });
  const t1 = performance.now();
  const all = wantFace ? face.detectForVideo(bitmap, stamp('face', ts)).faceLandmarks ?? [] : [];
  const t2 = performance.now();
  // 各段時間（除錯）。曾試過加姿態模型找臉沒被偵測到的人：每次多 26ms，低頭的人照樣抓不到，已拿掉
  const timing = { seg: t1 - t0, face: t2 - t1 };
  return { mask, faces: all.length ? all : null, timing, ms: t2 - t0 };
}

// 同一份程式開成兩個背景執行緒：一個只做手部、一個只做人像分割＋臉部，兩邊同時跑。
// 實測放在同一個執行緒時，兩隻手 29ms ＋ 人像 19ms（隔幀）平均約 38ms／張，超過鏡頭的 33ms，手部只剩約 22 筆／秒
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'initHands') {
      await initHands();
      self.postMessage({ type: 'ready', delegate: handDelegate });
    } else if (data.type === 'initBody') {
      await initBody();
      self.postMessage({ type: 'bodyReady' });
    } else if (data.type === 'hands') {
      const { bitmap, ts, id } = data;
      try {
        self.postMessage({ type: 'hands', id, ts, ...detectHands(bitmap, ts) });
      } finally {
        bitmap.close();
        self.postMessage({ type: 'done', id });
      }
    } else if (data.type === 'body') {
      const { bitmap, ts, wantFace, wantMask, id } = data;
      try {
        const b = detectBody(bitmap, ts, wantFace, wantMask);
        self.postMessage({ type: 'body', id, ts, ...b }, b.mask ? [b.mask.buffer] : []);
      } finally {
        bitmap.close();
        self.postMessage({ type: 'done', id });
      }
    }
  } catch (err) {
    self.postMessage({ type: 'error', message: String(err?.message ?? err) });
  }
};

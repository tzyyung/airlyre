import { FilesetResolver, ImageSegmenter, FaceLandmarker } from '@mediapipe/tasks-vision';
import { maskToRGBA } from '../core/view.js';

// 人像追蹤（剪影、玩偶模式用）：人像分割 → 剪影遮罩；臉部關鍵點 → 玩偶頭的位置。
// 臉部用 FaceLandmarker（478 點，官方用途包含虛擬面具），不用 FaceDetector（只有框和 6 點，不夠貼合）
// 都在縮小到 320×180 的畫面上跑：遮罩從 GPU 讀回 CPU 的成本跟像素數成正比（MPMask 文件）。
const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const SEGMENTER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite';
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SMALL_W = 320;
const SMALL_H = 180;
const SILHOUETTE_RGB = [148, 163, 220];

export class BodyTracker {
  constructor() {
    this.small = new OffscreenCanvas(SMALL_W, SMALL_H);
    this.smallCtx = this.small.getContext('2d', { willReadFrequently: false });
    // 剪影遮罩畫在這張小畫布上，主畫面再放大、模糊成柔邊
    this.maskCanvas = new OffscreenCanvas(SMALL_W, SMALL_H);
    this.maskCtx = this.maskCanvas.getContext('2d');
    this.maskImage = this.maskCtx.createImageData(SMALL_W, SMALL_H);
    this.hasMask = false;
    this.face = null;
    this.lastTs = -1;
    this.loading = null;
  }

  // 只在需要時載入；重複呼叫回傳同一個 promise
  init() {
    this.loading ??= (async () => {
      const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
      const make = async (Task, path, extra) => {
        try {
          return await Task.createFromOptions(fileset, { baseOptions: { modelAssetPath: path, delegate: 'GPU' }, runningMode: 'VIDEO', ...extra });
        } catch (err) {
          console.warn('GPU delegate failed, falling back to CPU', err);
          return Task.createFromOptions(fileset, { baseOptions: { modelAssetPath: path, delegate: 'CPU' }, runningMode: 'VIDEO', ...extra });
        }
      };
      this.segmenter = await make(ImageSegmenter, SEGMENTER_MODEL, { outputConfidenceMasks: true, outputCategoryMask: false });
      // 最多 3 張臉，每張都蓋上小熊（和背景執行緒版一致）
      this.faceLandmarker = await make(FaceLandmarker, FACE_MODEL, { numFaces: 5 });
      this.ready = true;
    })();
    return this.loading;
  }

  // wantFace：玩偶模式才需要臉的位置
  update(video, ts, wantFace) {
    if (!this.ready) return;
    const t0 = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    this.smallCtx.drawImage(video, 0, 0, SMALL_W, SMALL_H);

    // callback 版本：遮罩只在 callback 內有效，在這裡就讀完，避免額外複製
    this.segmenter.segmentForVideo(this.small, ts, (result) => {
      const masks = result.confidenceMasks;
      if (!masks?.length) return;
      // 有兩張時第二張是「人」，只有一張時就是「人」
      const person = masks.length > 1 ? masks[1] : masks[0];
      maskToRGBA(person.getAsFloat32Array(), SILHOUETTE_RGB, this.maskImage.data);
      this.maskCtx.putImageData(this.maskImage, 0, 0);
      this.hasMask = true;
    });

    if (wantFace) {
      // 用原始解析度：縮小到 320×180 時，一公尺外的臉只剩幾十像素，常常偵測不到
      const all = this.faceLandmarker.detectForVideo(video, ts).faceLandmarks ?? [];
      const lm = all[0];
      // 478 個關鍵點（0–1 正規化）；偵測不到的幀就沿用最後的結果（玩偶頭停在原地繼續蓋著）
      if (lm?.length) this.face = { landmarks: lm, all, t: ts };
    } else {
      this.face = null;
    }
    this.ms = performance.now() - t0; // 除錯：人像分割＋臉部關鍵點每幀花的時間
  }
}

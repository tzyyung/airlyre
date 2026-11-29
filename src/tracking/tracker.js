import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// 版本與 package.json 釘在同一版；不用 @latest，避免 wasm 與 JS 版本不一致
const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTracker {
  async init() {
    const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    // GPU 有使用者回報凍結或初始化失敗（mediapipe #5718），失敗就退回 CPU
    try {
      this.landmarker = await HandLandmarker.createFromOptions(fileset, options('GPU'));
      this.delegate = 'GPU';
    } catch (err) {
      console.warn('GPU delegate failed, falling back to CPU', err);
      this.landmarker = await HandLandmarker.createFromOptions(fileset, options('CPU'));
      this.delegate = 'CPU';
    }
    this.lastTs = -1;
  }

  // detectForVideo 是同步呼叫，會佔用主執行緒；timestamp 必須嚴格遞增
  detect(video, ts) {
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    const t0 = performance.now();
    const res = this.landmarker.detectForVideo(video, ts);
    this.inferenceMs = performance.now() - t0;
    const labels = res.handedness ?? res.handednesses ?? [];
    return res.landmarks.map((landmarks, i) => ({
      label: labels[i]?.[0]?.categoryName ?? `hand${i}`,
      score: labels[i]?.[0]?.score ?? 0,
      landmarks,
      // 以手為中心、單位公尺的 3D 座標：不受手的朝向影響，用來判斷手勢形狀
      worldLandmarks: res.worldLandmarks?.[i] ?? null,
    }));
  }
}

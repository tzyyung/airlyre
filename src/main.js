import './style.css';
import { PointFilter } from './core/oneEuro.js';
import { distance, segmentIntersection } from './core/geometry.js';
import { lengthToFrequency, quantizeToScale, noteName, midiToFreq, usesFlats, pitchClassName } from './core/pitch.js';
import { pianoKeyboardNotes, keyUnderTip, crossesKey, PIANO_DEGREES, FINGER_NAMES, FINGER_SHORT, HAND_NAMES, homeOfKey } from './core/piano.js';
import { TWO_TIGERS } from './core/songs.js';
import { SongPractice } from './core/songPractice.js';
import { keySignature, staffStep, stemUp, ledgerSteps, SHARP_STEPS, FLAT_STEPS } from './core/staff.js';
import { songNotes } from './core/songs.js';
import { SCALES, ROOTS, TIMBRES, normalizeSettings, rootFrequency, PUPPET_SIZES, TEMPOS, PIANO_TEMPOS } from './core/settings.js';
// 畫面上的音名照目前的調號寫（F 大調寫 B♭、不寫 A#；使用者：「用成學音樂的」）
const nameOf = (midi) => noteName(midi, { flats: usesFlats(settings.scale, settings.root) });
import { pinchPoint, showsGrabHint } from './core/pinch.js';
import { handReading } from './core/handSignals.js';
import { Plucker } from './core/plucker.js';
import { FINGERS, fingerRatio, fingerRatio3D, FINGER_3D, relativeTipSpeed, FLICK_SPEED } from './core/fingers.js';
import { pickTarget, applyDrag, isOffscreen } from './core/editor.js';
import { coverMapper } from './core/viewport.js';
import { pluckVisuals } from './core/fx.js';
import { isFist, fistMetrics } from './core/gesture.js';
import { IncidentLog, isUnexpectedMiss, isDroppedHold } from './core/incidents.js';
import { assignHands } from './core/handAssign.js';
import { AppFSM } from './core/fsm/appFsm.js';
import { HandFSM } from './core/fsm/handFsm.js';
import { FingerFSM } from './core/fsm/fingerFsm.js';
import { ActionFSM } from './core/fsm/actionFsm.js';
import { StringStore, finishedStrings } from './core/fsm/stringFsm.js';
import { StringSynth } from './audio/synth.js';
import { VisionClient } from './tracking/visionClient.js';
import { VIEWS, drawsCameraImage, PoseSmoother, puppetFacesToDraw } from './core/view.js';
import { drawScenery } from './core/scenery.js';
import { gauge, lineWidthFor, brightnessFactor, sustainFactor } from './core/stringGauge.js';
import { quantize, clicksBetween, slotSec, LoopRecorder, SLOTS_PER_BEAT, SLOTS_PER_BAR } from './core/beat.js';
import { fitPuppet, FACE_POINTS } from './core/puppetFit.js';
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { Calibration, PINCH_TEST_STEPS, FINGER_TEST_STEPS, PIANO_TEST_STEPS, PIANO_HAND, PIANO_THUMB, PIANO_KEYS, pianoKeyOf } from './dev/calibration.js';
import { KeyPressDetector, FIVE_TIPS } from './core/keyPress.js';
import { poseSvg } from './dev/poseIcon.js';
import { SceneFSM } from './core/fsm/sceneFsm.js';
import { LessonFSM } from './core/fsm/lessonFsm.js';
import { DwellButton } from './core/dwell.js';
import { pitchMatch } from './core/lessons/pitchMatch.js';
import { higherLower } from './core/lessons/higherLower.js';
import { hideSeek } from './core/lessons/hideSeek.js';
import { detective } from './core/lessons/detective.js';
import { rhythmEcho } from './core/lessons/rhythmEcho.js';
import { beatTap, COUNT_IN_BEATS, PHRASE_BEATS, LEAD_MS } from './core/lessons/beatTap.js';
import { calibrateOffset } from './core/beatTap.js';
import { timeToX, tapMarks } from './core/timeline.js';
import { rhythmToNotation } from './core/notation.js';
import { LEVELS, REGIONS, starsFor, normalizeProgress, isUnlocked, recordStars } from './core/adventure.js';
import { menuStrings } from './core/menu.js';
import { stretchChoice } from './core/choice.js';

// ---- 參數（M1 調手感用；距離與速度以畫面寬度 W 為單位） ----
const CONFIG = {
  maxRatio: 4,           // 兩個八度（最長的弦 = 第三八度的主音）
  longestFrac: 0.75,     // 畫面寬度的 75% 對應最低音
  minLengthFrac: 0.08,   // 短於畫面寬度 8% 的弦不建立（拖短到這以下就刪除）
  maxStrings: 8,
  // 手的姿勢（HandFSM）：捏合比例 = 拇指尖到食指尖距離 ÷ 手掌長度
  // 0.30 才算捏住時，手指只是靠近就成立；放開門檻 0.28 時，手臂張開手掌傾斜就被判放開（都是使用者回報）
  // releaseMs 曾設 50：捏住時動其他三指，模型以為食指移開，比例會短暫超過 0.4（實測 66–145ms），
  // 被誤判成放開（使用者回報）。真正放開會一直維持張開，所以要持續 200ms 才算
  // fistMs 300：快速劃過弦時手指會短暫收起來、被看成握拳約 0.1 秒（實測），0.12 秒就成立會擋掉撥弦；
  // 握拳清空本來就要兩手握滿 0.8 秒，拉長不影響清空。重播：劃過時誤判成握拳 3 → 1 次，真的握拳照樣判到
  hand: { enter: 0.18, exit: 0.4, holdMs: 60, releaseMs: 200, fistMs: 300, fistExitMs: 100, graceMs: 250 },
  // 手指（FingerFSM）：指尖到手腕 ÷ 第二指節到手腕
  finger: { extendAt: 1.2, curlAt: 1.05, extendMs: 50 },
  clearHoldMs: 800,
  // 雙手捏合點要在畫面寬 12% 內才開始拉弦（先靠近再拉開，使用者要求）。
  // 實測（recordings/many-strings-fail.json）成功 57–156px，失敗 180–232px（門檻 173px）；
  // 曾放寬到 18%，使用者選擇維持 12%、自己把兩手靠近一點再捏
  buildStartFrac: 0.12,
  handMatchDist: 0.35,   // 前後幀手腕距離在畫面寬 35% 內視為同一隻手
  // 捏合點要穩（建弦、拖弦），指尖要快（撥弦），兩者濾波參數不同；座標單位為像素
  pinchFilter: { minCutoff: 1.2, beta: 0.01 },
  tipFilter: { minCutoff: 3, beta: 0.05 },
  grabRadius: { end: 0.035, body: 0.025 },
  deleteMargin: 0.03,
  // 參考 PlayTheNote Air Harp：四指都能撥、沒有最低速度、力度下限 0.3
  pluck: {
    cooldownMs: 80, maxGapMs: 200, maxJump: 0.4, fullSpeed: 1.0,
    minSpeed: 0.05, minVelocity: 0.35, rearmDistance: 0.012, endMargin: 0.04,
  },
};

const HAND_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const STRING_COLORS = ['#7dd3fc', '#a5b4fc', '#f0abfc', '#fda4af', '#fcd34d', '#86efac', '#5eead4', '#c4b5fd'];

// ---- DOM ----
const canvas = document.getElementById('stage');
const ctx2d = canvas.getContext('2d');
const video = document.getElementById('cam');
const intro = document.getElementById('intro');
const titleHint = document.getElementById('title-hint');
const soundHint = document.getElementById('sound-hint');
const startBtn = document.getElementById('start');
const notice = document.getElementById('notice');
const clearBtn = document.getElementById('clear');
const hud = document.getElementById('hud');
const controls = document.getElementById('controls');
const scaleSel = document.getElementById('scale');
const rootSel = document.getElementById('root');
const timbreSel = document.getElementById('timbre');
const viewSel = document.getElementById('view');
const puppetSizeSel = document.getElementById('puppet-size');
const puppetSizeLabel = document.getElementById('puppet-size-label');
const tempoSel = document.getElementById('tempo');
const tempoLabel = document.getElementById('tempo-label');
const pianoTempoSel = document.getElementById('piano-tempo');
const pianoTempoLabel = document.getElementById('piano-tempo-label');
const menuBtn = document.getElementById('menu-btn');
const keysBtn = document.getElementById('keys-btn');
const panel = document.getElementById('panel');
const panelTitle = document.getElementById('panel-title');
const panelMsg = document.getElementById('panel-msg');
const panelSub = document.getElementById('panel-sub');
const guide = document.getElementById('guide');
const guideTitle = document.getElementById('guide-title');
const guideGoal = document.getElementById('guide-goal');
const guideHow = document.getElementById('guide-how');
const pop = document.getElementById('pop');
const calibEl = document.getElementById('calib');
const calibPose = document.getElementById('calib-pose');
const calibText = document.getElementById('calib-text');
const calibBar = document.getElementById('calib-bar');

let W = 0, H = 0;
let sceneReady = false; // 場景建立前 resize() 就會先跑一次
const plucker = new Plucker();
function resize() {
  const dpr = window.devicePixelRatio || 1;
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  const p = CONFIG.pluck;
  Object.assign(plucker, {
    cooldownMs: p.cooldownMs, maxGapMs: p.maxGapMs, minVelocity: p.minVelocity, endMargin: p.endMargin,
    maxJump: p.maxJump * W, fullSpeed: p.fullSpeed * W, minSpeed: p.minSpeed * W, rearmDistance: p.rearmDistance * W,
  });
  if (sceneReady) relayoutScene();
}
window.addEventListener('resize', resize);
resize();

// ---- 遊戲狀態：畫面跟著狀態走 ----
const app = new AppFSM((state) => {
  startBtn.disabled = state === 'loading';
  // 模型下載與初始化實測要好幾秒，不給回饋會以為按鈕沒反應
  startBtn.textContent = state === 'loading' ? '準備中…' : '開始';
  notice.hidden = state !== 'mouse';
  if (state === 'camera' || state === 'mouse') enterScene(scene.state);
  updateUi();
});

const playing = () => app.state === 'camera' || app.state === 'mouse';

// 畫面元件依「遊戲狀態 × 場景」顯示
function updateUi() {
  // 只會在初始化完成後（按下開始之後）被呼叫，scene 已經存在
  const scn = scene.state;
  // 開場：還沒開鏡頭（點開始）或已開鏡頭等手勢（title）
  intro.hidden = playing() && scn !== 'title';
  intro.classList.toggle('title', playing() && scn === 'title');
  titleHint.hidden = !(app.state === 'camera' && scn === 'title');
  clearBtn.hidden = !playing() || scn !== 'free';
  // 設定列：自由演奏與選擇模式都顯示（一開始就能換畫面模式）；音感冒險裡不顯示，關卡進行中換音階會影響答題
  controls.hidden = !playing() || (scn !== 'free' && scn !== 'menu' && scn !== 'piano'); // 空中鋼琴也能換調、音色
  scaleSel.closest('label').hidden = scn === 'piano'; // 空中鋼琴固定用大調（歌是大調寫的）
  menuBtn.hidden = !playing() || scn === 'menu' || scn === 'title';
  // 功能選單按鈕（用滑鼠點；手用的「選單」按鈕維持回到選擇模式）
  keysBtn.hidden = !playing() || scn === 'title';
  tempoLabel.hidden = scn !== 'free'; // 節拍只在自由演奏
  pianoTempoLabel.hidden = scn !== 'piano'; // 速度只在空中鋼琴
  panel.hidden = !playing() || scn === 'free' || scn === 'title' || scn === 'keyTest'; // 按鍵測試的說明在下方的校正框
}

// ---- 音階、調、音色（記在瀏覽器裡；讀不到或壞掉就用預設值） ----
const SETTINGS_KEY = 'air-strings.settings';
let settings = normalizeSettings(null);
try {
  settings = normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY)));
} catch {
  // 私密視窗、封鎖儲存等情況：用預設值
}

function fillSelect(sel, entries) {
  for (const [value, label] of entries) sel.add(new Option(label, value));
}
fillSelect(scaleSel, Object.entries(SCALES).map(([id, s]) => [id, s.name]));
fillSelect(rootSel, ROOTS.map((name, i) => [String(i), name]));
// 調的選項也照調號寫：同一個音在大調寫 B♭、在 G 小調的關係大調裡也是 B♭；換音階時重新標示
const labelRoots = () => { [...rootSel.options].forEach((o, i) => { o.text = pitchClassName(i, { flats: usesFlats(scaleSel.value, i) }); }); };
fillSelect(timbreSel, Object.entries(TIMBRES).map(([id, t]) => [id, t.name]));
fillSelect(viewSel, Object.entries(VIEWS).map(([id, v]) => [id, v.name]));
fillSelect(puppetSizeSel, Object.entries(PUPPET_SIZES).map(([id, p]) => [id, p.name]));
fillSelect(tempoSel, Object.entries(TEMPOS).map(([id, t]) => [id, t.name]));
fillSelect(pianoTempoSel, Object.entries(PIANO_TEMPOS).map(([id, t]) => [id, t.name]));
scaleSel.value = settings.scale;
rootSel.value = String(settings.root);
labelRoots();
timbreSel.value = settings.timbre;
viewSel.value = settings.view;
puppetSizeSel.value = settings.puppetSize;
tempoSel.value = settings.tempo;
pianoTempoSel.value = settings.pianoTempo;
// 小熊大小只在玩偶模式顯示
const syncPuppetSize = () => { puppetSizeLabel.hidden = settings.view !== 'puppet'; };
syncPuppetSize();

controls.addEventListener('change', () => {
  settings = normalizeSettings({ scale: scaleSel.value, root: Number(rootSel.value), timbre: timbreSel.value, view: viewSel.value, puppetSize: puppetSizeSel.value, tempo: tempoSel.value, pianoTempo: pianoTempoSel.value });
  if (practice) practice.beatMs = pianoBeatMs(); // 換速度不用重來
  syncPuppetSize();
  labelRoots();
  stopBeat(); // 換節拍：從頭開始（循環也清掉，速度不同無法沿用）
  if (needsBody()) vision.initBody().catch((err) => console.error('body tracker init failed', err));
  puppetSmoothers.clear(); // 切換畫面模式時，玩偶頭不要從舊位置滑過來
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 存不了也照常運作
  }
  // 現有的弦依新的音階與調重新定音（弦長不變）
  for (const s of store.all()) if (s.state !== 'dissolving') retune(s);
  // 讓選單不留住鍵盤焦點，C／D／K 快捷鍵才不會被選單吃掉
  document.activeElement?.blur();
});

// ---- 弦 ----
const store = new StringStore({ max: CONFIG.maxStrings, ringMs: 1500, dissolveMs: 600 });
let colorIdx = 0;
const radii = () => ({ end: CONFIG.grabRadius.end * W, body: CONFIG.grabRadius.body * W });
const minLength = () => CONFIG.minLengthFrac * W;
// 弦的粗細（0 細 ～ 1 粗），跟著長度走：見 core/stringGauge.js
const gaugeOf = (s) => gauge(distance(s.a, s.b), { minLen: minLength(), maxLen: 0.75 * W });
const panFor = (s) => (((s.a.x + s.b.x) / 2 / W) * 2 - 1) * 0.7;
const willDelete = (s) => isOffscreen(s, W, H, CONFIG.deleteMargin) || distance(s.a, s.b) < minLength();

function pitchFor(len) {
  const f0 = rootFrequency(settings.root);
  const raw = lengthToFrequency(len, { longest: CONFIG.longestFrac * W, f0, maxRatio: CONFIG.maxRatio });
  return quantizeToScale(raw, SCALES[settings.scale].steps, settings.root);
}

// 依長度重新定音，回傳音有沒有變
function retune(s) {
  const { freq, midi } = pitchFor(distance(s.a, s.b));
  const changed = midi !== s.midi;
  s.freq = freq;
  s.midi = midi;
  return changed;
}

function draftString(a, b, owner) {
  const s = store.draft(a, b, owner);
  Object.assign(s, {
    color: STRING_COLORS[colorIdx++ % STRING_COLORS.length],
    pluckT: -1e9, flashT: -1e9, pluckPos: 0.5, fx: pluckVisuals(distance(a, b), 0, W),
  });
  retune(s);
  return s.id;
}

function moveDraft(id, a, b) {
  const s = store.get(id);
  if (!s || s.state !== 'drafting') return;
  s.a = { ...a };
  s.b = { ...b };
  // 練習時，拉弦過程每換一個音就輕響一聲，邊拉邊對音
  const changed = retune(s);
  if (lesson && exercise?.liveHint && lesson.state === 'attempt') s.hint = exercise.liveHint(lesson.question, s.midi);
  if (changed && lesson) synth.pluck({ freq: s.freq, velocity: 0.25, brightness: 0.35, pan: panFor(s), timbre: 'harp' });
}

function commitDraft(id, owner) {
  const s = store.get(id);
  if (!s) return;
  if (distance(s.a, s.b) < minLength()) store.cancel(id, owner);
  else {
    if (!store.commit(id, performance.now(), owner)) return;
    s.fx = pluckVisuals(distance(s.a, s.b), 0, W);
    if (lesson) answerLesson(s);
  }
}

// 能抓哪些弦：選單、地圖只能抓「已開放的選項弦」的弦身（捏住往下拉選擇）；其他場景照常
function pickForScene(p) {
  if (scene.state === 'menu' || scene.state === 'adventure') {
    const choices = store.pickable().filter((x) => x.choice && !x.locked);
    const t = pickTarget(p, choices, radii());
    if (!t) return null;
    const c = store.get(t.stringId);
    // 抓在弦身上：當成抓住比較近的那一端（往外拉長來選擇）
    const part = t.part !== 'body' ? t.part : distance(p, c.a) <= distance(p, c.b) ? 'a' : 'b';
    return { stringId: c.id, part, offset: { x: c[part].x - p.x, y: c[part].y - p.y } };
  }
  return pickTarget(p, store.pickable(), radii());
}

// 拖曳中：端點改長度就重新定音，音一變就輕撥一下讓人聽到新音高
function dragString(id, target, p) {
  const s = store.get(id);
  if (!s || s.state !== 'held') return;
  // 選項弦：捏住一端往外拉長，拉到目標圓圈就立刻選定（不必等放開，放開的動作就不會造成誤判）
  if (s.choice) {
    const q = { x: p.x + target.offset.x, y: p.y + target.offset.y };
    const r = stretchChoice({ a: s.homeA, b: s.homeB }, target.part, q, choiceTarget());
    s.a = r.a;
    s.b = r.b;
    s.stretch = r.progress;
    s.stretchPart = target.part;
    if (r.progress >= 1 && !menuPick) choose(s);
    return;
  }
  applyDrag(s, target, p);
  if (target.part !== 'body' && retune(s)) {
    synth.pluck({ freq: s.freq, velocity: 0.3, brightness: 0.4, pan: panFor(s), timbre: settings.timbre });
    s.flashT = performance.now();
    s.fx = pluckVisuals(distance(s.a, s.b), 0.3, W);
  }
}

// 放下：拖出畫面或拖太短就消失
function releaseString(id, owner) {
  const s = store.get(id);
  if (!s) return;
  if (s.choice) {
    // 沒拉到目標就放開：彈回原本的長度
    store.release(id, owner);
    if (!menuPick) {
      s.a = { ...s.homeA };
      s.b = { ...s.homeB };
    }
    s.stretch = 0;
    return;
  }
  const doomed = willDelete(s);
  store.release(id, owner);
  if (doomed) dissolveString(id);
}

// force：整體清除（換場景、清空）才強制；一般情況下有擁有者的弦（拉弦中、被抓著）會被狀態機拒絕
function dissolveString(id, force = false) {
  const s = store.get(id);
  if (!s || !store.dissolve(id, performance.now(), { force })) return;
  // 沿線散成粒子
  const n = Math.min(60, Math.round(distance(s.a, s.b) / 12));
  for (let i = 0; i < n; i++) {
    const u = Math.random();
    const ang = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 160;
    particles.push({
      x: s.a.x + (s.b.x - s.a.x) * u, y: s.a.y + (s.b.y - s.a.y) * u,
      vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40,
      life: 0.5 + Math.random() * 0.5, age: 0, color: s.color, r: 1.5 + Math.random() * 2,
    });
  }
}

function clearAll() {
  for (const s of [...store.all()]) {
    if (s.state === 'drafting') store.cancel(s.id, null, { force: true }); // 整體清除：強制
    else dissolveString(s.id, true);
  }
}

// 外部清空（按鈕、鍵盤）：也要結束進行中的動作
function clearFromUi() {
  clearAll();
  action.abort(handsView());
  mouseDraftId = null;
  mouseGrab = null;
}

// 中指、無名指、小指指尖相對手腕的移動速度（手掌長度／秒）：這三指在動時，
// 指尖距離的跳動多半是手指互相牽動造成的，不是放開（手的狀態機會把放開證據打折）
function otherFingersSpeed(h, lm, now) {
  const palm = Math.hypot(lm[9].x - lm[0].x, lm[9].y - lm[0].y) || 1;
  const rel = [12, 16, 20].map((i) => ({ x: (lm[i].x - lm[0].x) / palm, y: (lm[i].y - lm[0].y) / palm }));
  const prev = h.othersPrev;
  h.othersPrev = { rel, t: now };
  if (!prev || now <= prev.t) return 0;
  const moved = Math.max(...rel.map((p, i) => Math.hypot(p.x - prev.rel[i].x, p.y - prev.rel[i].y)));
  return (moved / (now - prev.t)) * 1000;
}

const heldOrigin = new Map(); // 弦 id → 抓起時的端點

// ---- 動作狀態機 ----
const action = new ActionFSM({
  clearHoldMs: CONFIG.clearHoldMs,
  startDistance: CONFIG.buildStartFrac * W,
  world: {
    pick: (p) => pickForScene(p),
    hold: (id, owner) => {
      const ok = store.hold(id, owner);
      const s = ok ? store.get(id) : null;
      if (s) heldOrigin.set(id, { a: { ...s.a }, b: { ...s.b } }); // 抓起時的位置：改成拉新弦時放回去
      return ok;
    },
    // 兩手捏在一起改成拉新弦：剛抓起的弦放回抓起前的位置（端點與音高）
    revert: (id) => {
      const s = store.get(id);
      const o = heldOrigin.get(id);
      if (!s || !o || s.choice) return; // 選項弦放開時本來就會彈回
      s.a = { ...o.a };
      s.b = { ...o.b };
      retune(s);
    },
    release: releaseString,
    drag: dragString,
    draftStart: (a, b) => draftString(a, b, 'build'),
    draftMove: moveDraft,
    commit: (id) => commitDraft(id, 'build'),
    cancel: (id) => store.cancel(id, 'build'),
    // 兩手握拳清空：滑鼠拉著、抓著的弦也被強制清掉，滑鼠的狀態要一起結束
    // （模型檢查找到的反例：握拳清空時滑鼠正在拉弦 → 滑鼠以為自己還拉著一條不存在的弦）
    clearAll: () => {
      clearAll();
      mouseDraftId = null;
      mouseGrab = null;
    },
  },
});

// ---- 撥弦 ----
function pluckString(s, ev) {
  const now = performance.now();
  lastInteractT = now;
  if (!store.pluck(s.id, now)) return;
  if (s.replay) onReplayString(now);
  // 撥選項弦只發出聲音，不會選定（撥弦太容易誤觸，使用者回報）；選擇要捏住往下拉
  if (s.choice && s.locked && !menuPick) onLockedChoice();
  if (s.answerKey !== undefined && lesson?.state === 'attempt' && exercise.answerType === 'pluck') answerPluck(s);
  // 節奏回聲：記下每一下劃過弦的時刻（滑鼠沒有 ev.t，用現在時間）
  if (s.answerKey === 'r' && lesson?.state === 'attempt' && exercise.answerType === 'rhythm') rhythmTaps.push(ev.t ?? now);
  // 跟著拍子撥：校正中、預備拍與作答中的撥弦都記下來（預備拍裡太早的會在判定時被濾掉）
  if (s.answerKey === 'b' && exercise?.answerType === 'beat') {
    if (beatCalib) beatCalib.taps.push(ev.t ?? now);
    else if (lesson?.state === 'prompt' || lesson?.state === 'attempt') beatTaps.push(ev.t ?? now);
  }
  // 撥在弦端較亮、中段較圓潤；越快越亮
  const edge = Math.min(ev.position, 1 - ev.position); // 0..0.5
  const brightness = Math.min(1, (1 - edge * 1.2) * (0.55 + 0.45 * ev.velocity));
  // 粗弦稍暗、餘音稍長；細弦稍亮、稍短（core/stringGauge.js）
  const g = gaugeOf(s);
  const note = { freq: s.freq, velocity: ev.velocity, brightness: brightness * brightnessFactor(g), sustain: sustainFactor(g), pan: panFor(s), timbre: settings.timbre };
  if (beat && !s.replay) {
    // 節拍開著：聲音對齊到半拍（只往後），錄音中就記進循環
    const q = quantize(synth.time, beat);
    synth.pluck({ ...note, at: q.at });
    looper.record(q.slot, note);
  } else if (!s.replay) synth.pluck(note);
  s.pluckT = now;
  s.flashT = now;
  s.pluckPos = ev.position;
  s.fx = pluckVisuals(distance(s.a, s.b), ev.velocity, W);
  spawnBurst(s, ev);
}

// ---- 撥弦沒觸發的診斷 ----
// 另外記一份每根手指上一幀的位置（不管能不能撥都更新），路徑穿過弦卻沒觸發時記一筆原因
let pluckCount = 0;
function diagnosePluckMiss(h, finger, p, now, { handOk, fingerOk, before, hit, key }) {
  h.shadow ??= {};
  const prev = h.shadow[finger];
  h.shadow[finger] = { p, t: now };
  if (!prev || hit) return;
  const crossed = store.pluckable().some((s) => segmentIntersection(prev.p, p, s.a, s.b, CONFIG.pluck.endMargin));
  if (!crossed) return;
  const st = plucker.stats;
  const reason = !handOk ? (action.canPluck(key) ? `手的姿勢：${h.fsm.state}` : `動作角色：${action.role(key)}`)
    : !fingerOk ? `手指沒伸直：${h.fingers[finger].state}`
    : st.gap > before.gap ? '兩幀間隔太長' : st.jump > before.jump ? '移動太遠（當成跳點）'
    : st.slow > before.slow ? '太慢' : st.cooldown > before.cooldown ? '冷卻中' : st.disarmed > before.disarmed ? '還沒離開弦'
    : '沒有上一幀（剛恢復能撥）';
  const dt = now - prev.t;
  record({ t: Math.round(now), key, pluckMiss: { finger, reason, dt: Math.round(dt), speed: Math.round(distance(prev.p, p) / (dt / 1000)) } });
  if (isUnexpectedMiss(reason)) incidents.report('pluckMiss', Math.round(now), { key, finger, reason });
}

function handlePlucks(tipKey, p, now) {
  const strings = store.pluckable();
  for (const ev of plucker.update(tipKey, p, now, strings)) {
    const s = strings.find((x) => x.id === ev.stringId);
    if (s) {
      pluckCount++;
      record({ t: Math.round(now), pluck: { tip: tipKey, at: Math.round(ev.t ?? now) } }); // 除錯：成功的撥弦（算觸發率用）
      pluckString(s, ev);
    }
  }
}

// ---- 手 ----
const synth = new StringSynth();
// 手部追蹤、人像分割、臉部關鍵點都在背景執行緒（tracking/vision.worker.js）；起不來時退回主執行緒
const vision = new VisionClient();
const tracker = vision;      // delegate、inferenceMs、rate
const body = vision.body;    // ready、hasMask、maskCanvas、face、ms
window.__body = body; // 除錯：從主控台檢查剪影遮罩與臉部偵測
window.__vision = vision;
window.__lesson = () => ({ lesson, exercise }); // 除錯：從主控台看目前關卡與題目
// 除錯（只在開發模式）：照場景規則一層層選進去看畫面，不用手在選單裡選。例：__scene('select:adventure', 'select:beatTap')
if (import.meta.env.DEV) window.__scene = (...events) => events.map((e) => scene.send(e));
window.__beat = () => ({ beat, looper, time: synth.time, beatCalib, beatRun, beatOffset }); // 除錯：節拍、循環錄音、跟著拍子撥的狀態
// 風景模式只做手部追蹤：不畫小熊頭（使用者要求），所以人像分割、臉部偵測都不需要
const needsBody = () => settings.view === 'silhouette' || settings.view === 'puppet';
const needsMask = () => needsBody();
const needsFace = () => settings.view === 'puppet';
const hands = new Map(); // key → { fsm, fingers, pinchFilter, tipFilters, lm, pp, tips, visible }
let nextHandId = 1;
let lastVideoTime = -1;
let bodyTick = 0; // 人像分割隔幀做
const particles = [];
const ripples = [];
const stats = { fps: 0, frames: 0, fpsT: performance.now(), inferMs: 0 };
// 除錯記錄：最近約 30 秒每一幀的手部量測（從瀏覽器主控台讀 window.__diag）
const diag = [];
window.__diag = diag;
// 校正模式（按 K）：資料在 window.__calib.data，不會被循環記錄蓋掉
const calib = new Calibration();
const CALIBRATION_STEPS_ALL = calib.steps;
window.__calib = calib;
// 異常（拉弦中途掉、劃過弦沒出聲）前後的紀錄自動留一份，不用等使用者按 S（見 core/incidents.js）
const incidents = new IncidentLog();
window.__incidents = incidents.done;
function record(entry) {
  diag.push(entry);
  if (diag.length > 1800) diag.shift();
}

function newHand() {
  return {
    fsm: new HandFSM(CONFIG.hand),
    // 手指伸直用 3D 比例判斷（手指對著鏡頭時 2D 不準）；fingers2d 只在拿不到 3D 座標時用
    fingers: Object.fromEntries(FINGERS.map((f) => [f.name, new FingerFSM(FINGER_3D)])),
    fingers2d: Object.fromEntries(FINGERS.map((f) => [f.name, new FingerFSM(CONFIG.finger)])),
    pinchFilter: new PointFilter(CONFIG.pinchFilter),
    tipFilters: Object.fromEntries(FINGERS.map((f) => [f.name, new PointFilter(CONFIG.tipFilter)])),
    tips: {},
    visible: false,
  };
}

// 給動作狀態機看的手：位置、是否捏住、是否看得到
vision.onHands = (detected, ts) => handleHands(detected, ts);

function handsView() {
  return new Map([...hands].map(([k, h]) => [k, { pp: h.pp, pinching: h.fsm.pinching, visible: h.visible }]));
}

// 有新的鏡頭畫面才追蹤：即時串流的 video.currentTime 會跟著時鐘一直走，不是每張新畫面才變，
// 實測追蹤迴圈每 23ms 就跑一次（鏡頭是 30fps、33ms 一張），同一張畫面被重算。
// requestVideoFrameCallback 每張新畫面通知一次（實測 33.3ms），只觸發一次、要每次重新登記；不支援時退回舊檢查。
let newVideoFrame = false;
const hasFrameCallback = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
let frameCallbackAt = 0;
if (hasFrameCallback) {
  // 續接不看任何狀態，無條件登記（watermelon 踩過：續接條件寫錯，整條鏈第一次回呼就斷掉，推論從此停擺）
  const onVideoFrame = () => { newVideoFrame = true; frameCallbackAt = performance.now(); video.requestVideoFrameCallback(onVideoFrame); };
  video.requestVideoFrameCallback(onVideoFrame);
}

// 每個畫面幀：有新的鏡頭畫面、背景執行緒也空著，就送一張過去；結果回來時由 handleHands 處理
function processHands(now) {
  if (app.state !== 'camera' || video.readyState < 2) return;
  // 超過 500ms 沒收到新畫面通知（例如鏡頭重新開啟後回呼鏈斷了）就退回比對 currentTime，不讓追蹤停擺
  const callbackAlive = hasFrameCallback && now - frameCallbackAt < 500;
  if (callbackAlive) {
    if (!newVideoFrame) return;
  } else if (video.currentTime === lastVideoTime) return;
  if (vision.busy) return; // 背景還在算上一張：這張跳過，不排隊
  newVideoFrame = false;
  lastVideoTime = video.currentTime;
  // 人像分割＋臉部偵測不必每張都做：每次 19–44ms，和手部追蹤共用 GPU，做太多會讓手部資料變少
  // （實測兩隻手時每隻 26–28 筆／秒，沒到鏡頭的 30）。手部追蹤每張畫面都做。
  // 玩偶：每 3 張一次（每秒 10 次；只用來放小熊頭，有平滑）；剪影：每 2 張一次（遮罩要跟得上身體）
  // window.__bodyEvery：除錯用，覆寫這個間隔（1 = 每張都做）
  const bodyEvery = window.__bodyEvery ?? (settings.view === 'puppet' ? 3 : 2);
  bodyTick = (bodyTick + 1) % bodyEvery;
  vision.request(video, now, { wantBody: needsBody() && bodyTick === 0, wantFace: needsFace(), wantMask: needsMask() });
  if (!needsFace()) vision.clearFace();
}

// 一張鏡頭畫面的手部結果（now：送出那張畫面的時間）
function handleHands(detected, now) {
  if (app.state !== 'camera') return;
  stats.inferMs = tracker.inferenceMs;
  const map = coverMapper(video.videoWidth, video.videoHeight, W, H);

  // 用手腕位置追蹤是哪一隻手（MediaPipe 的左右標籤偶爾判反，會被誤當成換手）
  const lms = detected.map((d) => d.landmarks.map((p) => map(p.x, p.y)));
  // 出界、貼邊、選尺等訊號：見 core/handSignals.js（raw 是鏡頭畫面的 0–1，判斷出界用）
  const worlds = detected.map((d) => d.worldLandmarks);
  const prevWrists = new Map([...hands].filter(([, h]) => h.lm).map(([k, h]) => [k, h.lm[0]]));
  const keys = assignHands(prevWrists, lms.map((lm) => lm[0]), CONFIG.handMatchDist * W, () => `h${nextHandId++}`);
  const seen = new Map(keys.map((k, i) => [k, lms[i]]));
  const rawOf = new Map(keys.map((k, i) => [k, detected[i].landmarks]));
  const worldOf = new Map(keys.map((k, i) => [k, worlds[i]]));

  const events = new Map();
  const t = now / 1000;
  // 看不到的手：交給手的狀態機判斷（短暫消失保留，超過時間才離開）
  let total = hands.size + keys.filter((k) => !hands.has(k)).length;
  for (const [key, h] of hands) {
    if (seen.has(key)) continue;
    h.visible = false;
    // 畫面上同時只會有兩隻手：新出現的手配不上時，看不到的那隻立刻視為離開
    const ev = total > 2 ? h.fsm.forceGone() : h.fsm.update({ visible: false, t: now });
    if (ev.includes('gone')) total--;
    events.set(key, ev);
  }
  // 看得到的手：更新姿勢
  for (const [key, lm] of seen) {
    if (!hands.has(key)) hands.set(key, newHand());
    const h = hands.get(key);
    h.lm = lm;
    h.visible = true;
    if (scene.state === 'keyTest' || scene.state === 'piano') updateKeyPress(key, h, now);
    h.signals ??= {};
    const { out, cut, nearEdge, atEdge, ratio } = handReading({ raw: rawOf.get(key), lm, memo: h.signals, t: now });
    // 有點出界：握拳無法判定，沿用上一幀（只凍結這個訊號；當成「沒握拳」會誤結束清空）
    // 食指用 3D 看是伸直的，就不是握拳（食指對著鏡頭時，2D 的握拳判斷會誤判）
    const wlmNow = worldOf.get(key);
    const idx3d = wlmNow ? fingerRatio3D(wlmNow, FINGERS[0]) : null;
    const indexStraight = idx3d !== null && idx3d > FINGER_3D.extendAt;
    // 食指彎進掌心：拿著弦時代表改用拇指壓食指側邊夾（見 HandFSM 的 keyGrip）。拿不到 3D 時不判斷
    const indexCurled = idx3d !== null && idx3d < FINGER_3D.curlAt;
    const fist = cut ? (h.lastFist ?? false) : isFist(lm) && !indexStraight;
    h.lastFist = fist;
    const others = cut ? 0 : otherFingersSpeed(h, lm, now);
    if (cut) h.othersPrev = null;
    events.set(key, h.fsm.update({ visible: true, atEdge, nearEdge, ratio, fist, t: now, others, indexCurled }));
    const evs = events.get(key);
    if (evs.includes('pinchEnd') && h.fsm.lastRelease) record({ t: Math.round(now), key, release: h.fsm.lastRelease });
    // 捏合點：放開途中（手指開始張開）、或手有一部分在鏡頭外（暫停）時，凍結在原地
    const freeze = h.pp && (h.fsm.state === 'paused' || (h.fsm.pinching && !h.fsm.firm));
    // 食指彎著夾（keyGrip）時食指尖縮進掌心，兩指尖中點會往下跳約 40px（實測 recordings/drag-drop.json）；
    // 拇指尖照樣平順移動，改跟拇指尖走，加上換手勢前兩者的差距，弦才不會跳
    if (!freeze) {
      const tipMid = pinchPoint(lm);
      if (!h.fsm.keyGrip) h.gripOffset = { x: tipMid.x - lm[4].x, y: tipMid.y - lm[4].y };
      const off = h.gripOffset ?? { x: 0, y: 0 };
      h.pp = h.pinchFilter.filter(h.fsm.keyGrip ? { x: lm[4].x + off.x, y: lm[4].y + off.y } : tipMid, t);
    }
    const m = fistMetrics(lm);
    record({
      t: Math.round(now), key, state: h.fsm.state, fist,
      ratio: +ratio.toFixed(3), out: [...out], role: action.role(key), mode: action.mode,
      idx3d: idx3d !== null ? +idx3d.toFixed(2) : null, // 食指 3D 伸直比例（除錯）
      curl: m.curl.map((v) => +v.toFixed(2)), indexPalm: +m.indexPalm.toFixed(2), thumbCurl: +m.thumbCurl.toFixed(2),
      // 原始關鍵點（像素），之後遇到其他手勢問題可以直接分析
      lm: lm.map((p) => [Math.round(p.x), Math.round(p.y)]),
    });
    const wlm = worldOf.get(key);
    calib.record(now, {
      t: Math.round(now), key, fist, state: h.fsm.state, ratio: +ratio.toFixed(3), others: +others.toFixed(2), out: [...out],
      lm: lm.map((p) => [Math.round(p.x), Math.round(p.y)]),
      // 3D 座標（公尺，取到 0.1mm）
      wlm: wlm ? wlm.map((p) => [+p.x.toFixed(4), +p.y.toFixed(4), +p.z.toFixed(4)]) : null,
    });
  }
  if (seen.size === 0) record({ t: Math.round(now), hands: 0 });
  incidents.tick(Math.round(now), diag);

  for (const h of hands.values()) if (h.fsm.pinching) lastInteractT = now;
  // 動作狀態機吃這一幀所有手的事件（距離門檻隨畫面寬度更新）
  action.startDistance = CONFIG.buildStartFrac * W;
  const rolesBefore = new Map([...hands.keys()].map((k) => [k, action.role(k)]));
  const editSince = new Map([...action.edits].map(([k, e]) => [k, e.since]));
  action.step(now, handsView(), events);
  // 除錯：每次捏下去的結果（拉線／抓線／準備中），以及當時另一隻手的狀況。
  // 使用者回報「線多了拉線會失敗、舊線被拖走」：要分得出是抓到舊線、兩手太遠、還是另一手太慢
  for (const [key, evs] of events) {
    if (!evs.includes('pinchStart')) continue;
    const other = [...hands.keys()].find((k) => k !== key);
    const a = hands.get(key)?.pp, b = other ? hands.get(other)?.pp : null;
    record({
      t: Math.round(now), key, pinchStart: {
        result: action.role(key), mode: action.mode, scene: scene.state, strings: store.all().length,
        partnerRoleBefore: other ? rolesBefore.get(other) : null,
        partnerEditAgeMs: other && editSince.has(other) ? Math.round(now - editSince.get(other)) : null,
        distance: a && b ? Math.round(Math.hypot(a.x - b.x, a.y - b.y)) : null,
        startDistance: Math.round(action.startDistance),
      },
    });
  }

  for (const [key, evs] of events) {
    if (isDroppedHold(rolesBefore.get(key), evs)) incidents.report('dropped', Math.round(now), { key, role: rolesBefore.get(key), events: evs });
  }

  // 移除已離開的手
  for (const [key, ev] of events) {
    if (!ev.includes('gone')) continue;
    for (const f of FINGERS) plucker.forget(`${key}:${f.name}`);
    hands.delete(key);
  }

  // 撥弦：動作允許（角色 free）＋ 手的姿勢允許（open）＋ 手指伸直
  for (const [key, lm] of seen) {
    const h = hands.get(key);
    if (!h) continue;
    const handOk = action.canPluck(key) && h.fsm.canPluck;
    for (const f of FINGERS) {
      const tipKey = `${key}:${f.name}`;
      const p = h.tipFilters[f.name].filter(lm[f.tip], t);
      h.tips[f.name] = p;
      const wlm = worldOf.get(key);
      if (wlm) h.fingers[f.name].update(fingerRatio3D(wlm, f), now);
      else h.fingers[f.name].state = h.fingers2d[f.name].update(fingerRatio(lm, f), now);
      // 能撥：手指伸直，或食指正在勾（指尖相對手腕動得快，見 relativeTipSpeed）。
      // 使用者確認（2026-11-29）：伸直的四指都能撥，只有快速勾弦限食指。
      // 勾弦只開放給食指：其他三指也開放時，快速劃弦時手一張一合，彎著的中指、無名指、小指也超過門檻，
      // 誤撥了 40／35／26 次（實測；加勾弦規則前是 0 次），使用者回報過收起的手指誤撥
      const flick = f.name === 'index' && h.prevLm && h.prevLmT !== undefined
        ? relativeTipSpeed(h.prevLm, lm, f, now - h.prevLmT) > FLICK_SPEED : false;
      const fingerOk = h.fingers[f.name].state === 'extended' || flick;
      const before = { ...plucker.stats };
      const hitsBefore = pluckCount;
      // 不能撥的這一幀不丟掉上一幀的位置：快速劃過時畫面模糊，手指常被誤判成彎起來一幀
      // （實測食指伸直比例 1.3 → 單幀掉到 0.8–1.0 → 又回到 1.3），丟掉位置的話，剛好跨過弦的那段路徑就判斷不到。
      // 保留的話，下一幀恢復時用「誤判前那一幀 → 現在」的路徑判斷；真的彎著一段時間，兩幀間隔會超過 maxGapMs，
      // 撥弦判定本來就會擋掉，彎著的手指照樣撥不到（使用者回報過收起的手指誤撥）
      if (handOk && fingerOk) handlePlucks(tipKey, p, now);
      // 除錯：指尖路徑穿過弦卻沒觸發時，記下原因（使用者回報：手快速穿過弦卻沒觸發）
      diagnosePluckMiss(h, f.name, p, now, { handOk, fingerOk, before, hit: pluckCount > hitsBefore, key });
    }
    h.prevLm = lm; // 下一幀算勾弦速度用
    h.prevLmT = now;
  }
}

// ---- 特效 ----
function spawnBurst(s, ev) {
  const x = s.a.x + (s.b.x - s.a.x) * ev.position;
  const y = s.a.y + (s.b.y - s.a.y) * ev.position;
  const len = distance(s.a, s.b) || 1;
  const nx = -(s.b.y - s.a.y) / len, ny = (s.b.x - s.a.x) / len;
  const fx = s.fx;
  for (let i = 0; i < fx.particles; i++) {
    // 粒子主要沿垂直弦的方向噴出
    const side = Math.random() < 0.5 ? -1 : 1;
    const spread = (Math.random() - 0.5) * 1.6;
    const speed = fx.particleSpeed * (0.4 + 0.6 * Math.random());
    particles.push({
      x, y,
      vx: (nx * side + (s.b.x - s.a.x) / len * spread) * speed,
      vy: (ny * side + (s.b.y - s.a.y) / len * spread) * speed,
      life: 0.35 + Math.random() * 0.25 + 0.3 * ev.velocity, age: 0, color: s.color,
      r: fx.particleSize * (0.6 + 0.8 * Math.random()),
    });
  }
  ripples.push({ x, y, age: 0, life: 0.4 + 0.3 * ev.velocity, maxR: fx.rippleR, color: s.color, width: 1 + 3 * ev.velocity });
  if (ripples.length > 10) ripples.shift(); // 連續刷弦時不要疊滿畫面
}

function drawEffects(dt) {
  ctx2d.save();
  ctx2d.globalCompositeOperation = 'lighter';
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.age += dt;
    if (r.age >= r.life) { ripples.splice(i, 1); continue; }
    const k = r.age / r.life;
    ctx2d.globalAlpha = (1 - k) * 0.9;
    ctx2d.strokeStyle = r.color;
    ctx2d.lineWidth = r.width * (1 - k) + 1;
    ctx2d.beginPath();
    ctx2d.arc(r.x, r.y, r.maxR * (1 - Math.pow(1 - k, 3)), 0, Math.PI * 2);
    ctx2d.stroke();
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx2d.globalAlpha = 1 - p.age / p.life;
    ctx2d.fillStyle = p.color;
    ctx2d.beginPath();
    ctx2d.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx2d.fill();
  }
  ctx2d.restore();
}

// ---- 繪圖 ----
// 背景：是否畫鏡頭影像一律由 drawsCameraImage 決定（隱私規則集中在一處）
//   鏡頭 → 影像；玩偶 → 追蹤到臉時影像＋小熊頭，臉消失太久退回剪影
//   剪影、只有手 → 不碰影像；模型還沒準備好時就是一片深色
// 風景背景只在視窗大小改變時重畫，每幀直接貼上
let sceneryCache = null;
function sceneryCanvas() {
  if (!sceneryCache || sceneryCache.width !== W || sceneryCache.height !== H) {
    sceneryCache = new OffscreenCanvas(W, H);
    drawScenery(sceneryCache.getContext('2d'), W, H);
  }
  return sceneryCache;
}

// 玩偶頭：每一張偵測到的臉都換成小熊頭（曾經只蓋第一張，第二個人入鏡時臉沒被蓋住）。
// 每隻小熊各自平滑：用和手一樣的位置配對（assignHands）認出「這張臉是上一幀的哪一張」，兩個人同時入鏡時小熊不會互換
const puppetSmoothers = new Map(); // 臉的 key → { smoother, center }
let nextFaceId = 1;
function drawPuppetHead() {
  const map = coverMapper(video.videoWidth, video.videoHeight, W, H);
  const all = body.face.all ?? [body.face.landmarks];
  const faces = all.map((lm) => faceOnScreen(lm, map));
  const fits = faces.map((f) => {
    const fit = fitPuppet(f);
    fit.r *= PUPPET_SIZES[settings.puppetSize].scale; // 使用者選的大小
    return fit;
  });
  const prev = new Map([...puppetSmoothers].map(([k, v]) => [k, v.center]));
  // 手背可能被誤認成臉：其他的臉落在手的範圍裡就不蓋（最大的那張一定蓋，見 puppetFacesToDraw）
  const handBoxes = [...hands.values()].filter((h) => h.visible && h.lm).map((h) => {
    const xs = h.lm.map((p) => p.x), ys = h.lm.map((p) => p.y);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  });
  const keep = puppetFacesToDraw(fits, handBoxes);
  fits.splice(0, fits.length, ...keep.map((i) => fits[i]));
  faces.splice(0, faces.length, ...keep.map((i) => faces[i]));
  const keys = assignHands(prev, fits.map((f) => ({ x: f.cx, y: f.cy })), 0.3 * W, () => `f${nextFaceId++}`);
  const now = performance.now() / 1000;
  keys.forEach((k, i) => {
    const entry = puppetSmoothers.get(k) ?? { smoother: new PoseSmoother() };
    const pose = entry.smoother.update(fits[i], now); // 平滑，頭才不會抖
    entry.center = { x: pose.cx, y: pose.cy };
    puppetSmoothers.set(k, entry);
    if (puppetDebug) ctx2d.globalAlpha = puppetDebug === 2 ? 0 : 0.4;
    drawPuppet(pose);
    ctx2d.globalAlpha = 1;
    if (puppetDebug) drawPuppetDebug(faces[i], pose);
  });
  // 這一幀沒有對應的臉：拿掉，下次出現時重新開始平滑
  for (const k of [...puppetSmoothers.keys()]) if (!keys.includes(k)) puppetSmoothers.delete(k);
}


function drawBackground() {
  const live = app.state === 'camera' && video.readyState >= 2;
  const faceTracked = Boolean(body.face); // 偵測不到時沿用最後位置 0.3 秒，之後才算消失
  // 風景：不碰鏡頭影像，也不畫小熊頭
  if (settings.view === 'scenery') {
    ctx2d.drawImage(sceneryCanvas(), 0, 0, W, H);
    return;
  }
  if (live && drawsCameraImage(settings.view, faceTracked)) {
    drawCover(video);
    ctx2d.fillStyle = 'rgba(8, 10, 16, 0.5)';
    ctx2d.fillRect(0, 0, W, H);
    // 玩偶：每一張偵測到的臉都換成小熊頭
    if (settings.view === 'puppet') drawPuppetHead();
    return;
  }
  const g = ctx2d.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#111827');
  g.addColorStop(1, '#0b0d12');
  ctx2d.fillStyle = g;
  ctx2d.fillRect(0, 0, W, H);
  if (!live) return;
  if ((settings.view === 'silhouette' || settings.view === 'puppet') && body.hasMask) {
    ctx2d.save();
    ctx2d.filter = 'blur(6px)'; // 小遮罩放大後邊緣柔化
    ctx2d.globalAlpha = 0.75;
    drawCover(body.maskCanvas);
    ctx2d.restore();
  }
}

// 以「填滿＋鏡像」的方式畫一張和鏡頭同比例的影像（鏡頭畫面或剪影遮罩）
function drawCover(img, ctx = ctx2d) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s, dh = vh * s;
  ctx.save();
  ctx.translate(W, 0);
  ctx.scale(-1, 1); // 鏡像
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx.restore();
}

// 臉部輪廓：把官方的輪廓連線串成依序排列的點
const FACE_OVAL = (() => {
  const next = new Map(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL.map((c) => [c.start, c.end]));
  const order = [];
  let i = FaceLandmarker.FACE_LANDMARKS_FACE_OVAL[0].start;
  while (!order.includes(i) && next.has(i)) { order.push(i); i = next.get(i); }
  return order;
})();

// 478 個關鍵點 → 畫面座標的對應點（畫面左右依 x 決定，鏡像也能對上小熊的左右）
function faceOnScreen(lm, map) {
  const at = (ids) => {
    const ps = ids.map((i) => map(lm[i].x, lm[i].y));
    return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length };
  };
  const pair = (a, b) => (a.x <= b.x ? [a, b] : [b, a]);
  const [eyeL, eyeR] = pair(at(FACE_POINTS.eyeA), at(FACE_POINTS.eyeB));
  const [sideL, sideR] = pair(at(FACE_POINTS.sideA), at(FACE_POINTS.sideB));
  // 臉部輪廓只給除錯畫面用
  return { eyeL, eyeR, sideL, sideR, oval: FACE_OVAL.map((i) => map(lm[i].x, lm[i].y)) };
}


// 除錯（按 P）：小熊半透明／隱藏，畫出臉部輪廓（綠）、取用的關鍵點（藍）、小熊頭範圍（黃）
let puppetDebug = false;
function drawPuppetDebug(face, pose) {
  ctx2d.save();
  ctx2d.lineWidth = 2;
  ctx2d.strokeStyle = '#4ade80';
  ctx2d.beginPath();
  face.oval.forEach((p, i) => (i ? ctx2d.lineTo(p.x, p.y) : ctx2d.moveTo(p.x, p.y)));
  ctx2d.closePath();
  ctx2d.stroke();
  for (const k of ['eyeL', 'eyeR', 'sideL', 'sideR']) {
    ctx2d.beginPath();
    ctx2d.arc(face[k].x, face[k].y, 4, 0, Math.PI * 2);
    ctx2d.fillStyle = '#60a5fa';
    ctx2d.fill();
  }
  ctx2d.strokeStyle = '#facc15';
  ctx2d.beginPath();
  ctx2d.arc(pose.cx, pose.cy, pose.r, 0, Math.PI * 2);
  ctx2d.stroke();
  ctx2d.restore();
}

// 玩偶頭：小熊。只用一個比例縮放，形狀不變形
function drawPuppet({ cx, cy, r, angle }) {
  const circle = (x, y, rad, color) => {
    ctx2d.beginPath();
    ctx2d.arc(x, y, rad, 0, Math.PI * 2);
    ctx2d.fillStyle = color;
    ctx2d.fill();
  };
  const ellipse = (x, y, rx, ry, color) => {
    ctx2d.beginPath();
    ctx2d.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx2d.fillStyle = color;
    ctx2d.fill();
  };
  ctx2d.save();
  ctx2d.translate(cx, cy);
  ctx2d.rotate(angle);
  for (const sx of [-1, 1]) {
    circle(sx * 0.62 * r, -0.62 * r, 0.32 * r, '#b07a4f');
    circle(sx * 0.62 * r, -0.62 * r, 0.18 * r, '#e8b48a');
  }
  circle(0, 0, r, '#d4a373');
  ellipse(0, 0.3 * r, 0.4 * r, 0.3 * r, '#f1d9bd');
  ellipse(0, 0.18 * r, 0.11 * r, 0.08 * r, '#3b2a20');
  for (const sx of [-1, 1]) {
    circle(sx * 0.34 * r, -0.12 * r, 0.085 * r, '#2b1d14');
    circle(sx * 0.34 * r + 0.03 * r, -0.15 * r, 0.03 * r, '#ffffff');
    ellipse(sx * 0.55 * r, 0.2 * r, 0.13 * r, 0.075 * r, 'rgba(244, 114, 182, 0.45)');
  }
  ctx2d.beginPath();
  ctx2d.arc(0, 0.32 * r, 0.12 * r, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx2d.strokeStyle = '#3b2a20';
  ctx2d.lineWidth = Math.max(2, 0.03 * r);
  ctx2d.stroke();
  ctx2d.restore();
}

function strokePath(s, off, nx, ny) {
  const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
  const segs = 40;
  ctx2d.beginPath();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const o = off(u);
    const x = s.a.x + dx * u + nx * o;
    const y = s.a.y + dy * u + ny * o;
    if (i === 0) ctx2d.moveTo(x, y);
    else ctx2d.lineTo(x, y);
  }
  ctx2d.stroke();
}

// 拉弦中：白色虛線＋音名預覽
const HINT_COLORS = { cold: '#60a5fa', warm: '#fbbf24', hot: '#f87171', found: '#4ade80' };

function drawDraft(s) {
  const ok = distance(s.a, s.b) >= minLength();
  const hintColor = HINT_COLORS[s.hint];
  ctx2d.save();
  ctx2d.setLineDash([8, 8]);
  ctx2d.strokeStyle = hintColor ?? (ok ? '#ffffff' : 'rgba(255,255,255,0.4)');
  if (hintColor) {
    ctx2d.lineWidth = 4;
    ctx2d.shadowColor = hintColor;
    ctx2d.shadowBlur = s.hint === 'found' ? 24 : 12;
  }
  ctx2d.lineWidth = 2;
  ctx2d.beginPath();
  ctx2d.moveTo(s.a.x, s.a.y);
  ctx2d.lineTo(s.b.x, s.b.y);
  ctx2d.stroke();
  ctx2d.restore();
  if (ok) label(nameOf(s.midi), (s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2 - 22, '#ffffff', 16);
}

function drawString(s, now, hover) {
  if (s.state === 'drafting') return drawDraft(s);
  const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const fx = s.fx;
  const age = (now - s.pluckT) / 1000;
  const amp = fx.amp * Math.exp(-age / fx.decay);
  const flash = Math.exp(-(now - s.flashT) / fx.flashMs);
  // 駐波：兩端固定，中間振動；長弦擺得大、振得慢，短弦抖得快（視覺頻率，不是實際音高）
  const off = (u) => (amp > 0.3 ? amp * Math.sin(Math.PI * u) * Math.cos(2 * Math.PI * fx.visFreq * age) : 0);
  const held = s.state === 'held';
  const doomed = held && willDelete(s);
  // 消失中：淡出；練習答錯的弦：半透明
  const fade = s.state === 'dissolving' ? Math.max(0, (s.until - now) / store.dissolveMs) : 1;
  const baseAlpha = (doomed ? 0.3 : 1) * (s.answer === 'wrong' ? 0.45 : 1) * fade;

  ctx2d.save();
  ctx2d.globalAlpha = baseAlpha;
  ctx2d.setLineDash(doomed ? [6, 8] : []);
  // 外圈發光：撥弦瞬間最亮；被抓著或手靠近時微亮
  if (flash > 0.02 || hover || held) {
    const glow = Math.max(flash, hover || held ? 0.35 : 0);
    ctx2d.strokeStyle = s.color;
    ctx2d.shadowColor = s.color;
    ctx2d.shadowBlur = 10 + 30 * glow;
    ctx2d.globalAlpha = baseAlpha * (0.55 * glow + 0.1);
    ctx2d.lineWidth = (6 + 10 * glow) * (lineWidthFor(gaugeOf(s)) / 2.5);
    strokePath(s, off, nx, ny);
    ctx2d.globalAlpha = baseAlpha;
  }
  // 輕撥只亮本色，重撥才白熱
  ctx2d.strokeStyle = mixWhite(s.color, fx.white * flash);
  ctx2d.shadowColor = s.color;
  ctx2d.shadowBlur = 8 + 14 * flash;
  ctx2d.lineWidth = lineWidthFor(gaugeOf(s)) + (2 + 4 * fx.white) * flash; // 長弦（低音）粗、短弦（高音）細
  strokePath(s, off, nx, ny);
  ctx2d.shadowBlur = 0;
  ctx2d.setLineDash([]);
  drawPulses(s, now, off, nx, ny);
  for (const p of [s.a, s.b]) {
    ctx2d.beginPath();
    ctx2d.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx2d.fillStyle = s.color;
    ctx2d.fill();
  }
  // 音名：放在端點外側（放中點會被撥弦的光圈與振動蓋住），撥弦時放大再縮回
  const pop = 1 + 0.9 * flash;
  const ux = dx / len, uy = dy / len;
  const at = (p, dir) => ({ x: p.x + dir * ux * 26, y: p.y + dir * uy * 26 });
  let lp = s.a.x <= s.b.x ? at(s.a, -1) : at(s.b, 1);
  if (lp.x < 20 || lp.x > W - 20 || lp.y < 20 || lp.y > H - 20) lp = s.a.x <= s.b.x ? at(s.b, 1) : at(s.a, -1);
  if (s.label && s.state !== 'dissolving') {
    // 選項弦、再聽一次弦：名稱放在弦的左端外側
    ctx2d.save();
    ctx2d.font = `600 ${(18 * (1 + 0.3 * flash)).toFixed(1)}px system-ui, sans-serif`;
    ctx2d.textAlign = 'right';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillStyle = '#ffffff';
    const left = s.a.x <= s.b.x ? s.a : s.b;
    // 名稱放左邊；放不下，或左邊要畫選擇用的圓圈時（手機上右邊放不下），改放弦的上方
    const ringOnLeft = s.choice && !s.locked && (() => { const r = choiceRings(s); return r.a && !r.b; })();
    const fitsLeft = !ringOnLeft && left.x - 16 - ctx2d.measureText(s.label).width >= 8;
    if (s.a.y === s.b.y && fitsLeft) ctx2d.fillText(s.label, left.x - 16, left.y);
    else if (s.a.y === s.b.y) {
      // 名稱太長（例如手機上的地圖）：放在弦的上方
      ctx2d.textAlign = 'center';
      ctx2d.fillText(s.label, (s.a.x + s.b.x) / 2, s.a.y - 22);
    } else {
      const top = s.a.y <= s.b.y ? s.a : s.b;
      ctx2d.textAlign = 'center';
      ctx2d.fillText(s.label, top.x, top.y - 22);
    }
    ctx2d.restore();
  } else if (!s.label) {
    label(nameOf(s.midi), lp.x, lp.y, s.color, 14 * pop);
  }
  ctx2d.restore();
}

// 行進波：兩個亮點從撥點往兩端跑，弦越長跑越久
function drawPulses(s, now, off, nx, ny) {
  const fx = s.fx;
  const age = (now - s.pluckT) / 1000;
  if (age > fx.pulseTime + 0.08) return;
  const reach = Math.max(s.pluckPos, 1 - s.pluckPos);
  const travelled = Math.min(1, age / fx.pulseTime) * reach;
  const fade = age <= fx.pulseTime ? 1 : 1 - (age - fx.pulseTime) / 0.08;
  ctx2d.save();
  ctx2d.globalCompositeOperation = 'lighter';
  for (const dir of [-1, 1]) {
    const u = s.pluckPos + dir * travelled;
    if (u < 0 || u > 1) continue;
    const o = off(u);
    const x = s.a.x + (s.b.x - s.a.x) * u + nx * o;
    const y = s.a.y + (s.b.y - s.a.y) * u + ny * o;
    ctx2d.globalAlpha = fx.pulseBright * fade;
    ctx2d.fillStyle = '#ffffff';
    ctx2d.shadowColor = s.color;
    ctx2d.shadowBlur = 18;
    ctx2d.beginPath();
    ctx2d.arc(x, y, 3 + 4 * fx.pulseBright, 0, Math.PI * 2);
    ctx2d.fill();
  }
  ctx2d.restore();
}

function mixWhite(hex, t) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift) => Math.round(((n >> shift) & 255) + (255 - ((n >> shift) & 255)) * t);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

function drawHandles(target) {
  // 手靠近可抓的位置時，提示「捏下去就能抓」
  const s = store.get(target.stringId);
  if (!s) return;
  ctx2d.save();
  ctx2d.strokeStyle = '#ffffff';
  ctx2d.lineWidth = 2;
  if (target.part === 'body') {
    ctx2d.globalAlpha = 0.5;
    ctx2d.setLineDash([4, 6]);
    ctx2d.lineWidth = 14;
    ctx2d.lineCap = 'round';
    ctx2d.beginPath();
    ctx2d.moveTo(s.a.x, s.a.y);
    ctx2d.lineTo(s.b.x, s.b.y);
    ctx2d.stroke();
  } else {
    const p = s[target.part];
    ctx2d.beginPath();
    ctx2d.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.restore();
}

function label(text, x, y, color, size = 14) {
  ctx2d.font = `600 ${size.toFixed(1)}px system-ui, sans-serif`;
  ctx2d.textAlign = 'center';
  ctx2d.textBaseline = 'middle';
  ctx2d.fillStyle = color;
  ctx2d.fillText(text, x, y);
}

// 一隻手捏住、另一隻手捏過來就會一起拉新弦時，淡淡圈出另一隻手要捏在哪個範圍內（規則與拉弦判定共用）
function drawStartZones() {
  ctx2d.save();
  const view = handsView();
  const now = performance.now();
  for (const [key, h] of hands) {
    if (!h.visible || !h.pp || !action.canPartner(key, view, now)) continue;
    ctx2d.setLineDash([6, 8]);
    ctx2d.strokeStyle = 'rgba(255,255,255,0.75)'; // 0.35 使用者說太淡
    ctx2d.lineWidth = 2.5;
    ctx2d.beginPath();
    ctx2d.arc(h.pp.x, h.pp.y, action.startDistance, 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.restore();
}

function drawHands() {
  for (const h of hands.values()) {
    if (!h.lm || !h.visible) continue;
    // 不畫鏡頭影像時，手就是唯一看得到自己的線索，要畫明顯一點
    const strong = !drawsCameraImage(settings.view);
    const paused = h.fsm.state === 'paused';
    ctx2d.strokeStyle = paused ? 'rgba(251, 191, 36, 0.9)' : strong ? 'rgba(226, 232, 240, 0.75)' : 'rgba(255,255,255,0.25)';
    ctx2d.lineWidth = paused || strong ? 3 : 1.5;
    ctx2d.beginPath();
    for (const [i, j] of HAND_LINKS) {
      ctx2d.moveTo(h.lm[i].x, h.lm[i].y);
      ctx2d.lineTo(h.lm[j].x, h.lm[j].y);
    }
    ctx2d.stroke();
    if (paused) {
      // 手有一部分在鏡頭外：動作暫停，提示移回來
      const c = palmCenter(h.lm);
      label('手移回畫面內', Math.min(W - 90, Math.max(90, c.x)), Math.min(H - 30, Math.max(30, c.y)), '#fbbf24', 20);
      continue;
    }
    if (h.fsm.pinching) {
      ctx2d.beginPath();
      ctx2d.arc(h.pp.x, h.pp.y, 9, 0, Math.PI * 2);
      ctx2d.fillStyle = '#ffffff';
      ctx2d.fill();
      continue;
    }
    if (!h.fsm.canPluck) continue;
    // 只畫能撥弦的指尖（伸直的手指）
    for (const f of FINGERS) {
      if (h.fingers[f.name].state !== 'extended' || !h.tips[f.name]) continue;
      const p = h.tips[f.name];
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx2d.fillStyle = 'rgba(253, 224, 71, 0.9)';
      ctx2d.fill();
    }
  }
}

function palmCenter(lm) {
  const ids = [0, 5, 9, 13, 17];
  return { x: ids.reduce((a, i) => a + lm[i].x, 0) / 5, y: ids.reduce((a, i) => a + lm[i].y, 0) / 5 };
}

function drawClearProgress() {
  if (action.clearProgress <= 0) return;
  ctx2d.save();
  for (const h of hands.values()) {
    if (!h.fsm.fist || !h.lm || !h.visible) continue;
    const c = palmCenter(h.lm);
    const r = 0.6 * distance(h.lm[0], h.lm[9]);
    ctx2d.lineWidth = 5;
    ctx2d.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx2d.beginPath();
    ctx2d.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx2d.stroke();
    ctx2d.strokeStyle = '#ffffff';
    ctx2d.shadowColor = '#fda4af';
    ctx2d.shadowBlur = 12;
    ctx2d.beginPath();
    ctx2d.arc(c.x, c.y, r, -Math.PI / 2, -Math.PI / 2 + action.clearProgress * Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.restore();
}

function hoverTargets() {
  const out = [];
  if (!action.allow.edit) return out; // 不能改弦的場景（選單、練習）不顯示抓取提示
  for (const [key, h] of hands) {
    if (!h.visible || !h.pp || h.fsm.pinching || action.role(key) !== 'free') continue;
    if (!showsGrabHint(h.fsm.ratio, h.fsm.state)) continue; // 手指沒在靠近：不提示
    const t = pickForScene(h.pp);
    if (t) out.push(t);
  }
  if (mouse && !mouseGrab && mouseDraftId === null) {
    const t = pickForScene(mouse);
    if (t) out.push(t);
  }
  return out;
}

function drawHud(now) {
  stats.frames++;
  if (now - stats.fpsT >= 1000) {
    stats.fps = (stats.frames * 1000) / (now - stats.fpsT);
    stats.frames = 0;
    stats.fpsT = now;
  }
  if (hud.hidden) return;
  const ps = plucker.stats;
  const short = { index: 'I', middle: 'M', ring: 'R', pinky: 'P' };
  const handLines = [...hands].map(([k, h]) => {
    const fingers = FINGERS.map((f) => (h.fingers[f.name].state === 'extended' ? short[f.name] : '-')).join('');
    return `${k} ${h.fsm.state}/${action.role(k)} r${h.fsm.ratio.toFixed(2)} ${fingers}`;
  });
  const byState = {};
  for (const s of store.all()) byState[s.state] = (byState[s.state] || 0) + 1;
  hud.textContent = [
    `fps ${stats.fps.toFixed(0)}  infer ${stats.inferMs.toFixed(1)} ms (${tracker.delegate ?? '-'}, ${vision.mode ?? '-'})  推論 ${vision.rate}/s${vision.stalls ? `  停擺 ${vision.stalls}` : ''}`,
    `audio out ${(synth.outputLatency * 1000).toFixed(0)} ms  body ${body.ready ? `${(body.ms ?? 0).toFixed(1)} ms` : '-'}`,
    `app ${app.state}  scene ${scene.state}${lesson ? ` lesson ${lesson.state} L${lesson.level}` : ''}`,
    `action ${action.mode}${action.clearProgress ? ` ${(action.clearProgress * 100).toFixed(0)}%` : ''}`,
    ...(handLines.length ? handLines : ['no hands']),
    `strings ${Object.entries(byState).map(([k, v]) => `${k} ${v}`).join(' ') || '-'}`,
    `pluck hit ${ps.hit}`,
    `blocked slow ${ps.slow} gap ${ps.gap} jump ${ps.jump}`,
    `blocked rearm ${ps.disarmed} cooldown ${ps.cooldown}`,
  ].join('\n');
}

// 按鍵測試的 4 個鍵：畫面中間偏下（下方是校正說明框）。判斷成按下去就亮起來，要按的鍵加外框。
// 鍵的位置只跟畫面大小有關，分析紀錄時用同一個算法算回來（存檔裡有畫面大小）
// 空中鋼琴是 8 個鍵（左右手各 4 個，中間留空隙分組）；按鍵測試是 4 個
// 空中鋼琴：連續的 9 個鍵（低 Sol 到 La），手指按在哪個鍵上就是哪個鍵；鍵寬約一根手指的間距
// （實測右手拇指到小指約 339px，平均一根約 85px）。按鍵測試是 4 或 5 個分開的鍵
function pianoKeyRects() {
  const piano = scene.state === 'piano';
  const n = piano ? PIANO_DEGREES.length : PIANO_KEYS;
  const w = piano ? Math.max(52, W * 0.055) : Math.max(56, W * 0.05), gap = piano ? 3 : 8;
  const total = n * w + (n - 1) * gap;
  // 空中鋼琴的鍵放低一點：上方是五線譜
  const x0 = W / 2 - total / 2, top = H * (piano ? 0.53 : 0.45), h = H * 0.17;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (w + gap), y: top, w, h }));
}
// 按鍵偵測（實驗中，見 core/keyPress.js）：判斷成按下去的那個鍵亮 0.25 秒，使用者直接看準不準。
// 每次判斷記一筆在 window.__keyPresses（分析用）
const KEY_FLASH_MS = 250;
const keyFlash = Array(8).fill(-Infinity);
const keyWrong = Array(8).fill(-Infinity); // 照譜練習按錯：那個鍵閃紅色
// 照譜練習（使用者：「兩隻手 8 個鍵 + 照譜練習，讓我能練習」）：進空中鋼琴時開始，彈完 2 秒後從頭再來
let practice = null;
let practiceRestartAt = null;
window.__practice = () => practice; // 除錯：照譜練習的進度、是否在按錯後的等待中
window.__keyPresses = [];
function updateKeyPress(key, h, now) {
  // 按鍵測試和空中鋼琴各用各的偵測器；空中鋼琴用五根（含拇指，鋼琴的五指位置）
  const test = scene.state === 'keyTest';
  if (test) h.keyPressTest ??= new KeyPressDetector({ tips: PIANO_THUMB ? FIVE_TIPS : undefined });
  else h.keyPress5 ??= new KeyPressDetector({ tips: FIVE_TIPS });
  const det = test ? h.keyPressTest : h.keyPress5;
  // 照譜練習：只追蹤譜上要的那根手指（使用者：「如果是中指時，就只追蹤中指的，不然就會漂移按到」）。
  // 其他手指動了不出聲、也不算按錯。FIVE_TIPS 的順序是拇指、食指…小指，剛好是指法號碼減 1
  const want = !test && practice && !practice.done ? songNotes(practice.song)[practice.i] : null;
  const { pressed, depth } = det.update(now, h.lm, { only: want ? want.finger - 1 : null });
  // 空中鋼琴只算放在鍵盤附近的手：畫面角落其他人的手（滑手機）曾被當成按錯（截圖：還沒彈就有兩個鍵變紅）
  if (scene.state === 'piano' && !handNearKeys(h.lm)) return;
  const rects = scene.state === 'piano' ? pianoKeyRects() : null;
  // 太小的手不算（使用者：「為什麼沒有手指也照彈？」）：畫面角落後面的人被誤認成一隻小手，手掌長中位 85px、
  // 一下出現一下消失，又剛好在鍵盤附近的範圍裡。使用者的手掌長 155–255px（recordings/piano-*.json）→ 門檻是鍵寬的 1.4 倍
  if (rects) {
    const palm = Math.hypot(h.lm[9].x - h.lm[0].x, h.lm[9].y - h.lm[0].y);
    if (palm < rects[0].w * 1.4) return;
  }
  const hits = [];
  for (const f of pressed) {
    // 往下量超過一個手掌長是關鍵點在亂跳（那隻假手出現過 1.5–3.6），不是按鍵；實測真的按鍵最大 0.55
    if (depth[f] > 1) continue;
    // 按鍵測試照提示的那隻手對應。照譜練習：譜上要的那根手指按下去就是要按的那個鍵，不看指尖對到哪個鍵
    // （使用者：「移動拇指應該只有拇指鍵有作用，為什麼食指鍵也按到了？」——紀錄裡全是拇指，但拇指尖在 G4、A4、C5 上方）。
    // 自由彈（沒有在照譜）：看按下去的那根指尖按在哪個鍵上
    const k = !rects ? pianoKeyOf(PIANO_HAND, f, { thumb: PIANO_THUMB })
      : want && f === want.finger - 1 ? practice.target
        : keyUnderTip(h.lm[det.tips[f].tip], rects);
    if (k >= 0) hits.push({ f, k }); // 指尖不在鍵上就不算
  }
  // 照譜練習：譜上要的那根手指經過要按的鍵（指尖由上往下穿過鍵的中線）也算按到
  // （使用者：「用中指時，只測中指，以及中指有通過中指的按鍵就行」）。只對要按的那個鍵有效：
  // 移手時穿過別的鍵不算按錯。上一幀太久以前（中間手被擋掉）就不接起來，免得跨很遠的兩點連成一條線
  if (want && rects) {
    const f = want.finger - 1;
    const tip = h.lm[det.tips[f].tip];
    const prev = h.wantTip && h.wantTip.f === f && now - h.wantTip.t < 150 ? h.wantTip : null;
    h.wantTip = { x: tip.x, y: tip.y, f, t: now };
    if (!hits.some((x) => x.f === f) && crossesKey(prev, tip, rects[practice.target])) hits.push({ f, k: practice.target, crossed: true });
  }
  for (const { f, k } of hits) {
    // 按錯就停在原地（使用者：彈錯就先維持那個音不要跳過）；照節奏還沒出現的音按下去不算、不出聲
    const r = scene.state === 'piano' ? practice?.press(k, now) : null;
    if (r === 'early') continue;
    keyFlash[k] = now;
    if (scene.state === 'piano') {
      playPianoKey(k, depth[f]);
      if (r === 'wrong') keyWrong[k] = now;
      if (r === 'done') {
        showPop('完成！', 'good');
        practiceRestartAt = now + 2000;
      }
    }
    window.__keyPresses.push({ t: Math.round(now), hand: key, finger: f, key: k, step: calib.status(now)?.step?.id ?? null, depth: depth.map((d) => +d.toFixed(2)) });
  }
}
// 照譜練習的五線譜（使用者：「鋼琴譜應該也要照正式的來」）：高音譜號、調號、4/4、照時值畫的音符、
// 符桿方向、八分音符橫槓、小節線與終止線；音符上方是鋼琴指法（1 拇指 … 5 小指），左手藍、右手粉紅。
// 彈過的變淡，現在要彈的用那隻手的顏色。兩行各 4 小節
const HAND_COLOR = { L: '#60a5fa', R: '#f472b6' };
const pianoBeatMs = () => 60000 / PIANO_TEMPOS[settings.pianoTempo].bpm;
function drawSongScore() {
  if (scene.state !== 'piano' || !practice) return;
  const song = practice.song;
  const flats = usesFlats('major', settings.root);
  const ks = keySignature(settings.root, flats);
  const gap = 9; // 五線譜線距
  const left = W * 0.12, right = W * 0.88, top = Math.max(H * 0.17, 136), rowH = 96;
  const rows = 2, perRow = Math.ceil(song.bars.length / rows);
  ctx2d.save();
  ctx2d.fillStyle = 'rgba(250, 250, 247, 0.94)'; // 淺色底：五線譜印在白紙上比較好讀
  ctx2d.beginPath();
  ctx2d.roundRect(left, top, right - left, rowH * rows + 12, 14);
  ctx2d.fill();
  const INK = '#1f2937', DONE = 'rgba(31, 41, 55, 0.3)';
  let idx = 0;
  for (let row = 0; row < rows; row++) {
    const bottom = top + 18 + row * rowH + 52; // 第一線（E4）的 y
    const yOf = (step) => bottom - (step * gap) / 2;
    const x0 = left + 18, x1 = right - 18;
    ctx2d.strokeStyle = INK;
    ctx2d.lineWidth = 1;
    for (let l = 0; l < 5; l++) { ctx2d.beginPath(); ctx2d.moveTo(x0, yOf(l * 2)); ctx2d.lineTo(x1, yOf(l * 2)); ctx2d.stroke(); }
    // 高音譜號（G 譜號：圈住第二線 G4）
    ctx2d.fillStyle = INK;
    ctx2d.font = `${gap * 7}px "Apple Symbols", "Noto Music", "Segoe UI Symbol", serif`;
    ctx2d.textAlign = 'left';
    ctx2d.textBaseline = 'alphabetic';
    ctx2d.fillText('𝄞', x0 + 2, yOf(-2) + 2);
    // 調號
    let x = x0 + gap * 4.2;
    ctx2d.font = `${gap * 2.6}px system-ui, sans-serif`;
    ctx2d.textBaseline = 'middle';
    const steps = ks.type === 'flat' ? FLAT_STEPS : SHARP_STEPS;
    for (let k = 0; k < ks.count; k++) { ctx2d.fillText(ks.type === 'flat' ? '♭' : '♯', x, yOf(steps[k]) - (ks.type === 'flat' ? gap * 0.35 : 0)); x += gap * 1.1; }
    // 拍號與速度記號（只在第一行；速度記號照樂譜慣例寫在左上角，跟著設定的速度）
    if (row === 0) {
      ctx2d.font = `700 ${gap * 2.2}px Georgia, serif`;
      ctx2d.textAlign = 'center';
      ctx2d.fillText('4', x + gap, yOf(6));
      ctx2d.fillText('4', x + gap, yOf(2));
      ctx2d.font = '700 14px system-ui, sans-serif';
      ctx2d.textAlign = 'left';
      ctx2d.fillText(`♩ = ${PIANO_TEMPOS[settings.pianoTempo].bpm}`, x0, yOf(12));
      x += gap * 2.6;
    }
    x += gap * 0.8;
    const barW = (x1 - x) / perRow;
    for (let c = 0; c < perRow; c++) {
      const b = row * perRow + c;
      const bar = song.bars[b];
      const bx = x + c * barW;
      let beat = 0;
      const placed = bar.map((note) => {
        const nx = bx + ((beat + 0.45) / 4) * barW;
        beat += note.beats;
        const i = idx++;
        return { note, nx, i, step: staffStep(note, settings.root, flats), key: practice.keys[i] };
      });
      // 八分音符兩兩一組（同一拍）共用符桿方向與橫槓
      const groupOf = (k) => (placed[k].note.beats < 1 ? Math.floor(placed.slice(0, k).reduce((a, p) => a + p.note.beats, 0)) : null);
      placed.forEach((p, k) => {
        const color = p.i < practice.i ? DONE : p.i === practice.i ? HAND_COLOR[p.note.hand] : INK;
        const y = yOf(p.step);
        ctx2d.strokeStyle = color;
        ctx2d.fillStyle = color;
        ctx2d.lineWidth = 1;
        for (const ls of ledgerSteps(p.step)) { ctx2d.beginPath(); ctx2d.moveTo(p.nx - 9, yOf(ls)); ctx2d.lineTo(p.nx + 9, yOf(ls)); ctx2d.stroke(); }
        // 符頭：二分音符空心，其他實心
        ctx2d.beginPath();
        ctx2d.ellipse(p.nx, y, gap * 0.62, gap * 0.45, -0.35, 0, Math.PI * 2);
        ctx2d.lineWidth = 1.6;
        if (p.note.beats >= 2) ctx2d.stroke(); else ctx2d.fill();
        // 符桿：同一組八分音符看整組的平均位置
        const g = groupOf(k);
        const mates = g === null ? [p] : placed.filter((q, j) => groupOf(j) === g);
        const up = stemUp(mates.reduce((a, q) => a + q.step, 0) / mates.length);
        const sx = up ? p.nx + gap * 0.58 : p.nx - gap * 0.58;
        const tipY = up ? Math.min(...mates.map((q) => yOf(q.step))) - gap * 3.4 : Math.max(...mates.map((q) => yOf(q.step))) + gap * 3.4;
        ctx2d.lineWidth = 1.3;
        ctx2d.beginPath(); ctx2d.moveTo(sx, y); ctx2d.lineTo(sx, tipY); ctx2d.stroke();
        p.stem = { sx, tipY, up };
        // 指法（音符上方，照手的顏色；彈過的變淡）
        ctx2d.fillStyle = p.i < practice.i ? DONE : HAND_COLOR[p.note.hand];
        ctx2d.font = `700 ${p.i === practice.i ? 15 : 12}px system-ui, sans-serif`;
        ctx2d.textAlign = 'center';
        ctx2d.fillText(FINGER_SHORT[p.note.finger], p.nx, yOf(12)); // 寫手指名稱（使用者：用手指頭來寫）
        // 延長：二分音符不用另外畫
      });
      // 橫槓
      const groups = new Map();
      placed.forEach((p, k) => { const g = groupOf(k); if (g !== null) groups.set(g, [...(groups.get(g) ?? []), p]); });
      for (const grp of groups.values()) {
        if (grp.length < 2) continue;
        ctx2d.strokeStyle = grp.every((p) => p.i < practice.i) ? DONE : INK;
        ctx2d.lineWidth = gap * 0.5;
        ctx2d.beginPath(); ctx2d.moveTo(grp[0].stem.sx, grp[0].stem.tipY); ctx2d.lineTo(grp.at(-1).stem.sx, grp.at(-1).stem.tipY); ctx2d.stroke();
      }
      // 小節線；全曲最後是終止線（細＋粗）
      const bxEnd = bx + barW;
      ctx2d.strokeStyle = INK;
      ctx2d.lineWidth = 1;
      ctx2d.beginPath(); ctx2d.moveTo(bxEnd, yOf(0)); ctx2d.lineTo(bxEnd, yOf(8)); ctx2d.stroke();
      if (b === song.bars.length - 1) {
        ctx2d.lineWidth = 4;
        ctx2d.beginPath(); ctx2d.moveTo(bxEnd - 3, yOf(0)); ctx2d.lineTo(bxEnd - 3, yOf(8)); ctx2d.stroke();
        ctx2d.lineWidth = 1;
        ctx2d.beginPath(); ctx2d.moveTo(bxEnd - 8, yOf(0)); ctx2d.lineTo(bxEnd - 8, yOf(8)); ctx2d.stroke();
      }
    }
  }
  ctx2d.restore();
}

// 手在不在鍵盤附近：四個指根的中心落在鍵盤左右各多一個鍵寬、上方一個鍵高到鍵頂往下兩個鍵高的範圍裡。
// 實測（recordings/piano-left-live.json）：彈的時候指根中心在鍵的下緣附近（y 477–499，鍵 353–487）
function handNearKeys(lm) {
  const rs = pianoKeyRects();
  const x0 = rs[0].x - rs[0].w, x1 = rs.at(-1).x + 2 * rs[0].w, y0 = rs[0].y - rs[0].h, y1 = rs[0].y + rs[0].h * 2;
  const c = [5, 9, 13, 17].reduce((a, i) => ({ x: a.x + lm[i].x / 4, y: a.y + lm[i].y / 4 }), { x: 0, y: 0 });
  return c.x >= x0 && c.x <= x1 && c.y >= y0 && c.y <= y1;
}

// 空中鋼琴：8 個鍵的音用設定的調的大調（歌是大調寫的）；按得越深越大聲
const currentPianoNotes = () => pianoKeyboardNotes(SCALES.major.steps, settings.root);
function playPianoKey(k, depth) {
  const midi = currentPianoNotes()[k];
  const r = pianoKeyRects()[k];
  const velocity = Math.min(1, 0.45 + depth * 1.5);
  synth.pluck({ freq: midiToFreq(midi), velocity, brightness: 0.6, pan: (r.x + r.w / 2) / W * 1.6 - 0.8, timbre: settings.timbre });
  lastInteractT = performance.now();
}
function drawPianoKeys(now) {
  const piano = scene.state === 'piano';
  let s = null;
  if (!piano) {
    if (scene.state !== 'keyTest' || calib.steps !== PIANO_TEST_STEPS) return;
    s = calib.status(now);
    if (!s || s.phase === 'done') return;
  }
  const notes = piano ? currentPianoNotes() : null;
  // 照譜練習的引導（使用者：「按鍵應該要先引導（變色）讓我知道怎麼按」）：
  // 下一個要按的鍵整個填上那隻手的顏色、寫上指法；再下一個用淡框預告；按錯後的 1 秒鍵變暗（等一下再按）
  const target = piano ? practice?.target ?? null : null;
  const after = piano && practice && !practice.done ? practice.keys[practice.i + 1] ?? null : null;
  const notesOfSong = piano && practice ? songNotes(practice.song) : null;
  const nowNote = notesOfSong && !practice.done ? notesOfSong[practice.i] : null;
  const nextNote = notesOfSong ? notesOfSong[practice.i + 1] ?? null : null;
  const locked = piano && practice?.locked(now);
  ctx2d.save();
  pianoKeyRects().forEach((r, i) => {
    const lit = now - keyFlash[i] < KEY_FLASH_MS;
    const wrong = now - keyWrong[i] < KEY_FLASH_MS * 2;
    // 照節奏：還沒到出現的時間，要按的鍵只畫外框（準備）；時間到才填滿顏色
    const ready = practice?.ready(now) ?? true;
    const guide = target === i && !locked && ready;
    const coming = target === i && !locked && !ready;
    ctx2d.beginPath();
    ctx2d.roundRect(r.x, r.y, r.w, r.h, 8);
    ctx2d.fillStyle = wrong ? '#fca5a5' : lit ? '#fde68a' : locked ? 'rgba(255, 255, 255, 0.3)' : guide ? HAND_COLOR[nowNote.hand] : 'rgba(255, 255, 255, 0.85)';
    ctx2d.fill();
    // 要按的鍵寫「右手／拇指」；還沒開始彈時，起始位置的鍵淡淡寫上該放哪根手指（使用者：用手指頭來寫）
    const home = piano && practice && practice.i === 0 && !practice.done ? homeOfKey(i) : null;
    const label = guide || coming ? nowNote : home; // 還沒到時間也先寫要用哪根手指，讓手先準備
    if (label && !locked) {
      ctx2d.fillStyle = guide ? '#ffffff' : HAND_COLOR[label.hand];
      ctx2d.textAlign = 'center';
      ctx2d.textBaseline = 'middle';
      ctx2d.font = `600 ${guide ? 14 : 12}px system-ui, sans-serif`;
      ctx2d.fillText(HAND_NAMES[label.hand], r.x + r.w / 2, r.y + r.h * 0.22);
      ctx2d.font = `800 ${guide ? 22 : 17}px system-ui, sans-serif`;
      ctx2d.fillText(FINGER_NAMES[label.finger], r.x + r.w / 2, r.y + r.h * 0.45);
      ctx2d.textBaseline = 'alphabetic';
    }
    if (coming) {
      ctx2d.lineWidth = 4;
      ctx2d.strokeStyle = HAND_COLOR[nowNote.hand];
      ctx2d.stroke();
    } else if (after === i && !guide && !locked && ready) {
      ctx2d.lineWidth = 3;
      ctx2d.strokeStyle = HAND_COLOR[nextNote.hand];
      ctx2d.globalAlpha = 0.6;
      ctx2d.stroke();
      ctx2d.globalAlpha = 1;
    }
    if (s && (s.step.key === i || s.step.key === 'all')) {
      ctx2d.lineWidth = 4;
      ctx2d.strokeStyle = '#7dd3fc';
      ctx2d.stroke();
    }
    ctx2d.fillStyle = '#0b0d12';
    ctx2d.font = '700 20px system-ui, sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.fillText(piano ? nameOf(notes[i]) : String(i + 1), r.x + r.w / 2, r.y + r.h - 14);
  });
  ctx2d.restore();
}

function drawCalibration(now) {
  const s = calib.status(now);
  calibEl.hidden = !s;
  if (!s) return;
  if (s.phase === 'done') {
    calibPose.replaceChildren();
    calibText.textContent = `校正完成（${calib.data.length} 筆）`;
    calibBar.style.setProperty('--p', 1);
    calibEl.dataset.phase = 'done';
    return;
  }
  // 示意圖只在換姿勢時重畫
  if (calibPose.dataset.step !== s.step.id) {
    calibPose.innerHTML = s.step.pose ? poseSvg(s.step.pose) : '';
    calibPose.dataset.step = s.step.id;
  }
  const sec = Math.ceil(s.remainingMs / 1000);
  calibText.textContent = s.phase === 'prep' ? `準備：${s.step.text}　${sec}` : `● ${s.step.text}　${sec}`;
  const total = s.phase === 'prep' ? calib.prepMs : calib.recMs;
  calibBar.style.setProperty('--p', Math.min(1, Math.max(0, 1 - s.remainingMs / total)));
  calibEl.dataset.phase = s.phase;
}

// ---- 場景：選單 → 自由演奏／音感冒險（地圖 → 關卡） ----
const MODES = [
  { id: 'free', label: '自由演奏' },
  { id: 'adventure', label: '音感冒險' },
  { id: 'piano', label: '空中鋼琴' },
];
const EXERCISES = { hideSeek, higherLower, pitchMatch, detective, rhythmEcho, beatTap };
// 主要訊息只講「現在要做什麼」，怎麼做放在下面一行小字
const CHOOSE_HINT = { menu: '選擇模式', adventure: '選擇關卡' };
const CHOOSE_HOW = '捏住一條弦的一端，往外拉到圓圈就選定';
// 選項弦要往外多拉多長才算選定
const choiceTarget = () => Math.max(100, 0.15 * W);
const levelById = (id) => LEVELS.find((l) => l.id === id);
// 從開場（title）開始：已授權鏡頭時自動開鏡頭，用手勢按「開始」
const scene = new SceneFSM(
  // keyTest：開發用的按鍵測試（按 G），獨立一個畫面、不出現在選單的弦裡（使用者：「你用另一個模式，你全都放一起了」）
  { menu: [...MODES.map((m) => m.id), 'keyTest'], adventure: LEVELS.map((l) => l.id) },
  (next, prev) => enterScene(next, prev),
  'title',
);
let menuPick = null;   // 撥了選項弦，等音效播完再切換
let lesson = null;     // 進行中的關卡
let exercise = null;   // 關卡內容（出題、判定、作答弦配置）
let lessonPrev = null; // 上一幀的關卡狀態（偵測狀態改變）
let promptQueue = [];  // 題目要播的音 { t, midi, key }
let reveal = null;     // 用完機會時顯示正確長度（拉弦作答的關卡）
let shownQuestion = null;
let unlockedNew = false;
let flashMsg = null;   // 短暫提示（例如撥到還沒解鎖的關卡）
let rhythmTaps = [];   // 節奏回聲：這一次作答撥弦的時刻（手指真正劃過弦的時間）
// 跟著拍子撥：這一題的時間表（performance.now 的毫秒）、這一次的撥弦、延遲校正
let beatRun = null;    // { phraseStart, beatMs, targets（絕對時間）, end }
let beatTaps = [];
let rhythmPromptStart = null; // 節奏回聲：示範開始的時間（時間軸的播放線）
let rhythmShownTaps = [];     // 節奏回聲：剛判定的那一次撥弦（回饋時留在時間軸上比對）
let beatCalib = null;  // 節拍延遲校正中：{ clicks（絕對時間）, taps, end }
const BEAT_OFFSET_KEY = 'air-strings.beatOffsetMs';
let beatOffset = (() => {
  try {
    const v = Number(localStorage.getItem(BEAT_OFFSET_KEY));
    return localStorage.getItem(BEAT_OFFSET_KEY) !== null && Number.isFinite(v) ? v : null;
  } catch { return null; }
})();
const menuDwell = new DwellButton({ dwellMs: 800 });

// ---- 冒險進度（存在瀏覽器裡；讀不到就從頭開始） ----
const PROGRESS_KEY = 'air-strings.progress';
let progress = {};
try {
  progress = normalizeProgress(JSON.parse(localStorage.getItem(PROGRESS_KEY)));
} catch {
  // 私密視窗等情況：從頭開始
}
function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // 存不了也照常運作
  }
}
sceneReady = true;

function enterScene(next, prev) {
  // 換場景：場景固定的弦（選項、作答、再聽一次）直接移除，玩家拉的弦播消失動畫；結束進行中的動作
  for (const s of [...store.all()]) if (s.pinned) store.remove(s.id);
  clearAll();
  action.abort(handsView());
  mouseDraftId = null;
  mouseGrab = null;
  menuPick = null;
  lesson = null;
  exercise = null;
  lessonPrev = null;
  promptQueue = [];
  reveal = null;
  shownQuestion = null;
  flashMsg = null;
  guide.hidden = true;
  pop.hidden = true;
  const isLevel = Boolean(levelById(next));
  if (next === 'menu') buildChoices(MODES.map((m) => ({ ...m })), CHOOSE_HINT.menu);
  if (next === 'adventure') buildMap();
  if (isLevel) startLevel(next);
  // 按鍵測試：畫面上只有 4 個鍵，弦和捏、撥都關掉；離開時停止測試（資料留著）
  if (next === 'keyTest') {
    calib.steps = PIANO_TEST_STEPS;
    calib.prepMs = 4000;
    calib.recMs = 5000; // 按 4 下需要時間
    calib.start(performance.now());
  } else if (prev === 'keyTest' && calib.steps === PIANO_TEST_STEPS) {
    calib.startT = null;
  }
  if (next === 'piano') {
    practice = new SongPractice(TWO_TIGERS, undefined, { beatMs: pianoBeatMs() });
    practiceRestartAt = null;
    panelTitle.textContent = '空中鋼琴';
    panelMsg.textContent = TWO_TIGERS.name;
    panelSub.textContent = '拇指放在 Do，照變色的鍵和手指按'; // 太長會撐寬說明框、蓋到左上的設定列（量過：曾重疊 29px）
  }
  // 各場景開放的動作：自由演奏全開；拉弦作答的關卡只能拉弦；按鍵測試、空中鋼琴全關；其他只能撥弦
  action.allow = next === 'keyTest' || next === 'piano' ? { build: false, edit: false, clear: false }
    : next === 'free' ? { build: true, edit: true, clear: true }
    : next === 'menu' || next === 'adventure' ? { build: false, edit: true, clear: false }
      : { build: exercise?.answerType === 'draft', edit: false, clear: false };
  menuBtn.textContent = isLevel ? '地圖' : '選單';
  updateUi();
}

function fixedString(a, b, props) {
  const id = draftString(a, b, 'scene');
  store.commit(id, performance.now(), 'scene');
  return Object.assign(store.get(id), { pinned: true }, props);
}

const midiFreq = (m) => 440 * 2 ** ((m - 69) / 12);
function setPitch(s, midi) {
  s.midi = midi;
  s.freq = midiFreq(midi);
}

// 選項弦：每個選項一條，由低到高各一個音
function buildChoices(items, msg) {
  const steps = SCALES[settings.scale].steps;
  menuStrings(items, W, H).forEach((m, i) => {
    const it = items[i];
    const s = fixedString(m.a, m.b, {
      choice: m.choice, label: it.label, locked: Boolean(it.locked),
      homeA: { ...m.a }, homeB: { ...m.b }, home: { x: (m.a.x + m.b.x) / 2, y: m.a.y },
    });
    setPitch(s, 60 + settings.root + steps[i % steps.length]);
    if (s.locked) s.color = '#475569';
  });
  panelTitle.textContent = '';
  panelMsg.textContent = msg;
  panelSub.textContent = CHOOSE_HOW;
}

const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// 選定一個選項（捏住往下拉）：亮一下、響一個高音，等音效播完再切換
function choose(s) {
  const now = performance.now();
  menuPick = { choice: s.choice, at: now + 450 };
  s.flashT = now;
  s.pluckT = now;
  s.fx = pluckVisuals(distance(s.a, s.b), 1, W);
  synth.pluck({ freq: s.freq * 2, velocity: 0.7, brightness: 0.7, pan: panFor(s), timbre: 'harp' });
  for (let i = 0; i < 6; i++) spawnBurst(s, { position: (i + 0.5) / 6, velocity: 0.9 });
}

function buildMap() {
  const items = LEVELS.map((l) => {
    const locked = !isUnlocked(progress, l.id);
    const label = `${REGIONS[l.region]}｜${l.name}　${locked ? '（未開放）' : starText(progress[l.id] ?? 0)}`;
    return { id: l.id, label, locked };
  });
  buildChoices(items, CHOOSE_HINT.adventure);
}

function startLevel(id) {
  exercise = EXERCISES[id]({ scale: SCALES[settings.scale].steps, root: settings.root });
  beatCalib = null;
  beatRun = null;
  // 開場說明卡停留 5 秒，讓人看完示範動畫
  lesson = new LessonFSM(exercise, { introMs: 5000 });
  // 跟著拍子撥：還沒校正過延遲就先校正，校正完才開始
  if (exercise.answerType === 'beat' && beatOffset === null) startCalibration();
  else lesson.start(performance.now());
  unlockedNew = false;
  placeReplayString();
}

// 「再聽一次」：橫的、放在上方中間（提示框下面、作答弦上面）。
// 原本直的放在最右邊，手伸過去很容易超出鏡頭畫面（使用者回報）
function placeReplayString() {
  const half = Math.max(90, 0.08 * W);
  const y = H * 0.22;
  const a = { x: W / 2 - half, y }, b = { x: W / 2 + half, y };
  const r = store.all().find((s) => s.replay) ?? fixedString(a, b, { replay: true, label: '再聽一次' });
  r.a = a;
  r.b = b;
}

// 作答弦（撥弦作答的關卡）：依題目配置；長度一樣，不洩漏答案
function placeAnswerStrings(q) {
  for (const s of [...store.all()]) if (s.answerKey !== undefined) store.remove(s.id);
  if (!exercise.layout) return;
  for (const spec of exercise.layout(q, W, H)) {
    const s = fixedString(spec.a, spec.b, { answerKey: spec.key, label: spec.label });
    setPitch(s, spec.midi);
  }
}

const answerStringOf = (key) => store.all().find((s) => s.answerKey === key);

// 視窗大小改變（含手機轉向）：重新擺放選項弦、作答弦與「再聽一次」弦
function relayoutScene() {
  if (scene.state === 'menu' || scene.state === 'adventure') {
    for (const s of [...store.all()]) if (s.choice) store.remove(s.id);
    if (scene.state === 'menu') buildChoices(MODES.map((m) => ({ ...m })), CHOOSE_HINT.menu);
    else buildMap();
  }
  if (lesson) {
    placeReplayString();
    if (shownQuestion) placeAnswerStrings(shownQuestion);
  }
}

// 撥到還沒開放的關卡
function onLockedChoice() {
  flashMsg = { text: '先在前一關拿到星星，這一關才會開放', until: performance.now() + 1800 };
}

// 撥「再聽一次」：作答中重播題目；結算時再玩一次
function onReplayString(now) {
  if (!lesson) return;
  if (lesson.state === 'summary') {
    lesson.start(now);
    lessonPrev = null;
    shownQuestion = null;
    unlockedNew = false;
  } else if (lesson.replay(now)) {
    lessonPrev = null; // 讓 prompt 的進場動作（播放題目）再跑一次
  }
}

function schedulePrompt(now) {
  const q = lesson.question;
  const notes = exercise.promptNotes?.(q) ?? [{ midi: q.target, at: 0 }, { midi: q.target, at: 800 }];
  promptQueue = notes.map((n) => ({ t: now + n.at, midi: n.midi, key: n.key }));
  if (exercise.answerType === 'rhythm') { rhythmPromptStart = now; rhythmShownTaps = []; }
}

function playQueued(now) {
  while (promptQueue.length && promptQueue[0].t <= now) {
    const n = promptQueue.shift();
    const s = n.key !== undefined ? answerStringOf(n.key) : null;
    synth.pluck({ freq: midiFreq(n.midi), velocity: 0.75, brightness: 0.5, pan: s ? panFor(s) : 0, timbre: 'harp' });
    // 播到哪一條，那一條就亮一下
    if (s) {
      s.pluckT = now;
      s.flashT = now;
      s.fx = pluckVisuals(distance(s.a, s.b), 0.6, W);
    }
  }
}

function showPop(text, kind) {
  pop.textContent = text;
  pop.className = kind;
  pop.hidden = false;
  // 重新觸發動畫
  pop.style.animation = 'none';
  void pop.offsetWidth;
  pop.style.animation = '';
  clearTimeout(showPop.timer);
  showPop.timer = setTimeout(() => { pop.hidden = true; }, 1300);
}

function popForResult(res) {
  if (res.correct) showPop('答對了！', 'good');
  else if (res.reveal) showPop('看看正確答案', 'try');
  else showPop('再試一次', 'try');
}

function celebrate(s) {
  setTimeout(() => synth.pluck({ freq: s.freq * 2, velocity: 0.5, brightness: 0.6, pan: panFor(s), timbre: 'harp' }), 160);
  for (let i = 0; i < 6; i++) spawnBurst(s, { position: (i + 0.5) / 6, velocity: 0.8 });
}

// 拉弦作答（捉迷藏、聽音拉弦）
function answerLesson(s) {
  const now = performance.now();
  if (lesson.state !== 'attempt' || exercise.answerType !== 'draft') {
    dissolveString(s.id); // 不是作答時間拉出的弦不算
    return;
  }
  synth.pluck({ freq: s.freq, velocity: 0.6, brightness: 0.5, pan: panFor(s), timbre: 'harp' });
  const res = lesson.answer(s.midi, now);
  s.answer = res.correct ? 'right' : 'wrong';
  popForResult(res);
  if (res.correct) celebrate(s);
  if (res.reveal) {
    const len = (CONFIG.longestFrac * W * rootFrequency(settings.root)) / midiFreq(lesson.question.target);
    reveal = { midi: lesson.question.target, len };
  }
}

// ---- 跟著拍子撥 ----
// 音訊時鐘與 performance.now 在同一刻各讀一次，換算兩邊的時間；聲音輸出、鏡頭、辨識的延遲交給校正量出的總延遲
function audioToPerf(at, audioNow, perfNow) {
  return perfNow + (at - audioNow) * 1000;
}

// 這一題：前置時間後一小節預備拍，接著兩小節（每拍都有節拍聲，小節第一拍重）
function scheduleBeatRun(now) {
  const q = lesson.question;
  const audioNow = synth.time;
  if (audioNow === null) return;
  const beatSec = q.beatMs / 1000;
  const countStart = audioNow + LEAD_MS / 1000;
  for (let i = 0; i < COUNT_IN_BEATS + PHRASE_BEATS; i++) synth.click({ at: countStart + i * beatSec, accent: i % 4 === 0 });
  const phraseStart = audioToPerf(countStart + COUNT_IN_BEATS * beatSec, audioNow, now);
  beatRun = { phraseStart, countStart: phraseStart - COUNT_IN_BEATS * q.beatMs, beatMs: q.beatMs, targets: q.targets.map((t) => phraseStart + t), end: phraseStart + PHRASE_BEATS * q.beatMs + 400 };
  beatTaps = [];
}

function checkBeat(now) {
  const rel = beatTaps.map((t) => t - beatOffset - beatRun.phraseStart).filter((t) => t > -300);
  beatRun = null;
  const res = lesson.answer(rel, now);
  const s = answerStringOf('b');
  if (s) s.answer = res.correct ? 'right' : 'wrong';
  popForResult(res);
  if (res.correct && s) celebrate(s);
}

// 延遲校正：先聽 4 下，再跟著撥 8 下；取每一下與節拍聲差值的中位數
function startCalibration() {
  const now = performance.now();
  const audioNow = synth.time;
  placeAnswerStrings({ midi: 60 + settings.root });
  if (audioNow === null) { beatCalib = { clicks: [], taps: [], end: now + 1000, waiting: true }; return; }
  const beatSec = 60 / 90;
  const start = audioNow + 0.4;
  const clicks = [];
  for (let i = 0; i < 12; i++) {
    synth.click({ at: start + i * beatSec, accent: i % 4 === 0 });
    clicks.push(audioToPerf(start + i * beatSec, audioNow, now));
  }
  beatCalib = { clicks: clicks.slice(4), taps: [], end: clicks[clicks.length - 1] + 800 };
}

function updateCalibration(now) {
  if (now < beatCalib.end) return;
  if (beatCalib.waiting) return startCalibration(); // 聲音還沒開啟：等一下再試
  const off = calibrateOffset(beatCalib.clicks, beatCalib.taps);
  if (off === null) {
    showPop('再試一次', 'try');
    startCalibration();
    return;
  }
  beatOffset = off;
  try { localStorage.setItem(BEAT_OFFSET_KEY, String(Math.round(off))); } catch { /* 存不了就下次再校正 */ }
  beatCalib = null;
  showPop('校正完成', 'good');
  lesson.start(now);
}

// ---- 節奏時間軸（使用者要求：要看得出什麼時候撥）----
const TL_OK = '#86efac', TL_OFF = '#fdba74';

function tapDot(x, y, ok) {
  ctx2d.beginPath();
  ctx2d.arc(x, y, 7, 0, Math.PI * 2);
  ctx2d.fillStyle = ok ? TL_OK : TL_OFF;
  ctx2d.fill();
}

// ---- 節奏譜（節奏回聲）：一條線的節奏譜＋唱名；示範時播放線走過的音符亮起來；作答時你撥的每一下標在上面 ----
const INK = 'rgba(255,255,255,0.9)', LIT = '#fde68a';

function drawNotehead(x, y, color) {
  ctx2d.save();
  ctx2d.translate(x, y);
  ctx2d.rotate(-0.35);
  ctx2d.beginPath();
  ctx2d.ellipse(0, 0, 8, 5.6, 0, 0, Math.PI * 2);
  ctx2d.fillStyle = color;
  ctx2d.fill();
  ctx2d.restore();
}

function drawRest(e, x, y, color) {
  ctx2d.strokeStyle = color;
  ctx2d.fillStyle = color;
  ctx2d.lineWidth = 2.5;
  ctx2d.lineCap = 'round';
  ctx2d.lineJoin = 'round';
  if (e.value === 'h') { ctx2d.fillRect(x - 8, y - 6, 16, 6); return; }   // 二分休止符：坐在線上的小方塊
  if (e.value === 'q') {                                                   // 四分休止符：鋸齒
    ctx2d.beginPath();
    ctx2d.moveTo(x - 3, y - 16); ctx2d.lineTo(x + 4, y - 8); ctx2d.lineTo(x - 3, y);
    ctx2d.lineTo(x + 4, y + 8); ctx2d.quadraticCurveTo(x - 6, y + 6, x, y + 15);
    ctx2d.stroke();
    return;
  }
  // 八分（一個鉤）、十六分（兩個鉤）休止符
  const hooks = e.value === '16' ? 2 : 1;
  ctx2d.beginPath();
  ctx2d.moveTo(x + 5, y - 10); ctx2d.lineTo(x - 2, y + 12);
  ctx2d.stroke();
  for (let k = 0; k < hooks; k++) {
    ctx2d.beginPath();
    ctx2d.arc(x - 3 - k * 2, y - 9 + k * 7, 2.8, 0, Math.PI * 2);
    ctx2d.fill();
  }
}

// 節奏譜卡片（節奏回聲、跟著拍子撥共用）：一條線的節奏譜＋唱名，每小節 4 拍。
// beats：每一下在第幾拍；bars：幾小節；headBeat：播放線在第幾拍（null 不畫）；
// litUpTo：開始拍 ≤ 這個值的音符亮起來（null 都不亮）；taps：[{ beat, ok }] 你撥的位置
function drawRhythmCard({ left, right, top, cardH, beats, bars = 1, headBeat = null, litUpTo = null, taps = [] }) {
  const BAR = 4, total = BAR * bars;
  const staffY = top + cardH * 0.42, tapY = staffY + 26, sylY = top + cardH - 14;
  const xs = left + 46, xe = right - 18;
  const xOf = (beat) => timeToX(beat, 0, total, xs, xe) + 10;
  ctx2d.save();
  // 深色底（疊在小熊、背景上也看得清楚）
  ctx2d.fillStyle = 'rgba(10, 12, 20, 0.78)';
  ctx2d.beginPath();
  ctx2d.roundRect(left, top, right - left, cardH, 14);
  ctx2d.fill();
  // 譜線、頭尾與中間的小節線、4/4 拍號
  ctx2d.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx2d.lineWidth = 1.5;
  ctx2d.beginPath();
  ctx2d.moveTo(xs - 8, staffY); ctx2d.lineTo(xe, staffY);
  ctx2d.moveTo(xs - 8, staffY - 18); ctx2d.lineTo(xs - 8, staffY + 18);
  ctx2d.moveTo(xe, staffY - 18); ctx2d.lineTo(xe, staffY + 18);
  for (let k = 1; k < bars; k++) {
    const x = timeToX(k * BAR, 0, total, xs, xe) - 6; // 跟下一小節第一個音符拉開，才不會看成音符的一部分
    ctx2d.moveTo(x, staffY - 18); ctx2d.lineTo(x, staffY + 18);
  }
  ctx2d.stroke();
  ctx2d.fillStyle = 'rgba(255,255,255,0.75)';
  ctx2d.font = '700 15px system-ui, sans-serif';
  ctx2d.textAlign = 'center';
  ctx2d.fillText('4', left + 24, staffY - 3);
  ctx2d.fillText('4', left + 24, staffY + 14);
  // 每小節各自轉成音符與休止符（休止符不能跨小節）
  const events = [];
  for (let k = 0; k < bars; k++) {
    const inBar = beats.filter((b) => b >= k * BAR - 1e-6 && b < (k + 1) * BAR - 1e-6).map((b) => b - k * BAR);
    const evs = inBar.length ? rhythmToNotation(inBar, BAR)
      : [{ type: 'rest', start: 0, beats: 2, value: 'h' }, { type: 'rest', start: 2, beats: 2, value: 'h' }];
    for (const e of evs) events.push({ ...e, start: e.start + k * BAR });
  }
  const notes = events.filter((e) => e.type === 'note');
  // 同一拍裡的短音符（八分、十六分）用橫槓連起來
  const beams = new Map();
  for (const n of notes) if (n.beats < 1) {
    const k = Math.floor(n.start + 1e-6);
    beams.set(k, [...(beams.get(k) ?? []), n]);
  }
  const lit = (start) => litUpTo !== null && litUpTo >= start;
  const STEM = 34;
  for (const e of events) {
    const x = xOf(e.start);
    const color = lit(e.start) ? LIT : INK;
    if (e.type === 'rest') { drawRest(e, x, staffY, 'rgba(255,255,255,0.75)'); continue; }
    drawNotehead(x, staffY, color);
    ctx2d.strokeStyle = color;
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.moveTo(x + 7, staffY - 1); ctx2d.lineTo(x + 7, staffY - STEM);
    ctx2d.stroke();
    if (e.value === '8.') { ctx2d.beginPath(); ctx2d.arc(x + 14, staffY - 2, 2.2, 0, Math.PI * 2); ctx2d.fillStyle = color; ctx2d.fill(); }
    // 落單的短音符：畫旗（八分一面、十六分兩面）
    const group = beams.get(Math.floor(e.start + 1e-6));
    if (e.beats < 1 && (!group || group.length < 2)) {
      const flags = e.value === '16' ? 2 : 1;
      for (let k = 0; k < flags; k++) {
        ctx2d.beginPath();
        ctx2d.moveTo(x + 7, staffY - STEM + k * 7);
        ctx2d.quadraticCurveTo(x + 18, staffY - STEM + 10 + k * 7, x + 15, staffY - STEM + 20 + k * 7);
        ctx2d.stroke();
      }
    }
    // 唱名
    ctx2d.fillStyle = lit(e.start) ? LIT : 'rgba(255,255,255,0.8)';
    ctx2d.font = '600 14px system-ui, sans-serif';
    ctx2d.fillText(e.syllable, x + 2, sylY);
  }
  // 橫槓：主槓連起整組；十六分音符再加一條短槓
  ctx2d.lineWidth = 4;
  for (const group of beams.values()) {
    if (group.length < 2) continue;
    ctx2d.strokeStyle = lit(group[0].start) ? LIT : INK;
    const xa = xOf(group[0].start) + 7, xb = xOf(group[group.length - 1].start) + 7;
    ctx2d.beginPath();
    ctx2d.moveTo(xa, staffY - STEM); ctx2d.lineTo(xb, staffY - STEM);
    ctx2d.stroke();
    group.forEach((n, i) => {
      if (n.value !== '16') return;
      const x = xOf(n.start) + 7;
      const toward = i > 0 ? -12 : 12;
      ctx2d.beginPath();
      ctx2d.moveTo(x, staffY - STEM + 7); ctx2d.lineTo(x + toward, staffY - STEM + 7);
      ctx2d.stroke();
    });
  }
  if (headBeat !== null && headBeat >= 0) {
    const hx = xOf(Math.min(headBeat, total)) - 4;
    ctx2d.strokeStyle = 'rgba(253, 230, 138, 0.9)';
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.moveTo(hx, staffY - STEM - 8); ctx2d.lineTo(hx, tapY + 10);
    ctx2d.stroke();
  }
  // 你撥的每一下：綠＝對準、橘＝偏掉
  for (const m of taps) if (m.beat >= -0.25 && m.beat <= total) tapDot(xOf(Math.max(0, m.beat)), tapY, m.ok);
  ctx2d.restore();
  return { xOf, staffY };
}

function drawRhythmTimeline(now) {
  if (!lesson || exercise?.answerType !== 'rhythm') return;
  const st = lesson.state;
  if (st !== 'prompt' && st !== 'attempt' && st !== 'feedback') return;
  const q = lesson.question, s = answerStringOf('r');
  if (!q || !s) return;
  // 放在「再聽一次」與作答弦之間
  const cardH = Math.max(112, H * 0.15);
  // 播放線（示範時從示範開始；作答時從你撥的第一下開始），單位換成「拍」
  const headMs = st === 'prompt' && rhythmPromptStart !== null ? now - rhythmPromptStart
    : st === 'attempt' && rhythmTaps.length ? now - rhythmTaps[0] : null;
  const headBeat = headMs === null ? null : headMs / q.beatMs;
  const taps = st === 'attempt' ? rhythmTaps : st === 'feedback' ? rhythmShownTaps : [];
  drawRhythmCard({
    left: s.a.x, right: s.b.x, top: H * 0.385 - cardH / 2, cardH, beats: q.beats, bars: 1, headBeat,
    litUpTo: st === 'prompt' ? headBeat : null,
    taps: tapMarks(q.onsets, taps).map((m) => ({ beat: m.t / q.beatMs, ok: m.ok })),
  });
}

// 跟著拍子撥：看著兩小節的節奏譜，播放線跟著節拍走，走到音符時撥（學樂器的人看譜練習的方式）。
// 譜面不捲動：看譜的人眼睛會先往後讀，捲動的譜要一直追著看。播放線之前的音符亮起來，你撥的位置標在下面。
// 預備拍時在譜的上方顯示 1、2、3、4（跟著節拍聲數）。
function drawBeatTimeline(now) {
  if (!beatRun || !lesson || (lesson.state !== 'prompt' && lesson.state !== 'attempt')) return;
  const q = lesson.question, s = answerStringOf('b');
  if (!q || !s) return;
  const shift = synth.outputLatency * 1000; // 對齊聽到的聲音
  const headBeat = (now - shift - beatRun.phraseStart) / beatRun.beatMs;
  // 兩小節比節奏回聲長一倍，卡片比弦寬，十六分音符才不會擠在一起
  const cardH = Math.max(112, H * 0.15), top = H * 0.385 - cardH / 2;
  const left = W * 0.15, right = W * 0.85;
  const taps = beatTaps.map((tap) => {
    const t = tap - beatOffset;
    return { beat: (t - beatRun.phraseStart) / beatRun.beatMs, ok: beatRun.targets.some((tt) => Math.abs(tt - t) <= 140) };
  });
  drawRhythmCard({ left, right, top, cardH, beats: q.beats, bars: 2, headBeat: headBeat >= 0 ? headBeat : null, litUpTo: headBeat, taps });
  if (headBeat < 0 && headBeat >= -COUNT_IN_BEATS) {
    ctx2d.save();
    ctx2d.fillStyle = '#fde68a';
    ctx2d.font = '800 40px system-ui, sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.fillText(String(Math.floor(headBeat + COUNT_IN_BEATS) + 1), W / 2, top - 14);
    ctx2d.restore();
  }
}

// 目標拍：圓圈往弦的中心縮，縮到弦上的那一刻撥（對齊聽到的聲音：加上音訊輸出延遲）
function drawBeatTargets(now) {
  if (!beatRun || !lesson || (lesson.state !== 'prompt' && lesson.state !== 'attempt')) return;
  const s = answerStringOf('b');
  if (!s) return;
  const cx = (s.a.x + s.b.x) / 2, cy = (s.a.y + s.b.y) / 2;
  const heardShift = synth.outputLatency * 1000;
  ctx2d.save();
  for (const t of beatRun.targets) {
    const dt = t + heardShift - now;
    if (dt < -150 || dt > 1200) continue;
    const r = 14 + Math.max(0, dt) * 0.18;
    ctx2d.globalAlpha = dt < 0 ? Math.max(0, 1 + dt / 150) : Math.min(1, (1200 - dt) / 300);
    ctx2d.strokeStyle = dt < 60 ? '#fde68a' : '#ffffff';
    ctx2d.lineWidth = 3;
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
    ctx2d.stroke();
  }
  ctx2d.restore();
}

// 節奏回聲：撥滿題目的下數就判定；開始撥之後停下來太久也判定（撥太少）
function checkRhythm(now) {
  const q = lesson.question;
  const full = rhythmTaps.length >= q.onsets.length;
  const stalled = rhythmTaps.length > 0 && now - rhythmTaps[rhythmTaps.length - 1] > exercise.waitMs(q);
  if (!full && !stalled) return;
  const res = lesson.answer(rhythmTaps.slice(), now);
  rhythmShownTaps = rhythmTaps.slice();
  rhythmTaps = [];
  const s = answerStringOf('r');
  if (s) s.answer = res.correct ? 'right' : 'wrong';
  popForResult(res);
  if (res.correct && s) celebrate(s);
}

// 撥弦作答（高低比一比、走音大偵探）
function answerPluck(s) {
  const now = performance.now();
  const q = lesson.question;
  const res = lesson.answer(s.answerKey, now);
  s.answer = res.correct ? 'right' : 'wrong';
  popForResult(res);
  if (res.correct) celebrate(s);
  const correctKey = 'answer' in q ? q.answer : q.wrongIndex;
  if (!res.correct && res.reveal) {
    const c = answerStringOf(correctKey);
    if (c) celebrate(c);
  }
  // 高低比一比：作答後讓兩條弦變回真正的長度，看到短的就是高的
  if (exercise.id === 'higherLower' && (res.correct || res.reveal)) {
    // 長度與頻率成反比；比例照真實的，整體縮放到最長一條為畫面高度 60%，避開上方提示
    const ws = ['a', 'b'].map(answerStringOf).filter(Boolean);
    const fLow = Math.min(...ws.map((w) => w.freq));
    for (const w of ws) {
      const len = H * 0.6 * (fLow / w.freq);
      const cx = w.a.x, cy = H * 0.58;
      w.a = { x: cx, y: cy - len / 2 };
      w.b = { x: cx, y: cy + len / 2 };
    }
  }
}

function updateLesson(now) {
  if (!lesson) return;
  lesson.tick(now);
  // 跟著拍子撥：答錯重試時狀態機直接回到作答，但這一關要重新從預備拍開始。
  // 要在下面「偵測狀態改變」之前改：曾經放在後面，排預備拍的程式已經跑過，結果沒有時間表、卡在作答出不來。
  // 另一道保險：作答中卻沒有時間表，也重新開始
  if (exercise.answerType === 'beat' && lesson.state === 'attempt' && (lessonPrev === 'feedback' || (!beatRun && lessonPrev === 'attempt'))) lesson.replay(now);
  if (lesson.state !== lessonPrev) {
    // 離開回饋：清掉玩家拉出的弦
    if (lessonPrev === 'feedback') {
      for (const s of finishedStrings(store.all())) dissolveString(s.id);
      for (const s of store.all()) if (s.answerKey !== undefined) s.answer = undefined;
      reveal = null;
    }
    if (lesson.state === 'prompt') {
      // 新題目才重擺作答弦；「再聽一次」沿用
      if (lesson.question !== shownQuestion) {
        placeAnswerStrings(lesson.question);
        shownQuestion = lesson.question;
      }
      if (exercise.answerType === 'beat') scheduleBeatRun(now);
      else schedulePrompt(now);
    }
    if (lesson.state === 'summary') {
      const id = scene.state;
      const stars = starsFor(lesson.score);
      const nextIdx = LEVELS.findIndex((l) => l.id === id) + 1;
      const wasLocked = nextIdx < LEVELS.length && !isUnlocked(progress, LEVELS[nextIdx].id);
      progress = recordStars(progress, id, stars);
      saveProgress();
      unlockedNew = wasLocked && nextIdx < LEVELS.length && isUnlocked(progress, LEVELS[nextIdx].id);
      for (const s of [...store.all()]) if (s.answerKey !== undefined) store.remove(s.id);
    }
    if (lesson.state === 'attempt') rhythmTaps = [];
    const replayStr = store.all().find((s) => s.replay);
    if (replayStr) replayStr.label = lesson.state === 'summary' ? '再玩一次' : '再聽一次';
    lessonPrev = lesson.state;
  }
  if (exercise.answerType === 'rhythm' && lesson.state === 'attempt') checkRhythm(now);
  if (exercise.answerType === 'beat') {
    if (beatCalib) updateCalibration(now);
    else if (lesson.state === 'attempt' && beatRun && now > beatRun.end) checkBeat(now);
  }
  playQueued(now);
  renderLessonPanel(now);
}

const REPLAY_TIP = '撥上方的「再聽一次」可以再聽一次';
const LEVEL_TEXT = {
  hideSeek: { goal: '有個音躲起來了，照冷熱提示找到它', attempt: '拉弦找出躲起來的音', tip: `越熱越接近，找到就放開。${REPLAY_TIP}` },
  higherLower: { goal: '兩條弦各響一次，撥比較高的那一條', attempt: '哪一條比較高？撥它', tip: REPLAY_TIP },
  pitchMatch: { goal: '聽一個音，拉出一條弦對準它', attempt: '拉出一條弦對準剛才的音', tip: REPLAY_TIP },
  detective: { goal: '旋律裡有一個音走掉了，撥出是哪一條', attempt: '哪一條走音了？撥它', tip: REPLAY_TIP },
  rhythmEcho: { goal: '聽一段節奏，照著在同一條弦上撥一次', attempt: '照剛才的節奏撥', tip: REPLAY_TIP },
  beatTap: { goal: '跟著節拍，圓圈縮到弦上的那一刻撥', attempt: '圓圈縮到弦上就撥', tip: '先響一小節預備拍，接著兩小節要撥' },
};
const HOW_TEXT = {
  draft: '雙手靠近捏住，再拉開成一條弦，放開就是作答',
  pluck: '伸直手指劃過弦，就是選它',
  rhythm: '伸直手指，照剛才的節奏一下一下劃過弦',
  beat: '跟著節拍聲，圓圈縮到弦上的那一刻，伸直手指劃過弦',
};
// 節奏回聲的回饋：先講撥了什麼，再講怎麼改
function rhythmFeedback(r) {
  const again = r.reveal ? '換下一題' : `再聽一次試試（還有 ${r.triesLeft} 次）`;
  if (r.hint === 'count') return `你撥了 ${r.tapped} 下，要撥 ${r.need} 下。${again}`;
  if (r.hint === 'rushing') return `有點趕拍，放慢一點。${again}`;
  if (r.hint === 'dragging') return `有點拖拍，快一點。${again}`;
  return `節奏不太一樣，注意哪裡快、哪裡慢。${again}`;
}
const HOT_COLD = { cold: '冷', warm: '溫溫的', hot: '好熱！', found: '就是這裡！放開' };
const DRAFT_HINTS = {
  tooHigh: (n) => `高了，把弦拉長一點（還有 ${n} 次）`,
  tooLow: (n) => `低了，把弦拉短一點（還有 ${n} 次）`,
};

function renderLessonPanel(now) {
  const l = lesson;
  const id = scene.state;
  const info = levelById(id);
  const text = LEVEL_TEXT[id];
  const total = l.lesson.questions;
  // 作答後題數已經加一；回饋期間仍顯示剛作答的那一題
  const finished = l.state === 'feedback' && (l.result?.correct || l.result?.reveal);
  const qNo = Math.min(finished ? l.n : l.n + 1, total);
  panelTitle.textContent = `${REGIONS[info.region]}｜${info.name}　第 ${qNo} / ${total} 題　等級 ${l.level}`;
  let msg = '';
  let sub = '';
  // 開場：中央說明卡＋示範動畫，上方面板只留標題
  guide.hidden = l.state !== 'intro';
  if (l.state === 'intro') {
    guideTitle.textContent = info.name;
    guideGoal.textContent = text.goal;
    guideHow.textContent = HOW_TEXT[exercise.answerType];
    msg = '準備開始…';
  }
  else if (l.state === 'prompt') msg = exercise.answerType === 'beat' ? '預備…' : '仔細聽…';
  else if (l.state === 'attempt') {
    const draft = store.all().find((s) => s.state === 'drafting');
    msg = draft && exercise.liveHint ? HOT_COLD[exercise.liveHint(l.question, draft.midi)] : text.attempt;
    // 拉弦中：講清楚放開會怎樣、怎麼取消（太短的弦放開不算作答，不扣次數）
    if (draft) sub = distance(draft.a, draft.b) >= minLength() ? '放開就作答。兩手靠回去再放開，可以取消' : '再拉開一點；這樣放開不算作答';
    else sub = text.tip;
  } else if (l.state === 'feedback') {
    const r = l.result;
    const q = l.question;
    if (r.correct) msg = q.target !== undefined ? `答對了！${nameOf(q.target)}` : '答對了！';
    else if (exercise.answerType === 'draft') msg = r.reveal ? `正確是 ${nameOf(q.target)}，虛線是它的長度` : DRAFT_HINTS[r.hint](r.triesLeft);
    else if (exercise.answerType === 'rhythm') msg = rhythmFeedback(r);
    else if (exercise.answerType === 'beat') msg = `完美 ${r.perfect}、不錯 ${r.good}、沒撥到 ${r.miss}。${r.reveal ? '換下一題' : `再來一次（還有 ${r.triesLeft} 次）`}`;
    else if (!r.reveal) msg = `不對喔，再聽一次想想看（還有 ${r.triesLeft} 次）`;
    else if (id === 'higherLower') msg = `比較高的是「${q.answer === 'a' ? '第一個' : '第二個'}」。看，短的弦音比較高`;
    else msg = `走音的是第 ${q.wrongIndex + 1} 條`;
  } else if (l.state === 'summary') {
    const stars = starsFor(l.score);
    panelTitle.textContent = `${info.name}　${starText(stars)}`;
    msg = `答對 ${l.score.correct} / ${l.score.total} 題${unlockedNew ? '，下一關開放了！' : ''}`;
    sub = '撥上方的「再玩一次」，或把食指停在「地圖」上回去選關';
  }
  // 跟著拍子撥：校正中
  if (beatCalib) {
    msg = '跟著節拍撥弦';
    sub = '先聽 4 下，再跟著撥 8 下，量出你的延遲（只要做一次）';
  }
  panelMsg.textContent = msg;
  panelSub.textContent = sub;
}

// 選單／地圖上的短暫提示
function renderFlash(now) {
  if (lesson) return;
  if (!flashMsg) return;
  if (now >= flashMsg.until) {
    flashMsg = null;
    panelMsg.textContent = CHOOSE_HINT[scene.state] ?? CHOOSE_HINT.menu;
    return;
  }
  panelMsg.textContent = flashMsg.text;
}

// 有沒有在操作：撥弦、捏住、滑鼠拉弦都算（閒置太久就重播示範）
let lastInteractT = 0;
const IDLE_DEMO_MS = 4000;

function drawDemo(now) {
  if (!lesson || !exercise) return;
  const inIntro = lesson.state === 'intro';
  const idle = lesson.state === 'attempt' && now - Math.max(lesson.since, lastInteractT) > IDLE_DEMO_MS;
  if (!inIntro && !idle) return;
  if (exercise.answerType === 'draft') drawPullDemo(now, W / 2, H * 0.72);
  else {
    const first = store.all().find((s) => s.answerKey !== undefined);
    const x = first ? first.a.x : W / 2;
    const y = first ? (first.a.y + first.b.y) / 2 : H * 0.72;
    if (!first) demoString(x, y);
    drawPluckDemo(now, x, y);
  }
}

function demoString(x, y) {
  ctx2d.save();
  ctx2d.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx2d.lineWidth = 3;
  ctx2d.beginPath();
  ctx2d.moveTo(x, y - 70);
  ctx2d.lineTo(x, y + 70);
  ctx2d.stroke();
  ctx2d.restore();
}

function demoDot(x, y, r, alpha, pinched) {
  ctx2d.beginPath();
  ctx2d.arc(x, y, r, 0, Math.PI * 2);
  ctx2d.fillStyle = pinched ? `rgba(255,255,255,${alpha})` : `rgba(253,224,71,${alpha})`;
  ctx2d.shadowColor = '#ffffff';
  ctx2d.shadowBlur = 16;
  ctx2d.fill();
  ctx2d.shadowBlur = 0;
}

// 雙手靠近 → 捏住 → 拉開成一條弦
function drawPullDemo(now, cx, cy) {
  const p = (now % 2600) / 2600;
  const ease = (t) => t * t * (3 - 2 * t);
  const far = Math.min(0.2 * W, 260);
  let half, pinched = false, alpha = 1, line = false, caption = '雙手靠近';
  if (p < 0.25) half = 90 - ease(p / 0.25) * 76;
  else if (p < 0.38) { half = 14; pinched = true; caption = '捏住'; }
  else if (p < 0.82) { half = 14 + ease((p - 0.38) / 0.44) * (far - 14); pinched = true; line = true; caption = '拉開'; }
  else { half = far; pinched = true; line = true; alpha = 1 - (p - 0.82) / 0.18; caption = '放開'; }
  ctx2d.save();
  ctx2d.globalAlpha = alpha;
  if (line) {
    ctx2d.setLineDash([8, 8]);
    ctx2d.strokeStyle = '#ffffff';
    ctx2d.lineWidth = 3;
    ctx2d.beginPath();
    ctx2d.moveTo(cx - half, cy);
    ctx2d.lineTo(cx + half, cy);
    ctx2d.stroke();
    ctx2d.setLineDash([]);
  }
  demoDot(cx - half, cy, pinched ? 11 : 9, 0.95, pinched);
  demoDot(cx + half, cy, pinched ? 11 : 9, 0.95, pinched);
  label(caption, cx, cy + 44, '#ffffff', 24);
  ctx2d.restore();
}

// 手指劃過弦
function drawPluckDemo(now, x, y) {
  const p = (now % 1800) / 1800;
  const t = Math.min(1, p / 0.6);
  const fx = x - 110 + t * 220;
  ctx2d.save();
  ctx2d.globalAlpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
  // 軌跡
  ctx2d.strokeStyle = 'rgba(253,224,71,0.5)';
  ctx2d.lineWidth = 6;
  ctx2d.lineCap = 'round';
  ctx2d.beginPath();
  ctx2d.moveTo(x - 110, y);
  ctx2d.lineTo(fx, y);
  ctx2d.stroke();
  demoDot(fx, y, 12, 1, false);
  label('劃過弦', x, y + 96, '#ffffff', 24);
  ctx2d.restore();
}

// 選項弦兩端外側的目標圓圈位置（放不進畫面的那一側為 null）
function choiceRings(s) {
  const t = choiceTarget();
  const len = distance(s.homeA, s.homeB) || 1;
  const ux = (s.homeB.x - s.homeA.x) / len, uy = (s.homeB.y - s.homeA.y) / len;
  const fits = (p) => (p.x > 20 && p.x < W - 20 ? p : null);
  // 只畫一個圓圈：右側放得下就畫右側；放不下（手機）才畫左側。兩端都可以拉
  const b = fits({ x: s.homeB.x + ux * t, y: s.homeB.y + uy * t });
  return { b, a: b ? null : fits({ x: s.homeA.x - ux * t, y: s.homeA.y - uy * t }) };
}

function drawChoiceTargets() {
  for (const s of store.all()) {
    if (!s.choice || s.locked || s.state === 'dissolving') continue;
    const held = s.state === 'held';
    for (const [part, p] of Object.entries(choiceRings(s))) {
      if (!p) continue;
      ctx2d.save();
      ctx2d.strokeStyle = held ? '#fde68a' : 'rgba(255,255,255,0.45)';
      ctx2d.lineWidth = 3;
      ctx2d.setLineDash([5, 6]);
      ctx2d.beginPath();
      ctx2d.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
      // 只有正在被拉的那一側顯示進度
      if (held && s.stretch > 0 && s.stretchPart === part) {
        ctx2d.strokeStyle = '#fde68a';
        ctx2d.lineWidth = 5;
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 16, -Math.PI / 2, -Math.PI / 2 + s.stretch * Math.PI * 2);
        ctx2d.stroke();
      }
      ctx2d.restore();
    }
  }
}

function drawReveal() {
  if (!reveal) return;
  const cx = W / 2, y = H * 0.72;
  ctx2d.save();
  ctx2d.setLineDash([10, 8]);
  ctx2d.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx2d.lineWidth = 3;
  ctx2d.beginPath();
  ctx2d.moveTo(cx - reveal.len / 2, y);
  ctx2d.lineTo(cx + reveal.len / 2, y);
  ctx2d.stroke();
  ctx2d.restore();
  label(nameOf(reveal.midi), cx - reveal.len / 2 - 28, y, '#ffffff', 16);
}

// 右上角「選單」：伸直的食指尖停在上面 0.8 秒
function updateMenuButton(now) {
  if (menuBtn.hidden) return;
  const { progress, fired } = menuDwell.update(fingertipInside(menuBtn), now);
  menuBtn.style.setProperty('--p', progress.toFixed(3));
  if (fired) scene.send('back');
}

// 開場「開始」：伸直的食指尖停在上面 0.8 秒（或點一下）
const startDwell = new DwellButton({ dwellMs: 800 });
function updateStartButton(now) {
  if (scene.state !== 'title' || app.state !== 'camera') return;
  const { progress, fired } = startDwell.update(fingertipInside(startBtn), now);
  startBtn.style.setProperty('--p', progress.toFixed(3));
  if (fired) beginPlay();
}

function fingertipInside(el, pad = 12) {
  const r = el.getBoundingClientRect();
  for (const h of hands.values()) {
    const p = h.tips?.index;
    if (!h.visible || !p || h.fingers.index.state !== 'extended') continue;
    if (p.x >= r.left - pad && p.x <= r.right + pad && p.y >= r.top - pad && p.y <= r.bottom + pad) return true;
  }
  return false;
}

// 從開場進入選單；用手勢開始時瀏覽器可能還擋著聲音，需要點一下解除
function beginPlay() {
  if (!scene.send('start')) return;
  ensureSound();
}

async function ensureSound() {
  if (await synth.resume()) return;
  soundHint.hidden = false;
  const unlock = async () => {
    if (await synth.resume()) {
      soundHint.hidden = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

let lastFrameT = performance.now();
// 每幀的工作出錯時只記錄、不讓迴圈停下：曾經一個錯誤讓迴圈停掉，畫面凍結、追蹤也停了，
// 從外面看起來就是「手不見了」（切換畫面模式時，人像初始化與手部初始化的時序衝突）
let loopErrors = 0;
function loop() {
  requestAnimationFrame(loop);
  try {
    frame();
  } catch (err) {
    loopErrors++;
    if (loopErrors <= 3) console.error('frame failed', err); // 每幀都出錯時不要洗版
  }
}

function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrameT) / 1000);
  lastFrameT = now;
  processHands(now);
  store.tick(now);
  if (menuPick && now >= menuPick.at) {
    const choice = menuPick.choice;
    menuPick = null;
    scene.send(`select:${choice}`);
  }
  updateLesson(now);
  updateBeat();
  renderFlash(now);
  updateMenuButton(now);
  updateStartButton(now);
  drawBackground();
  const hovers = hoverTargets();
  for (const s of store.all()) drawString(s, now, hovers.some((t) => t.stringId === s.id && t.part === 'body'));
  for (const t of hovers) drawHandles(t);
  drawEffects(dt);
  drawReveal();
  drawChoiceTargets();
  drawDemo(now);
  drawStartZones();
  drawHands();
  drawClearProgress();
  drawBeat();
  drawBeatTargets(now);
  drawRhythmTimeline(now);
  drawBeatTimeline(now);
  drawHud(now);
  if (practiceRestartAt !== null && now >= practiceRestartAt) { practice?.restart(); practiceRestartAt = null; }
  drawSongScore();
  drawPianoKeys(now);
  drawCalibration(now);
}

// ---- 滑鼠試玩：Shift + 拖曳拉弦、拖曳端點或弦身改弦、移動滑鼠撥弦 ----
// 滑鼠也遵守弦的擁有權（擁有者 'mouse'），不會和手搶同一條弦
let mouse = null;
let mouseDraftId = null;
let mouseGrab = null;
canvas.addEventListener('pointerdown', (e) => {
  if (app.state !== 'camera' && app.state !== 'mouse') return;
  // 鎖定指標：游標拖到視窗外放開時，仍然收得到 pointerup（拖出畫面刪除靠這個）
  canvas.setPointerCapture(e.pointerId);
  lastInteractT = performance.now();
  const p = { x: e.clientX, y: e.clientY };
  if (e.shiftKey) {
    if (action.allow.build) mouseDraftId = draftString(p, p, 'mouse');
  } else if (action.allow.edit) {
    const target = pickForScene(p);
    if (target && store.hold(target.stringId, 'mouse')) mouseGrab = target;
  }
  plucker.forget('mouse');
});
canvas.addEventListener('pointermove', (e) => {
  const p = { x: e.clientX, y: e.clientY };
  mouse = p;
  if (mouseDraftId !== null) {
    const s = store.get(mouseDraftId);
    if (s) moveDraft(mouseDraftId, s.a, p);
  } else if (mouseGrab) {
    dragString(mouseGrab.stringId, mouseGrab, p);
  } else if (app.state === 'camera' || app.state === 'mouse') {
    handlePlucks('mouse', p, performance.now());
  }
});
function endMouse() {
  if (mouseDraftId !== null) commitDraft(mouseDraftId, 'mouse');
  if (mouseGrab) releaseString(mouseGrab.stringId, 'mouse');
  mouseDraftId = null;
  mouseGrab = null;
  plucker.forget('mouse');
}
canvas.addEventListener('pointerup', endMouse);
canvas.addEventListener('pointercancel', endMouse);
canvas.addEventListener('pointerleave', () => {
  mouse = null;
  plucker.forget('mouse');
});

// ---- 啟動 ----
// skipTitle：第一次使用時按下授權就算開始（或點了「開始」）→ 開完鏡頭直接進選單
//            已授權過 → 停在開場，等手勢按「開始」
async function start(skipTitle) {
  if (!app.send('start')) return;
  try {
    await synth.init();
  } catch (err) {
    console.error('audio init failed', err);
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, facingMode: 'user' },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    await vision.init();
    app.send('cameraReady');
    if (needsBody()) vision.initBody().catch((err) => console.error('body tracker init failed', err));
  } catch (err) {
    console.error('camera/tracking init failed', err);
    app.send('cameraFailed');
  }
  // 授權即開始、點擊開始，或鏡頭失敗（滑鼠模式沒有手勢可用）：直接進選單
  if (skipTitle || app.state === 'mouse') beginPlay();
}

// 一進頁面就開鏡頭：
//   已授權 → 停在開場等手勢開始
//   還沒授權 → 跳出授權視窗，按下允許就算開始（使用者要求：授權開始就算了）
//   已拒絕 → 不再要求，留著「開始」按鈕（點了會進滑鼠模式）
async function autoStart() {
  let perm = 'unknown';
  try {
    perm = (await navigator.permissions.query({ name: 'camera' })).state;
  } catch {
    // 不支援查詢權限的瀏覽器：照樣嘗試開鏡頭
  }
  if (perm === 'denied') return;
  start(perm !== 'granted');
}

startBtn.addEventListener('click', () => {
  if (app.state === 'intro') start(true);
  else if (scene.state === 'title') beginPlay();
});
autoStart();
menuBtn.addEventListener('click', () => scene.send('back'));
clearBtn.addEventListener('click', clearFromUi);
// ---- 節拍量化與循環錄音（自由演奏）：見 core/beat.js ----
// 時間一律用音訊時鐘；每幀把未來 BEAT_LOOKAHEAD 秒內的節拍聲與循環重播交給音訊執行緒，由它照取樣點準時發聲
const BEAT_LOOKAHEAD = 0.12;
let beat = null; // { bpm, start（第 0 格的音訊時間）, next（下一個還沒排的格子）}
const looper = new LoopRecorder();

function stopBeat() {
  beat = null;
  looper.clear();
}

const beatSlotAt = (time) => Math.floor((time - beat.start) / slotSec(beat.bpm));

function updateBeat() {
  const bpm = TEMPOS[settings.tempo].bpm;
  const now = synth.time;
  if (!bpm || scene.state !== 'free' || now === null) {
    if (beat) stopBeat();
    return;
  }
  beat ??= { bpm, start: now + 0.15, next: 0 };
  looper.tick(beatSlotAt(now));
  const to = beatSlotAt(now + BEAT_LOOKAHEAD) + 1;
  const g = slotSec(beat.bpm);
  for (const c of clicksBetween(beat.next, to)) synth.click({ at: beat.start + c.slot * g, accent: c.accent });
  for (const ev of looper.due(Math.max(0, beat.next), to)) synth.pluck({ ...ev.note, at: beat.start + ev.slot * g });
  beat.next = Math.max(beat.next, to);
}

// 畫面上方中央：4 個節拍點，以及錄音狀態
function drawBeat() {
  if (!beat || synth.time === null) return;
  // 畫面跟聽到的聲音對齊：扣掉音訊輸出的延遲
  const heard = synth.time - synth.outputLatency;
  if (heard < beat.start) return;
  const slot = beatSlotAt(heard);
  const beatInBar = Math.floor((slot % SLOTS_PER_BAR) / SLOTS_PER_BEAT);
  ctx2d.save();
  for (let i = 0; i < 4; i++) {
    ctx2d.beginPath();
    ctx2d.arc(W / 2 + (i - 1.5) * 26, 28, i === beatInBar ? 7 : 5, 0, Math.PI * 2);
    ctx2d.fillStyle = i === beatInBar ? (i === 0 ? '#fda4af' : '#ffffff') : 'rgba(255,255,255,0.3)';
    ctx2d.fill();
  }
  let text = '';
  if (looper.state === 'armed') text = '下一小節開始錄音';
  else if (looper.state === 'recording') text = `錄音中　第 ${looper.bar(slot)} / 2 小節`;
  else if (looper.layers.length) text = `循環 ${looper.layers.length} 層`;
  if (text) {
    ctx2d.font = '600 15px system-ui, sans-serif';
    ctx2d.textAlign = 'center';
    ctx2d.fillStyle = looper.state === 'idle' ? 'rgba(255,255,255,0.8)' : '#fca5a5';
    ctx2d.fillText(text, W / 2, 58);
  }
  ctx2d.restore();
}

// ---- 按鍵：一張指令表，按鍵、M 功能選單、H 按鍵說明共用 ----
const PUPPET_DEBUG_NAMES = { false: '關', 1: '半透明', 2: '只看量測線' };
const COMMANDS = [
  { key: 'C', label: () => '清空所有弦', available: () => scene.state === 'free', run: clearFromUi },
  { key: 'K', label: () => '手勢校正', run: () => {
    // 準備 4 秒（看示意圖、擺好姿勢）、記錄 2 秒：使用者回報記錄太長、換下一個姿勢太快
    calib.steps = CALIBRATION_STEPS_ALL;
    calib.prepMs = 4000;
    calib.recMs = 2000;
    calib.start(performance.now());
  } },
  { key: 'J', label: () => '捏合測試', run: () => {
    calib.steps = PINCH_TEST_STEPS;
    calib.prepMs = 4000;
    calib.recMs = 4000; // 動一動其他手指需要時間
    calib.start(performance.now());
  } },
  { key: 'F', label: () => '手指方向測試', run: () => {
    calib.steps = FINGER_TEST_STEPS;
    calib.prepMs = 4000;
    calib.recMs = 3000;
    calib.start(performance.now());
  } },
  // 先回到選擇模式，再進按鍵測試畫面（已經在裡面就重新開始）
  { key: 'G', label: () => '按鍵測試（四個鍵）', available: () => scene.state !== 'title', run: () => {
    if (scene.state === 'keyTest') { enterScene('keyTest', 'keyTest'); return; }
    while (scene.state !== 'menu' && scene.send('back'));
    scene.send('select:keyTest');
  } },
  // 除錯畫面輪流切換 關 → 小熊半透明 → 只有量測線（不畫小熊）
  { key: 'P', label: () => `玩偶量測線：${PUPPET_DEBUG_NAMES[puppetDebug]}`, run: () => {
    puppetDebug = puppetDebug === false ? 1 : puppetDebug === 1 ? 2 : false;
  } },
  { key: 'L', label: () => '錄一段循環（2 小節）', available: () => !!beat && looper.state === 'idle', run: () => looper.arm(beatSlotAt(synth.time)) },
  { key: 'X', label: () => '清除循環', available: () => looper.layers.length > 0 || looper.state !== 'idle', run: () => looper.clear() },
  { key: 'O', label: () => '重新校正節拍延遲（換耳機或喇叭後）', available: () => scene.state === 'beatTap', run: () => {
    beatOffset = null;
    try { localStorage.removeItem(BEAT_OFFSET_KEY); } catch { /* 忽略 */ }
    startLevel('beatTap');
  } },
  { key: 'S', label: () => '存下剛才的紀錄（約 30 秒）', run: saveDiagSnapshot },
  { key: 'D', label: () => `除錯資訊：${hud.hidden ? '關' : '開'}`, run: () => {
    hud.hidden = !hud.hidden;
    plucker.resetStats();
  } },
];
// 存下剛才約 30 秒的除錯紀錄：環狀紀錄會被新資料覆蓋，測完要趕快存（曾因此遺失兩次測試資料）。
// - 下載成檔案（給使用者保存）
// - 同時在頁面裡留一份快照（window.__snapshots，最多 5 份，重新載入才清掉），分析時從這裡讀
// - 附上畫布與鏡頭尺寸：關鍵點是畫布座標，換算回鏡頭畫面要用到
window.__snapshots = [];
function saveDiagSnapshot() {
  const now = new Date();
  const snap = {
    at: now.toISOString(),
    canvas: { W, H },
    video: { width: video.videoWidth, height: video.videoHeight },
    diag: diag.slice(),
    calib: calib.data.slice(),
    incidents: incidents.done.slice(),
  };
  window.__snapshots.push(snap);
  if (window.__snapshots.length > 5) window.__snapshots.shift();
  const pad = (n) => String(n).padStart(2, '0');
  const name = `diag-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`;
  const url = URL.createObjectURL(new Blob([JSON.stringify(snap)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showPop('已存下剛才的紀錄', 'good');
}

// 說明裡另外列出的操作（不是指令，不能從選單點）
const OTHER_KEYS = [
  ['M', '打開或關閉功能選單'],
  ['H', '打開或關閉按鍵說明'],
  ['Esc', '關閉'],
  ['Shift＋拖曳', '用滑鼠拉一條弦'],
  ['拖曳', '拖弦的一端拉長縮短，拖弦身移動'],
];

const keysEl = document.getElementById('keys');
keysBtn.addEventListener('click', () => openKeys('menu'));
const keysTitle = document.getElementById('keys-title');
const keysList = document.getElementById('keys-list');
const keysFoot = document.getElementById('keys-foot');
let keysMode = null; // 'menu' | 'help' | null

function kbd(text) {
  const k = document.createElement('kbd');
  k.textContent = text;
  return k;
}

function renderKeys() {
  keysList.replaceChildren();
  if (keysMode === 'menu') {
    keysTitle.textContent = '功能';
    for (const c of COMMANDS) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = c.available ? !c.available() : false;
      const span = document.createElement('span');
      span.textContent = c.label();
      btn.append(span, kbd(c.key));
      btn.addEventListener('click', () => { c.run(); closeKeys(); });
      li.append(btn);
      keysList.append(li);
    }
    keysFoot.textContent = '按 H 看所有按鍵，按 Esc 關閉';
  } else {
    keysTitle.textContent = '按鍵說明';
    const rows = [...COMMANDS.map((c) => [c.key, c.label()]), ...OTHER_KEYS];
    for (const [key, text] of rows) {
      const li = document.createElement('li');
      const row = document.createElement('div');
      row.className = 'row';
      const span = document.createElement('span');
      span.textContent = text;
      row.append(span, kbd(key));
      li.append(row);
      keysList.append(li);
    }
    keysFoot.textContent = '按 Esc 關閉';
  }
}

function openKeys(mode) {
  keysMode = keysMode === mode ? null : mode; // 再按一次同一個鍵就關閉
  keysEl.hidden = keysMode === null;
  if (keysMode) renderKeys();
}

function closeKeys() {
  keysMode = null;
  keysEl.hidden = true;
}

window.addEventListener('keydown', (e) => {
  // 在下拉選單裡打字是選項目，不是按鍵指令
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (key === 'M') return openKeys('menu');
  if (key === 'H') return openKeys('help');
  if (key === 'Escape') return closeKeys();
  const cmd = COMMANDS.find((c) => c.key === key);
  if (!cmd || (cmd.available && !cmd.available())) return;
  cmd.run();
  if (keysMode) renderKeys(); // 面板開著時更新狀態（例如除錯資訊開／關）
});

requestAnimationFrame(loop);

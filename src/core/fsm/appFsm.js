// 遊戲狀態機：intro → loading → camera（鏡頭模式）／ mouse（鏡頭失敗時的滑鼠模式）
const TRANSITIONS = {
  intro: { start: 'loading' },
  loading: { cameraReady: 'camera', cameraFailed: 'mouse' },
  camera: { cameraLost: 'mouse' },
  mouse: {},
};

export class AppFSM {
  constructor(onChange = () => {}) {
    this.state = 'intro';
    this.onChange = onChange;
  }
  send(event) {
    const next = TRANSITIONS[this.state]?.[event];
    if (!next) return false;
    const prev = this.state;
    this.state = next;
    this.onChange(next, prev);
    return true;
  }
}

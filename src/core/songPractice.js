// 照譜練習（使用者：「讓我能練習」）：一次等一個音，按對才往下走，按錯停在原地（不催、不跳過）。
// 曾經讓無名指與小指互相按錯也算對（實測約三成混淆，見 core/keyPress.js），結果按錯也往下跳
// （重播 recordings/piano-song-presses.json：開頭與最後一句共 3 次）。使用者：「彈錯就先維持那個音不要跳過」→ 拿掉。
import { songNotes, degreeOf } from './songs.js';
import { PIANO8_DEGREES } from './piano.js';

// 按錯後 lockMs 內按什麼都不算（使用者：「一直亂按就過了，這樣不對吧」，選了停 1 秒）。
// 不用「這一小節重來」：無名指和小指本來就約三成會被判混，太嚴格會一直被誤判卡住
export class SongPractice {
  constructor(song, degrees = PIANO8_DEGREES, { lockMs = 1000 } = {}) {
    this.lockMs = lockMs;
    this.lockedUntil = -Infinity;
    this.mistakes = 0;
    this.song = song;
    this.notes = songNotes(song);
    this.keys = this.notes.map((note) => degrees.indexOf(degreeOf(note)));
    if (this.keys.includes(-1)) throw new Error(`${song.name} 有鍵盤上沒有的音`);
    this.i = 0;
  }

  get done() {
    return this.i >= this.notes.length;
  }

  // 現在要按的鍵（彈完是 null）
  get target() {
    return this.done ? null : this.keys[this.i];
  }

  locked(t) {
    return t < this.lockedUntil;
  }

  // 'ok'：按對、往下一個；'done'：最後一個也按對了；'wrong'：按錯，停在原地並停 lockMs；
  // 'locked'：按錯後的等待時間內，不算；'idle'：已彈完
  press(key, t) {
    if (this.done) return 'idle';
    if (this.locked(t)) return 'locked';
    if (key !== this.keys[this.i]) {
      this.lockedUntil = t + this.lockMs;
      this.mistakes++;
      return 'wrong';
    }
    this.i++;
    return this.done ? 'done' : 'ok';
  }

  restart() {
    this.i = 0;
    this.lockedUntil = -Infinity;
    this.mistakes = 0;
  }
}

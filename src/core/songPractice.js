// 照譜練習（使用者：「讓我能練習」）：一次等一個音，按對才往下走，按錯停在原地（不催、不跳過）。
// 曾經讓無名指與小指互相按錯也算對（實測約三成混淆，見 core/keyPress.js），結果按錯也往下跳
// （重播 recordings/piano-song-presses.json：開頭與最後一句共 3 次）。使用者：「彈錯就先維持那個音不要跳過」→ 拿掉。
import { songNotes, degreeOf } from './songs.js';
import { PIANO_DEGREES } from './piano.js';

// 按錯後 lockMs 內按什麼都不算（使用者：「一直亂按就過了，這樣不對吧」，選了停 1 秒）。
// 不用「這一小節重來」：無名指和小指本來就約三成會被判混，太嚴格會一直被誤判卡住
// 照節奏出現（使用者：「要依照旋律出現」，選了「節奏提示＋等我按」）：按對一個音之後，下一個音照剛彈的那個音的時值
// （四分音符 1 拍、八分音符半拍、二分音符 2 拍）才出現；還沒出現前按下去不算（'early'）。出現後一直等，按對才往下
export class SongPractice {
  constructor(song, degrees = PIANO_DEGREES, { lockMs = 1000, beatMs = 750 } = {}) {
    this.lockMs = lockMs;
    this.beatMs = beatMs; // 每分鐘 80 拍
    this.readyAt = -Infinity; // 現在這個音什麼時候出現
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

  // 現在這個音出現了沒（照節奏）
  ready(t) {
    return t >= this.readyAt;
  }

  // 'ok'：按對、往下一個；'done'：最後一個也按對了；'wrong'：按錯，停在原地並停 lockMs；
  // 'locked'：按錯後的等待時間內，不算；'early'：這個音還沒出現（照節奏），不算；'idle'：已彈完
  press(key, t) {
    if (this.done) return 'idle';
    if (this.locked(t)) return 'locked';
    if (!this.ready(t)) return 'early';
    if (key !== this.keys[this.i]) {
      this.lockedUntil = t + this.lockMs;
      this.mistakes++;
      return 'wrong';
    }
    this.readyAt = t + this.notes[this.i].beats * this.beatMs; // 剛彈的音有幾拍，下一個音就等幾拍
    this.i++;
    return this.done ? 'done' : 'ok';
  }

  restart() {
    this.i = 0;
    this.readyAt = -Infinity;
    this.lockedUntil = -Infinity;
    this.mistakes = 0;
  }
}

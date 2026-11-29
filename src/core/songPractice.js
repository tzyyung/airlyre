// 照譜練習（使用者：「讓我能練習」）：一次等一個音，按對才往下走，按錯停在原地（不催、不跳過）。
// 曾經讓無名指與小指互相按錯也算對（實測約三成混淆，見 core/keyPress.js），結果按錯也往下跳
// （重播 recordings/piano-song-presses.json：開頭與最後一句共 3 次）。使用者：「彈錯就先維持那個音不要跳過」→ 拿掉。
import { songNotes, degreeOf } from './songs.js';
import { PIANO8_DEGREES } from './piano.js';

export class SongPractice {
  constructor(song, degrees = PIANO8_DEGREES) {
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

  // 'ok'：按對、往下一個；'done'：最後一個也按對了；'wrong'：按錯，停在原地；'idle'：已彈完
  press(key) {
    if (this.done) return 'idle';
    if (key !== this.keys[this.i]) return 'wrong';
    this.i++;
    return this.done ? 'done' : 'ok';
  }

  restart() {
    this.i = 0;
  }
}

// 照譜練習（使用者：「讓我能練習」）：一次等一個音，按對才往下走，按錯停在原地（不催、不跳過）。
// 使用者決定：無名指與小指互相按錯也算對（實測約三成混淆、分不開，見 core/keyPress.js）——
// 所以 press 收一個「也算對的鍵」清單：按下去的是無名指或小指時，主程式把另一根對應的鍵放進來。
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
  press(key, alsoCounts = []) {
    if (this.done) return 'idle';
    const t = this.keys[this.i];
    if (key !== t && !alsoCounts.includes(t)) return 'wrong';
    this.i++;
    return this.done ? 'done' : 'ok';
  }

  restart() {
    this.i = 0;
  }
}

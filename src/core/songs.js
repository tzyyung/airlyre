// 照譜練習的歌（簡譜：d 是 1–7，o 是八度：-1 低、0 中、1 高；beats 是拍數）
// 兩隻老虎（法國民謠 Frère Jacques，公共領域）：用到低 Sol 到 La，加上 8 個鍵的高 Do 剛好放得下
const n = (d, beats = 1, o = 0) => ({ d, o, beats });
const h = (d, o = 0) => n(d, 0.5, o);
export const TWO_TIGERS = {
  id: 'twoTigers',
  name: '兩隻老虎',
  bars: [
    [n(1), n(2), n(3), n(1)],
    [n(1), n(2), n(3), n(1)],
    [n(3), n(4), n(5, 2)],
    [n(3), n(4), n(5, 2)],
    [h(5), h(6), h(5), h(4), n(3), n(1)],
    [h(5), h(6), h(5), h(4), n(3), n(1)],
    [n(1), n(5, 1, -1), n(1, 2)],
    [n(1), n(5, 1, -1), n(1, 2)],
  ],
};

// 簡譜的音是音階第幾級（0 = Do）
export const degreeOf = (note) => note.d - 1 + 7 * note.o;
export const songNotes = (song) => song.bars.flat();

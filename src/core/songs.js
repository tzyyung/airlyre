// 照譜練習的歌（簡譜：d 是 1–7，o 是八度：-1 低、0 中、1 高；beats 是拍數）
// hand、finger：鋼琴指法（R 右手、L 左手；1 拇指 … 5 小指），照初學教材的五指位置：
// 右手拇指放 Do（1 2 3 1、3 4 5 都不用移動），「5 6 5 4 3 1」手稍微張開用 4 5 4 3 2 1，低音 Sol 交給左手。
// 兩隻老虎（法國民謠 Frère Jacques，公共領域）
const n = (d, beats, o, finger, hand = 'R') => ({ d, o, beats, finger, hand });
const q = (d, finger, o = 0) => n(d, 1, o, finger);
const half = (d, finger) => n(d, 2, 0, finger);
const e = (d, finger) => n(d, 0.5, 0, finger);
export const TWO_TIGERS = {
  id: 'twoTigers',
  name: '兩隻老虎',
  bars: [
    [q(1, 1), q(2, 2), q(3, 3), q(1, 1)],
    [q(1, 1), q(2, 2), q(3, 3), q(1, 1)],
    [q(3, 3), q(4, 4), half(5, 5)],
    [q(3, 3), q(4, 4), half(5, 5)],
    [e(5, 4), e(6, 5), e(5, 4), e(4, 3), q(3, 2), q(1, 1)],
    [e(5, 4), e(6, 5), e(5, 4), e(4, 3), q(3, 2), q(1, 1)],
    [q(1, 1), n(5, 1, -1, 1, 'L'), n(1, 2, 0, 1)],
    [q(1, 1), n(5, 1, -1, 1, 'L'), n(1, 2, 0, 1)],
  ],
};

// 簡譜的音是音階第幾級（0 = Do）
export const degreeOf = (note) => note.d - 1 + 7 * note.o;
export const songNotes = (song) => song.bars.flat();

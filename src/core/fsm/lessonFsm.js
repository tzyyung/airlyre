// 練習狀態機（各種練習共用）：
//   idle ──start──▶ intro ──introMs──▶ prompt（播題目）──promptMs──▶ attempt（等作答）
//   attempt ──answer──▶ feedback ──feedbackMs──▶ 答錯且還有機會：attempt；否則下一題 prompt；題目做完：summary
//   attempt ──replay──▶ prompt（再聽一次，不換題）
//
// lesson 介面：{ questions, maxTries, maxLevel?, newQuestion(level, n), judge(question, answer) → { correct, hint } }
// 難度：連續答對 3 題升一級；一題用完機會仍答錯降一級（不低於 1）
export class LessonFSM {
  constructor(lesson, { introMs = 2500, promptMs = 1500, feedbackMs = 1600 } = {}) {
    this.lesson = lesson;
    Object.assign(this, { introMs, promptMs, feedbackMs });
    this.state = 'idle';
    this.level = 1;
    this.score = { correct: 0, total: 0 };
    this.question = null;
    this.result = null;
  }

  start(t) {
    this.state = 'intro';
    this.since = t;
    this.level = 1;
    this.streak = 0;
    this.n = 0;
    this.score = { correct: 0, total: 0 };
    this.question = null;
    this.result = null;
    this.retry = false;
  }

  #next(t) {
    this.question = this.lesson.newQuestion(this.level, this.n);
    this.triesLeft = this.lesson.maxTries;
    this.result = null;
    this.state = 'prompt';
    this.since = t;
  }

  tick(t) {
    const elapsed = t - this.since;
    if (this.state === 'intro' && elapsed >= this.introMs) this.#next(t);
    else if (this.state === 'prompt' && elapsed >= (this.lesson.promptMs?.(this.question) ?? this.promptMs)) {
      this.state = 'attempt';
      this.since = t;
    } else if (this.state === 'feedback' && elapsed >= this.feedbackMs) {
      if (this.retry) {
        this.state = 'attempt';
        this.since = t;
      } else if (this.n >= this.lesson.questions) {
        this.state = 'summary';
        this.since = t;
      } else {
        this.#next(t);
      }
    }
  }

  answer(value, t) {
    if (this.state !== 'attempt') return null;
    const res = this.lesson.judge(this.question, value);
    let reveal = false;
    if (res.correct) {
      this.score.correct++;
      this.score.total++;
      this.n++;
      this.retry = false;
      if (++this.streak >= 3) {
        this.level = Math.min(this.lesson.maxLevel ?? 3, this.level + 1);
        this.streak = 0;
      }
    } else {
      this.triesLeft--;
      this.retry = this.triesLeft > 0;
      if (!this.retry) {
        this.score.total++;
        this.n++;
        this.streak = 0;
        this.level = Math.max(1, this.level - 1);
        reveal = true;
      }
    }
    this.result = { ...res, triesLeft: this.triesLeft, reveal };
    this.state = 'feedback';
    this.since = t;
    return this.result;
  }

  replay(t) {
    if (this.state !== 'attempt') return false;
    this.state = 'prompt';
    this.since = t;
    return true;
  }
}

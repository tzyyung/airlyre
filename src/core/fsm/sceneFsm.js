// 場景狀態機（巢狀）：title（開場）→ menu → 模式／冒險地圖 → 關卡
//   title ──start──▶ menu
//   <場景> ──select:<子場景>──▶ <子場景> ──back──▶ <上一層>
// 只能往下選子場景、往上返回一層：進行中的動作不會被別的場景接手。
// tree：{ 父場景: [子場景, …] }；傳陣列時等同 { menu: 陣列 }。
export class SceneFSM {
  constructor(tree, onChange = () => {}, initial = 'menu') {
    this.children = Array.isArray(tree) ? { menu: tree } : tree;
    this.parent = {};
    for (const [p, kids] of Object.entries(this.children)) for (const k of kids) this.parent[k] = p;
    this.state = initial;
    this.onChange = onChange;
  }
  send(event) {
    let next = null;
    if (this.state === 'title') {
      if (event === 'start') next = 'menu';
    } else if (event.startsWith('select:')) {
      const id = event.slice('select:'.length);
      if (this.children[this.state]?.includes(id)) next = id;
    } else if (event === 'back') {
      next = this.parent[this.state] ?? null;
    }
    if (!next) return false;
    const prev = this.state;
    this.state = next;
    this.onChange(next, prev);
    return true;
  }
}

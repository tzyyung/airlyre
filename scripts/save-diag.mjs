// 開發工具：把瀏覽器裡的除錯紀錄（window.__diag，只保留約 30 秒）存成檔案，避免分析前被覆蓋。
// 用法：node scripts/save-diag.mjs [檔名]，然後在頁面主控台執行：
//   fetch('http://127.0.0.1:5299/', { method: 'POST', body: JSON.stringify(window.__diag.filter(Boolean)) })
// 只收本機 dev server（localhost:5199）送來的一筆資料，存到 recordings/ 後就結束。
import http from 'node:http';
import fs from 'node:fs';

const name = process.argv[2] ?? `diag-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
const out = new URL(`../recordings/${name}`, import.meta.url);
const srv = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost:5199');
  if (req.method === 'OPTIONS') { res.end(); return; }
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    fs.writeFileSync(out, body);
    res.end('ok');
    console.log(`saved ${body.length} bytes → recordings/${name}`);
    srv.close();
    process.exit(0);
  });
});
srv.listen(5299, '127.0.0.1', () => console.log('waiting on 127.0.0.1:5299'));
setTimeout(() => { console.log('timeout'); process.exit(1); }, 120000);

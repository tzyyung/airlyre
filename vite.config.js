// 建置給 GitHub Pages（網址 https://tzyyung.github.io/airlyre/）時，所有檔案的路徑要從 /airlyre/ 開始；
// 本機開發（npm run dev）照舊從 / 開始。BASE_PATH 可以在建置時另外指定（例如換了專案名稱）
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? (process.env.BASE_PATH ?? '/airlyre/') : '/',
}));

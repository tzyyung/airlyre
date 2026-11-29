// 只檢查「一定是錯」的事：用到不存在的名稱、重複宣告、在宣告前使用 const 等。不管程式風格。
// 原因：替換一段程式時刪錯範圍，背景與小熊的繪製函式不見了，建置和測試都沒抓到（打包不檢查未定義的名稱），
// 畫面每一幀都失敗。這類錯誤在這裡就會被擋下來。
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'public/**', 'recordings/**'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.worker, ...globals.node },
    },
    rules: {
      'no-undef': 'error',
      'no-redeclare': 'error',
      'no-dupe-keys': 'error',
      'no-const-assign': 'error',
      'no-unreachable': 'error',
      'no-use-before-define': ['error', { functions: false, classes: false, variables: false }],
    },
  },
];

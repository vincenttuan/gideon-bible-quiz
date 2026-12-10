# 主持人程式維護

`host.html` 與 `host2.html` 使用混淆後的控制台程式。玩家與 TV 的程式不參與混淆。共用 `auth.js` 保留原有匿名登入，只移除已停用的密碼管理員程式。

可讀原始碼只保留在本機 `.private-src/`（Git 忽略），請另行保留私人備份；公開儲存庫不含這些原始碼，單獨複製儲存庫無法重建它們。編譯清單見 `scripts/build-host.mjs`。

修改本機原始碼後執行 `npm ci --ignore-scripts`、`npm run build:host`、`npm test`，再更新 `host.html` 的版號與 `host.js` 資源版本。不可直接編輯產出的混淆檔，也不要將原始碼或 source map 放入公開網站。

混淆只增加閱讀成本，不能作為授權或秘密儲存機制。真正的授權在 RTDB 規則：第一控制台須為指定且已驗證的 Google 帳號；第二控制台使用獨立匿名身分，第一控制台核准後才有本場控制權限。核准有效約 12 小時，可隨時撤銷或全部關閉。第二控制台不能核准自己、改題庫、建立或刪除場次。

舊密碼仍可能存在於 Git 歷史，但 Email/Password 登入已停用，舊 `admins` UID 不再提供控制權限。玩家仍使用原有 LINE／匿名流程。

權限測試：啟動 demo-gideon-quiz 的 Realtime Database 模擬器後執行 `npm run test:rules`；測試不會修改正式遊戲。示範模式仍可免登入操作本機示範資料，沒有正式控制權限。

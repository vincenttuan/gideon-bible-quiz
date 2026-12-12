# 部署指南

## 目前部署（2026-12-06）

- 網站：https://vincenttuan.github.io/gideon-bible-quiz/
- 原始碼：https://github.com/vincenttuan/gideon-bible-quiz （經擁有者同意公開）
- Firebase：`gideon-bible-quiz-2026-vt`，RTDB 位於 `asia-southeast1`，未啟用付費帳務。
- Anonymous 與 Google 登入已啟用；Email／Password 登入已停用；主控帳號由規則驗證；GitHub Pages 網域已加入 Authorized Domains。
- LINE Provider：生命樹教會-基甸勇士；Channel `2013014402` 已 Published。
- LIFF：`2013014402-MxAPJHoA`，Full，openid／profile，Endpoint 為網站的 `play.html`。
- 原有個人帳號資料及正式題庫保留在網站專案上一層，未提交至 GitHub。舊共用密碼登入已停用，舊 admins UID 不再授予控制權限。
- 完整測試結果與實機待驗項目見 [測試清單](test-checklist.md)。

## GitHub Pages

1. 建立 `gideon-bible-quiz` Repository，僅上傳此專案目錄，不包含上一層私人題庫與開發工具。
2. 新工作目錄先執行 `npm run hooks:install`。Git 提交前執行 `npm run check:secrets` 與 `git status`；不可提交密碼、Token、Service Account 或 LINE Channel Secret。詳見 [敏感資料政策](security.md)。
3. 推送 main branch。
4. Settings → Pages → Build and deployment → Deploy from a branch。
5. 選 main 與 `/ (root)`，Save。
6. 等待 Pages build 成功，再使用 `https://YOUR_USERNAME.github.io/gideon-bible-quiz/`。
7. 私人 Repository 的 Pages 需方案支援；不要為了發布擅自切換 Repository 公開性。

```powershell
git init -b main
git add .
git commit -m "Create Gideon Bible Quiz"
git remote add origin https://github.com/YOUR_USERNAME/gideon-bible-quiz.git
git push -u origin main
```

所有網頁資源都是相對路徑。`.nojekyll` 保留靜態網站原樣。公開設定可提交，私人題庫必須留在網站目錄外。

## Google Drive 題庫來源

`js/drive-config.js` 指向「聖經題目」資料夾 `1yx-MN0VTJ42DP9QaQPv37h-vi63fBTP5`。使用 Google Drive v3 API 讀取既有公開分享檔案；不使用 Google OAuth 權杖，也不讀取私人 Drive 檔案。

新站點可複製 `js/drive-config.example.js`，在 Google Cloud 啟用 Drive API，建立獨立的瀏覽器 API key，限制服務為 `drive.googleapis.com`，HTTP referrer 設為網站網域。目前允許 `https://vincenttuan.github.io/*`；本機預覽使用本機上傳，Drive 真實讀取請由正式網站驗證。

此限制不賦予私人 Drive 權限；資料夾與檔案仍須依原本分享設定允許讀取。若分享改為私人，介面會顯示無法讀取。更換網域時須更新此 key 的 referrer，勿擴充原本 Firebase API key 的用途。

官方參考：[搜尋／列出公開資料夾](https://developers.google.com/workspace/drive/api/guides/search-files)、[下載檔案](https://developers.google.com/workspace/drive/api/guides/manage-downloads)。

## Firebase

建立 Project → Web App → Realtime Database（鎖定規則，非 Test Mode）→ Anonymous／Google → 規則中指定主控 Google 帳號 → Authorized Domains → Web Config → 部署規則。

詳見 [Firebase 操作](../firebase/setup.md)。目前專案使用 Firebase RTDB，不需要 Firestore、Storage、Functions 或 Blaze 帳務。

## LINE Login／LIFF

依 [LINE 建立頻道官方文件](https://developers.line.biz/en/docs/liff/getting-started/) 與 [新增 LIFF 官方文件](https://developers.line.biz/en/docs/liff/registering-liff-apps/) 核對目前介面。

1. 登入 LINE Developers，選擇／建立代表服務提供者的 Provider。
2. 建立 LINE Login Channel，App types 選 Web app。名稱「基甸聖經智慧王」，提供活動說明與聯絡 Email。
3. 選 LIFF → Add，畫面 Size 設 Full。
4. Endpoint URL 設為 `https://YOUR_USERNAME.github.io/gideon-bible-quiz/play.html`。
5. Scopes 開 `openid`、`profile`，不需要 email scope。
6. 取得 LIFF ID，寫入 `js/config.js` 後重新部署。
7. 將 Channel 從 Developing 設為 Published，才讓一般參賽者使用；開發階段只有已授權測試人員可用。
8. 在 LINE 的 Android／iPhone 掃描玩家 QR Code，檢查首次登入、頭像、固定入口轉址、重新整理與重玩後自動切換。

程式以 `liff.init()` 完成初始化後才取得 profile，並在登入前保存 gameId；同時支援網址直接參數與 `liff.state`。

## LINE MINI App 替代方案

LINE 官方建議新 LIFF 優先考慮 LINE MINI App；目前文件仍列出 LINE Login 與 MINI App 兩種支援頻道。若控制台限制新增 Login LIFF，改依 [MINI App 開發指南](https://developers.line.biz/en/docs/line-mini-app/develop/develop-overview/) 建立頻道，先完成 Business ID 與 LINE 帳號連結。

MINI App 的 Developing、Review、Published 為不同環境，應將正式公開的 Endpoint、LIFF ID 與網址對應一致，按照 [Console 指南](https://developers.line.biz/en/docs/line-mini-app/discover/console-guide/) 完成可用地區、服務條款與發布要求。不要把 Developing URL 當成全體活動入口。LIFF 通用網址 `https://liff.line.me/{liffId}` 仍可使用；MINI App 也提供 `https://miniapp.line.me/{liffId}`。

## 上線前

先兩支手機完成全部 15 題，再逐步增加至 30～60 人。使用同一個場地網路與電視，實測中途重新整理、斷線重連、截止前後提交、同分排名及 CSV。不要只憑 Demo 或模擬器結果宣稱正式活動驗收通過。

## 固定入口與畫面版號

對外一律使用固定 `host.html`、`display.html`、`player.html`、`entrances.html` 網址，不加版本參數。網站頁首顯示目前版號；主持人登入、開場及重開後網址也保持 `host.html`。舊的版本連結仍能進入，並自動清除網址上的 `v` 參數。JS／CSS 的內部版本參數只用於載入正確資源，不改動入口或 QR Code。玩家對外入口與 QR Code 統一使用 `player.html`；該頁轉往 LINE LIFF 的 `?entry=event` 入口。LINE Endpoint 與登入後回跳仍使用 `play.html`，不可改為轉址頁以免循環。

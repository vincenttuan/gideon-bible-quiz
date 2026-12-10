# Firebase 設定

1. 在 Firebase Console 建立專案與 Web App。免費 Spark 足以進行本次開發測試；不要為此啟用付費帳務。
2. 建立 Realtime Database，選適合活動的區域，初始規則採 Locked mode。
3. 啟用 Anonymous 與 Google 登入；停用 Email/Password。Google support email 使用專案管理者信箱。
4. 在 firebase.json 設定 Google support email，執行 firebase deploy --only auth。主控使用 Google 登入，不建立共用密碼帳號。
5. 在規則指定 Google 主控信箱，同時驗證 email_verified 與 google.com 登入來源；舊 admins UID 不再提供控制權限。
6. Authentication → Settings → Authorized domains：加入 `YOUR_USERNAME.github.io`（不含 https 與路徑）。本機測試若需要，另加 localhost，正式活動只保留必要網域。
7. 將 `database.rules.json` 部署到此 RTDB。不要將根節點 read/write 設為 true。
8. 從 Web App 設定取得 Firebase Web Config，填入 `js/config.js`，其中 databaseURL 必須是 Console 顯示的實際 RTDB 網址。
9. 部署前確認 CLI 選對專案：

```powershell
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use YOUR_PROJECT_ID
npx -y firebase-tools@latest deploy --only auth,database
```

`firebase.json` 只設定 Anonymous／EmailPassword 及資料庫規則，沒有 Hosting／Functions／Storage。網站由 GitHub Pages 提供。

## 權限驗證

先用主持人帳號建立遊戲，再以另一台手機使用匿名 Auth 加入。非主持人帳號應不能進入控制台；玩家應不能讀取 privateQuestionBanks、其他 UID 的 answers 或寫入 public／scores。

設定檔中的 apiKey 與 LIFF ID 是公開識別設定。管理者密碼、Service Account 金鑰、LINE Channel Secret 都不應進入 repo 或 Pages。

## 容量與清理

本活動預計 30～60 位手機玩家，另有主持人與電視。請在 Console 監看使用量並於活動前做實機測試。資料庫模擬測試不能代替實際網路與免費方案配額驗證。

控制台清除遊戲會同時刪除場次與私人題庫，但不刪除 Authentication 使用者紀錄。活動後管理者可另行清理匿名帳號，並保留需要的主持人帳號。

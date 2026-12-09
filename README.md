# 基甸聖經智慧王 Gideon Bible Quiz

生命樹基督教會 × 基甸勇士。純 HTML、CSS、JavaScript 的主持人逐題同步問答遊戲，適用 GitHub Pages，無需 npm build 或自架後端。

## 現有功能

- `host.html`：固定活動密碼 `gideon` 主持人登入、本機 JSON 上傳、Google Drive 題庫清單／搜尋／選擇、建立場次、逐題開放／停止／公布、獨立固定主持人／玩家 QR Code、CSV、資料清除與重玩。
- `player.html`：固定對外玩家入口，掃碼後自動轉往 LINE。TV、主控台與下載的玩家 QR Code 統一使用此網址。
- `play.html`：LINE LIFF 名稱與頭像、Firebase 匿名身分、點選即送出、停止前可修改、即時進度、答案解析與個人成績。
- `display.html`：16:9 大螢幕、參賽名單、目前題目、公布後選項統計、輪播解析、金銀銅排名。
- `demo.html`：3 道獨立操作題，不需帳號；同一瀏覽器分頁同步，可加入 12／60 個模擬玩家。
- 安全規則阻止跨題、重複同選項寫入、關閉或倒數截止後送出、修改分數、偷看正式題庫與他人答案。
- 不限題數；基本題 1 分、進階題 2 分、高級及以上 3 分；每題答對前三位額外 +3／+2／+1 分。排行榜依「基本分＋速度加分」的總分、總作答時間排序，相同成績並列。基本分百分制僅作參考與趣味稱號，不影響名次。

## 開啟 Demo

在本專案目錄執行：

```powershell
python -m http.server 4174 --bind 127.0.0.1
```

開啟 `http://127.0.0.1:4174/demo.html`。依序開啟示範主持人、建立遊戲，再開啟示範手機與電視分頁。勿直接雙擊 HTML（ES Modules 需要 HTTP）。

Demo 不跨手機同步、不連 Firebase，不適合作為正式活動入口。模擬 60 人不等於 60 台實體手機通過驗證。

## 正式題庫

本機專案的上一層有 `主持人私人題庫/christmas-15.private.json`，包含使用者提供的完整 15 題。保持原文、順序、答案及神學限定說明。請在主持人控制台選取此檔案；它不在本儲存庫、也不在靜態網站目錄。

建立場次後，完整題庫只上傳 `privateQuestionBanks/{gameId}/questions`。手機只收到主持人當下發布的一題，答案與解析在公布後才寫入公開節點。

也可從指定 Google Drive 資料夾選擇 JSON。此來源沿用資料夾原有的「知道連結者可檢視」權限，因此該 Drive 題庫可由持有連結者讀取。網站登入後列出檔案，讀完所有分頁，支援檔名搜尋與重新整理；點選載入後才下載該份題庫並檢查題目格式並依難度套用固定分數。題庫內容不打包進 GitHub。完整操作見 [主持人手冊](docs/host-guide.md)。

## GitHub Pages、Firebase 與 LINE

完整設定見 [部署指南](docs/deployment.md)、[Firebase 設定](firebase/setup.md)、[主持人手冊](docs/host-guide.md) 與 [架構說明](docs/architecture.md)。

最短部署流程：建立 `gideon-bible-quiz` 儲存庫 → 上傳本目錄 → Settings → Pages → Deploy from a branch → main / root → 取得 HTTPS 網址。私人儲存庫使用 Pages 需帳號方案支援；若不支援，需先取得使用者同意才公開程式碼。

Firebase：建立 Project／Web App／Realtime Database → 啟用 Anonymous 與 Email/Password → 建立主持人帳號 → 管理者設定 `admins/{uid}: true` → Authorized Domains 加上網站網域 → 部署本專案規則 → 填入 `js/config.js`。

LINE：建立 Provider／LINE Login Channel（或適用的 LINE MINI App）→ LIFF Full → HTTPS 的 `play.html` Endpoint → `openid`、`profile` → 填入 LIFF ID → 發布給一般使用者 → 測試手機掃碼。

所有頁面資源使用相對路徑，支援 GitHub Pages 子目錄。`config.example.js` 是公開設定格式；Web API key 和 LIFF ID 不是管理者密碼，但不可放 service-account、Channel Secret、個人登入密碼或 Token（本次活動明確採用公開固定密碼 `gideon`）。

## 身分與資料限制

Firebase UID 才是安全規則的身分。LINE Profile 僅用於顯示，不等於後端已驗證 LINE 身分，不能宣稱完整防冒用。程式不儲存 LINE userId。

重新整理與短暫離線會恢復原有 Firebase 登入與資料監聽；清除資料、換裝置或瀏覽器可能產生新 UID／重複參賽。開始遊戲後停止接受新玩家，已加入者可重連。網路恢復前不要視為作答成功；必須等待伺服器確認。

參賽名稱、頭像、排行榜可由持有場次連結且已登入的參與者查看。請只將連結提供給活動參與者。活動後下載 CSV，再清除遊戲、題庫、答案與成績。匿名 Auth 帳號與遊戲資料分開，主持人清除場次不會刪除 Firebase Authentication 中的匿名帳號；活動後可由管理者在 Console 清理。

主持人是受信任的計分端。請只開一個主持人控制台，並保持開啟以更新作答統計、啟動全員作答倒數及完成停止狀態。已啟動倒數後，即使主控頁關閉，伺服器仍會在 5 秒截止時拒絕答案。資料庫交易防止同時更新造成遺失；重複公布以原始答案重算，不累加分數。

## 測試

```powershell
node --test tests/*.test.js
```

安全規則與 60 人模擬測試的結果、重跑方式、未驗證項目見 [測試清單](docs/test-checklist.md)。網站執行不需要 Node；Node 只供開發測試。

使用 Firebase Web SDK 11.10.0、LIFF SDK 2.32.0、QRCode Generator 1.4.4。音效使用 Web Audio 合成，預設關閉。字型使用 Google Fonts，可退回系統中文字型。簡潔星光與聖經插畫為可替換的介面裝飾，不冒充正式教會 Logo。

最終頒獎（v2026.12.09.25）：漏答算錯，答對率以整份題庫計算，達 80%／70%／60% 才能獲得對應獎項；同總分比較包含答錯與漏答的總作答時間。詳見 [主持人手冊](docs/host-guide.md)。

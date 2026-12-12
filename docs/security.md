# 公開儲存庫的敏感資料政策

## 不可提交

LINE Channel Secret、Channel Access Token、使用者 access／refresh token、Firebase Admin SDK 服務帳戶 JSON、私鑰、資料庫管理 secret、CLI token、Google／GitHub OAuth token、任何有效密碼及私人資料匯出，都不能放進 Git 或 GitHub Pages。

不要把秘密放進 HTML、JavaScript、混淆程式、base64、圖片或前端建置結果。GitHub Actions Secrets 若被注入前端檔案，也會隨網站下載公開；真正的秘密只能留在受保護的後端。

## 前端公開設定

目前遊戲直接使用 Firebase Web SDK 與 LINE LIFF，因此 LIFF ID、Firebase projectId／authDomain／databaseURL／appId 及 Firebase 瀏覽器 API key 會出現在瀏覽器。

Firebase API key 用於識別專案，資料權限仍由 Firebase Authentication 與資料庫規則決定。它不能當成管理員密碼。Drive 題庫瀏覽器 key 另行限制網站來源與 Drive API，僅讀取本來已分享的檔案。

`scripts/public-browser-keys.json` 僅以檔案路徑與 SHA-256 記錄兩個已核對的公開 key。新 key 或同 key 出現在其他檔案時會失敗，應先檢查用途和雲端限制；不可把真正的秘密加進例外清單。

官方說明：[Firebase API keys](https://firebase.google.com/docs/projects/api-keys)、[LINE LIFF](https://developers.line.biz/en/docs/liff/overview/)。

## 提交前與持續檢查

1. 新複製的工作目錄執行 `npm run hooks:install`，啟用本機 pre-commit。
2. 執行 `npm run check:secrets` 檢查目前 Git 追蹤檔案。
3. pre-commit 檢查 index 中真正準備提交的內容；`.gitignore` 阻擋常見敏感檔案。
4. GitHub 的 `Secret check` workflow 會在 push／pull request 執行相同檢查，權限僅限讀取程式碼。

檢查失敗只列檔名、行號與類型，不列出密鑰。此工具是基本規則檢查，無法保證辨識所有未知格式、編碼、二進位或人為規避的秘密。本機 hook 可被跳過，CI 也不是伺服器端推送前攔截；仍須審查 diff，並使用 GitHub 提供的 secret scanning／push protection。不可把綠燈當成完整安全認證。

## 2026-12-12 核對紀錄

- 核對時 main 與 origin/main 位於 `fe9c695`；掃描本機可達的 41 個提交、883 份不同版本文字 blob。
- 未發現 LINE Channel Secret、Channel Access Token、服務帳戶私鑰或已知格式的 OAuth／GitHub token；這是掃描範圍內的結果，非絕對不存在的保證。
- 舊版 `js/auth.js` 曾包含共用主持人密碼。現在原始碼已移除，但舊提交仍可見。未重寫 Git 歷史；歷史副本或他人的 clone 也不會因刪除目前檔案而消失。
- 已透過正式 Firebase 設定確認 Email/Password 登入停用；正式 RTDB 規則拒絕根節點公開讀寫，主持人操作須經指定且已驗證的 Google 帳號。舊 admins 記錄不能繞過此授權。
- Firebase 瀏覽器 key 有 API 服務限制；目前沒有 HTTP referrer 限制。Drive 瀏覽器 key 有網站來源與 Drive API 限制。兩者都不是管理憑證。
- 本次未更改正式遊戲資料、登入方式、API key 或 LINE 頻道設定。

若未來發現真正的秘密，應立即在服務端撤銷／輪替，再評估清理歷史；不能只刪檔或混淆。舊共用密碼也不應在其他服務重複使用。[GitHub secret scanning 說明](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning)

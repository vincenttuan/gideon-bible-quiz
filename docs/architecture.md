# 系統架構

GitHub Pages 提供純靜態頁面；Firebase Authentication 驗證主持人與匿名玩家；Realtime Database 同步狀態；LINE LIFF 提供顯示名稱與頭像。沒有 Node Server、Cloud Functions 或付費服務需求。

## 狀態流程

`WAITING → QUESTION_OPEN → QUESTION_CLOSED → ANSWER_REVEALED → 下一題 QUESTION_OPEN → … → FINISHED`

主持人每次動作在整場節點執行 transaction；衝突時 Firebase 重新執行，避免答案提交與狀態更新互相覆寫。題庫另外存於主持人專用節點。最後一題公布時已自動完成計分與排名，主持人按「公布最終排行榜」切換頒獎畫面，以便保留最後一題解析時間。

## 資料節點

| 路徑 | 讀取 | 寫入 |
|---|---|---|
| admins/{uid} | 本人 | 只能由管理工具設定 |
| privateQuestionBanks/{gameId} | 主持人 | 主持人 |
| games/{gameId}/public | 已驗證使用者 | 主持人 |
| games/{gameId}/players | 已驗證使用者 | 玩家只能在等待時新增本人資料；主持人可清除 |
| games/{gameId}/answers/{qid}/{uid} | 本人與主持人 | 當題開放時，本人只能新增一次 |
| games/{gameId}/scores/{uid} | 本人與主持人 | 主持人 |
| games/{gameId}/openedTimes | 主持人 | 主持人 |

讀取整個 games 或題庫根節點預設拒絕。公開節點不放未發布題目或答案。主持人公布時發布統計、解析與排行榜，但不公開其他人的原始答案。

## 排序與時間

題數不限，基本分由 difficulty 決定：基本／簡單 1，進階／中等 2，高級／高難及以上 3；忽略 JSON 舊 points 與題目位置。匯入、舊場次讀取、公開題目及每次結算共用同一對應。滿分依實際題目加總。答錯／缺答 0 分。每題只從已加入玩家的正確答案中，依 `serverTimestamp()` 的 submittedAt 排序，前三位加 3／2／1 分；同一毫秒以 UID 字元順序決定先後，至多三人獲獎。規則要求提交時間等於伺服器 now，拒絕偽造時間。無有效時間的舊答案保留基本分但不參與速度加分。

`rawScore` 保留基本分，`speedBonus` 為累積速度分，`totalScore` 為兩者相加，`questionResults` 保存已結算各題的 baseScore／speedBonus／totalScore／correctOrder。`finalScore` 保留基本分百分制供稱號參考。排行榜比較 totalScore、答對數、答對題累計時間，相同者並列（例如 1、1、3）。主持人交易從答案重算全部已出題資料，重複揭曉、重連或提前結束不重複累加。加分明細只在公布／結算後隨排行榜公開，開放作答時不顯示誰答對。

## 恢復與失敗

Firebase Auth 使用本機持久化。頁面重開依 gameId 訂閱公開狀態與本人當題答案；主持人從私人題庫恢復。Firebase 拒絕的提交顯示錯誤。已離線時不開放按鈕送出；送出期間斷線須等待伺服器確認，若重連時已關閉題目會被規則拒絕。

Demo 使用獨立 localStorage key 與 Web Locks，只有同一來源的瀏覽器分頁能同步，完全不呼叫 Firebase。Demo 題庫是三道操作說明題，沒有正式答案。

# 系統架構

GitHub Pages 提供純靜態頁面；Firebase Authentication 驗證主持人與匿名玩家；Realtime Database 同步狀態；LINE LIFF 提供顯示名稱與頭像。沒有 Node Server、Cloud Functions 或付費服務需求。

## 狀態流程

`WAITING → QUESTION_OPEN → QUESTION_CLOSED → ANSWER_REVEALED → 下一題 QUESTION_OPEN → … → FINISHED`

主持人每次動作在整場節點執行 transaction；衝突時 Firebase 重新執行，避免答案提交與狀態更新互相覆寫。題庫另外存於主持人專用節點。最後一題公布時已自動完成計分與排名，主持人按「公布最終排行榜」切換頒獎畫面，以便保留最後一題解析時間。

## 資料節點

| 路徑 | 讀取 | 寫入 |
|---|---|---|
| googleHostAccess | 指定且已驗證的 Google 帳號 | 不可由客戶端修改 |
| host2Requests/{uid} | 主控及本人 | 本人提出申請 |
| host2Grants/{uid} | 主控及本人 | 只有指定 Google 主控可核准／撤銷 |
| privateQuestionBanks/{gameId} | 主持人 | 主持人 |
| games/{gameId}/public | 已驗證使用者 | 主持人 |
| games/{gameId}/players | 已驗證使用者 | 玩家只能在等待時新增本人資料；主持人可清除 |
| games/{gameId}/answers/{qid}/{uid} | 本人與主持人 | 當題開放且未逾倒數截止時，本人可新增／改選；不可刪除 |
| games/{gameId}/scores/{uid} | 本人與主持人 | 主持人 |
| games/{gameId}/openedTimes | 主持人 | 主持人 |

讀取整個 games 或題庫根節點預設拒絕。公開節點不放未發布題目或答案。主持人公布時發布統計、解析與排行榜，但不公開其他人的原始答案。

## 排序與時間

題數不限，基本分由 difficulty 決定：基本／簡單 1，進階／中等 2，高級／高難及以上 3；忽略 JSON 舊 points 與題目位置。匯入、舊場次讀取、公開題目及每次結算共用同一對應。滿分依實際題目加總。答錯／缺答 0 分。每題只從已加入玩家的正確答案中，依最後一次變更的 `serverTimestamp()` submittedAt 排序，前三位加 3／2／1 分；同一毫秒以 UID 字元順序決定先後，至多三人獲獎。規則要求提交時間等於伺服器 now，拒絕偽造時間。無有效時間的舊答案保留基本分但不參與速度加分。

`rawScore` 保留基本分，`speedBonus` 為累積速度分，`totalScore` 為兩者相加，`questionResults` 保存已結算各題的 baseScore／speedBonus／totalScore／correctOrder。`finalScore` 保留基本分百分制供稱號參考。排行榜比較 totalScore、答對數、答對題累計時間，相同者並列（例如 1、1、3）。主持人交易從答案重算全部已出題資料，重複揭曉、重連或提前結束不重複累加。加分明細只在公布／結算後隨排行榜公開，開放作答時不顯示誰答對。

## 恢復與失敗

Firebase Auth 使用本機持久化。頁面重開依 gameId 訂閱公開狀態與本人當題答案；主持人從私人題庫恢復。Firebase 拒絕的提交顯示錯誤。已離線時不開放按鈕送出；送出期間斷線須等待伺服器確認，若重連時已關閉題目會被規則拒絕。

Demo 使用獨立 localStorage key 與 Web Locks，只有同一來源的瀏覽器分頁能同步，完全不呼叫 Firebase。Demo 題庫是三道操作說明題，沒有正式答案。

## 電視控制與重新加入

`public/tvQrVisible` 是主持人專用寫入的布林設定；`setTvQrVisible` 以 games/{id} 交易更新，保留題目、答案、分數，不重建已刪除場次。display 訂閱 public 即時顯示／關閉固定 LIFF 入口的 QR overlay。新場預設 false，玩家無寫入權限。

Firebase browserLocalPersistence 的匿名 UID 是目前玩家資料主鍵。join 先讀既有 players/{uid}，存在即回傳 resumed，不重寫 joinedAt 或姓名；即使遊戲已開題／結束也可讀回原紀錄。並發分頁首次加入如第二次寫入被拒，重新讀取已建立的同 UID 紀錄視為恢復。新 UID 仍只接受 WAITING 加入。此功能不把 LINE 名稱當身分，也不提供跨瀏覽器的 LINE 身分綁定。

v15 玩家頁不再使用未送出的本機草稿，點選即發送本人答案 transaction；同選項中止交易，改選則寫入新的伺服器時間。答案與成績仍以 RTDB 為準；不同場次／題號的舊監聽回呼不覆寫新狀態。


## 可修改答案與倒數截止（v15）

answer transaction 以 applyLocally:false 避免顯示未確認的修改。rules 僅允許本人當題、非踢出狀態、deadline 前的不同選項；改選必須同時更新 submittedAt=now，不能沿用舊時間。同選項同時間的完整資料只供主持人整場 transaction 驗證，不放寬玩家寫入條件。

發題交易保存 roundParticipants（當時 onlinePlayers 的 UID 集合），public.roundExpected 為人數。主持人 syncRound 同步統計並在固定名單全員已答時寫 public.autoCloseStartedAt=serverTimestamp()；只寫一次，答案修改不重啟。deadline 是該時間加 5000 ms，rules 使用伺服器 now 嚴格驗證 now < deadline。主控頁定時把逾期狀態變成 QUESTION_CLOSED，無須讓客戶端寫公開狀態。關閉開關會清除起始時間，新題亦清除並重建名單；主控頁必須在線才能啟動倒數，但已開始的截止由資料庫獨立執行。

最終結算另外產生 `public.awards`、`resultsVersion` 與各列完成題數／總時間。`closedTimes/{questionId}` 記錄各題截止時間；提前結束開放題時，先停止並等待伺服器時間解析，再在整場交易中結算，避免把 timestamp 佔位物件拿來相減。頒獎依整份題庫資格，和分數排名分開。TV／手機只渲染獎項（手機另有自己成績），主控台渲染全員。

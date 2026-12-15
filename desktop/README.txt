基甸勇士｜Windows 電視控制 v1.1.1（藍色版）

日常使用：主持人用手機
1. Windows 顯示模式選「延伸」，雙擊「基甸聖經遊戲電視控制.exe」。
2. 單螢幕會在主螢幕全螢幕顯示；多螢幕預設使用所有副螢幕。
3. 手機 Chrome／Safari 開啟 https://vincenttuan.github.io/gideon-bible-quiz/host.html
   使用已授權 Google 帳號登入。「舞台電視遙控」可顯示、黑幕、關閉、重新載入。
4. 請等候手機顯示「已回報完成」。手機與電腦都需連網，不必同一個 Wi-Fi。
5. EXE 必須保持執行；結束程式後手機便無法控制電視。

控制面板（功能排列比照賓果，保留聖經問答的藍色與音效）
- 顯示所有選定螢幕：恢復全部選定電視，全螢幕、無邊框。
- 關閉電視畫面／Esc：收起全部電視、停止音效，保留網頁、遊戲進度與手機連線。
  再顯示不會重開一場，也不必重新登入。
- 黑幕：目前顯示的電視變黑並靜音。已關閉的畫面不會因黑幕按鈕重新跳出。
- 重新載入：重新整理電視網頁，保留顯示／黑幕／關閉狀態。
- 音效每次啟動預設開啟，可關閉／啟動並測試。不需在每台 TV 另勾音效。
  只有一個可見且非黑幕的畫面觸發聲音，使用 Windows 目前選定的音訊輸出。
- 螢幕設定：手動勾選、儲存、識別螢幕或恢復自動選擇。
  拔除副螢幕不會突然在主螢幕蓋住主持工作；可按顯示恢復。
- 手機主持網址：顯示及複製固定 host.html 網址。
- 重連手機控制：重載獨立的手機指令接收頁，電視進度保留。
- 結束程式：關閉全部視窗，停止手機遙控。

注意事項
關閉、黑幕、重載都不會 Reset 或停止玩家作答；遊戲仍由手機主持頁控制。
沿用 display.html、host.html、host2.html；不改網址、不新增 tv.html。
多台 TV 同步遊戲資料，網路可能有少量時間差，並非逐格鏡像。
重複啟動 EXE 只會返回既有控制視窗。沒有可見電視時，關閉畫面按鈕停用。
手機控制全部已連線舞台電腦，離線判定約 65 秒；過期指令不會在恢復網路後重播。

環境
Windows 10/11 x64，自帶 .NET，仍需 Microsoft Edge WebView2 Runtime。
設定：%LOCALAPPDATA%\GideonBibleQuiz\Stage；紀錄：同資料夾 stage.log。
本程式不含 LINE Channel Secret、服務帳戶私鑰或主持人密碼，不需要系統管理員權限。

操作示範
命令列：基甸聖經遊戲電視控制.exe --demo
使用獨立 StageDemo 資料。額外的「操作示範控制台」開啟同一個 WebView 設定檔，
可在本機測試遊戲與遙控，不寫入正式 Firebase。一般模式不顯示此示範按鈕。

原始碼建置（.NET 10 SDK）
dotnet publish GideonStage/GideonStage.csproj -c Release -o publish
dotnet run --project PolicyTests/PolicyTests.csproj -c Release

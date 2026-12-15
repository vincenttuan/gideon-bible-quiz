using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using System.Runtime.InteropServices;

namespace GideonStage;

internal sealed class HostForm : Form
{
    [DllImport("kernel32.dll")] private static extern uint SetThreadExecutionState(uint flags);
    private readonly Settings settings = Settings.Load();
    private readonly Dictionary<string, TvForm> televisions = [];
    private readonly StageAudio audio = new();
    private bool audioEnabled = true, suspended;
    private Button audioToggle = null!, testSound = null!, closeScreens = null!;
    private readonly StageBridge bridge = new() { Size = new Size(1, 1), Location = new Point(-10, -10) };
    private readonly Label status = new() { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter, Padding = new Padding(20), ForeColor = Color.FromArgb(232, 201, 135), Font = new Font("Microsoft JhengHei UI", 13) };
    private readonly FlowLayoutPanel toolbar = new() { Dock = DockStyle.Bottom, AutoSize = true, Padding = new Padding(16), WrapContents = true };
    private readonly System.Windows.Forms.Timer wakeTimer = new() { Interval = 400 };
    private readonly System.Windows.Forms.Timer displayTimer = new() { Interval = 1000 };
    private readonly NotifyIcon tray;
    private CoreWebView2Environment? environment;
    private string commandId = "";
    private bool remoteConnected, shuttingDown;
    private Task? showTask;
    private readonly SemaphoreSlim remoteGate = new(1, 1);
    private readonly HashSet<string> applied = [];
    private readonly Queue<string> appliedOrder = [];
    private string note = "正在啟動…";
    private DateTime nextHeartbeat = DateTime.UtcNow;

    public HostForm(EventWaitHandle wake)
    {
        Text = $"基甸勇士｜電視控制 v{Program.Version}" + (Program.Demo ? "【操作示範】" : "");
        Font = new Font("Microsoft JhengHei UI", 11);
        BackColor = Color.FromArgb(9, 24, 47);
        StartPosition = FormStartPosition.Manual;
        Size = new Size(780, 650);
        MinimumSize = new Size(740, 620);
        StartPosition = FormStartPosition.CenterScreen;
        ForeColor = Color.White;
        var title = new Label { Text = "基甸聖經智慧王", Dock = DockStyle.Top, Height = 70, TextAlign = ContentAlignment.MiddleCenter, Font = new Font("Microsoft JhengHei UI", 23, FontStyle.Bold) };
        AddButton("顯示所有選定螢幕", ShowTelevisions);
        closeScreens = AddButton("關閉電視畫面", () => { CloseTelevisions(); return Task.CompletedTask; });
        closeScreens.AccessibleDescription = "收起所有電視並停止音效，保留遊戲進度與手機連線。";
        AddButton("黑幕", () => { Blackout(); return Task.CompletedTask; });
        AddButton("重新載入", () => { ReloadTelevisions(); return Task.CompletedTask; });
        audioToggle = AddButton("關閉音效", () => { audioEnabled = !audioEnabled; if (!audioEnabled) audio.Stop(); UpdateStatus(); return Task.CompletedTask; });
        testSound = AddButton("測試音效", () => { if (audioEnabled) audio.Play("test"); return Task.CompletedTask; });
        AddButton("螢幕設定", () => { Configure(); return Task.CompletedTask; });
        AddButton("手機主持網址", () => { ShowHostAddress(); return Task.CompletedTask; });
        AddButton("重連手機控制", () => { remoteConnected = false; bridge.Reconnect(); UpdateStatus(); return Task.CompletedTask; });
        if (Program.Demo) AddButton("操作示範控制台", async () => {
            if (environment is null) return;
            var demo = new Form { Text = "聖經問答・示範主持", Size = new Size(1000,800) };
            var browser = new GameBrowser(false) { Dock = DockStyle.Fill };
            demo.Controls.Add(browser); demo.Show(); await browser.Initialize(environment, Program.Page("host.html"));
        });
        AddButton("結束程式", () => { Close(); return Task.CompletedTask; });
        Controls.Add(status); Controls.Add(title); Controls.Add(toolbar); Controls.Add(bridge);
        var menu = new ContextMenuStrip();
        menu.Items.Add("返回控制視窗", null, (_, _) => ReturnToHost());
        menu.Items.Add("顯示電視", null, async (_, _) => await ShowTelevisions());
        menu.Items.Add("關閉電視視窗", null, (_, _) => CloseTelevisions());
        menu.Items.Add("結束程式（手機將無法控制電視）", null, (_, _) => Close());
        tray = new NotifyIcon { Icon = SystemIcons.Application, Text = "基甸勇士電視控制", ContextMenuStrip = menu, Visible = true };
        tray.DoubleClick += (_, _) => ReturnToHost();
        wakeTimer.Tick += (_, _) => { if (wake.WaitOne(0)) ReturnToHost(); if (DateTime.UtcNow >= nextHeartbeat) { nextHeartbeat = DateTime.UtcNow.AddSeconds(20); UpdateStatus(); } };
        wakeTimer.Start();
        displayTimer.Tick += async (_, _) => { displayTimer.Stop(); try { await ReconcileMonitors(); } catch (Exception e) { Program.Report(e); } };
        SystemEvents.DisplaySettingsChanged += DisplaysChanged;
        bridge.Connection += online => { remoteConnected = online; UpdateStatus(); };
        bridge.Ready += UpdateStatus;
        bridge.Command += async (action, id) =>
        {
            if (!applied.Add(id)) return;
            appliedOrder.Enqueue(id);
            if (appliedOrder.Count > 100) applied.Remove(appliedOrder.Dequeue());
            await remoteGate.WaitAsync();
            try
            {
                // Wait for browser creation before disposing it. Acknowledge only after execution.
                if (showTask is not null) await showTask;
                if (shuttingDown) return;
                switch (action)
                {
                    case "show": await ShowTelevisions(); break;
                    case "black": Blackout(); break;
                    case "close": CloseTelevisions(); break;
                    case "reload": ReloadTelevisions(); break;
                }
                commandId = id;
                UpdateStatus();
            }
            catch (Exception e) { Program.Log(e.ToString()); note = "指令未完成，請重試"; UpdateStatus(); }
            finally { remoteGate.Release(); }
        };
        Shown += async (_, _) =>
        {
            try
            {
                environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.DataFolder, "WebView"));
                await bridge.Initialize(environment);
                await ShowTelevisions();
            }
            catch (Exception e) { Program.Report(e); }
        };
        FormClosing += (_, _) =>
        {
            shuttingDown = true;
            audio.Dispose();
            foreach (var tv in televisions.Values.ToArray()) tv.Close();
            televisions.Clear();
            SystemEvents.DisplaySettingsChanged -= DisplaysChanged;
            wakeTimer.Dispose(); displayTimer.Dispose(); tray.Dispose();
            SetThreadExecutionState(0x80000000);
        };
    }
    private Button AddButton(string text, Func<Task> action)
    {
        var button = new Button { Text = text, AutoSize = true, Height = 48, Padding = new Padding(10, 8, 10, 8), BackColor = Color.FromArgb(26, 48, 77), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
        button.Click += async (_, _) => { try { await action(); } catch (Exception e) { Program.Report(e); } };
        button.EnabledChanged += (_, _) => button.BackColor = button.Enabled ? Color.FromArgb(26, 48, 77) : Color.FromArgb(183, 197, 214);
        toolbar.Controls.Add(button);
        return button;
    }
    private static Screen[] Screens() => Screen.AllScreens.OrderBy(s => s.DeviceName.Length).ThenBy(s => s.DeviceName, StringComparer.Ordinal).ToArray();
    private static MonitorInfo[] Info(Screen[] screens) => screens.Select(s => new MonitorInfo(s.DeviceName, s.Primary)).ToArray();
    private Task ShowTelevisions() => showTask is { IsCompleted: false } ? showTask : showTask = ShowTelevisionsCore();
    private async Task ShowTelevisionsCore()
    {
        if (environment is null || shuttingDown) return;
        suspended = false;
        try
        {
            var screens = Screens();
            var selected = MonitorPolicy.Select(Info(screens), settings.Screens);
            foreach (var id in televisions.Keys.Except(selected).ToArray()) { televisions[id].Close(); televisions.Remove(id); }
            note = selected.Length == 0 ? "原選擇的螢幕未連接，請開啟螢幕設定" : "按 Esc 返回電腦控制視窗；手機可繼續控制";
            var loads = new List<Task>();
            foreach (var id in selected)
            {
                if (!televisions.TryGetValue(id, out var tv))
                {
                    tv = new TvForm(screens.Single(s => s.DeviceName == id));
                    televisions[id] = tv;
                    tv.ReturnToHost += CloseTelevisions;
                    tv.Sound += kind => { if (audioEnabled && !suspended && tv.Visible && !tv.IsBlack && televisions.Values.FirstOrDefault(t => t.Visible && !t.IsBlack) == tv) audio.Play(kind); };
                    tv.FormClosed += (_, _) => { televisions.Remove(id); if (!shuttingDown) UpdateStatus(); };
                    tv.Show();
                    loads.Add(tv.Initialize(environment));
                }
                if (!suspended && !shuttingDown) { tv.SetBlack(false); tv.Show(); }
            }
            UpdateStatus();
            await Task.WhenAll(loads);
        }
        finally { UpdateStatus(); }
    }
    private string Mode => televisions.Count == 0 ? "closed" : televisions.Values.All(t => !t.Visible) ? "closed" : televisions.Values.Where(t => t.Visible).All(t => t.IsBlack) ? "black" : "show";
    private void UpdateStatus()
    {
        if (shuttingDown) return;
        // Keep the stage computer awake while the remote-control application is running.
        SetThreadExecutionState(0x80000001u | (televisions.Count > 0 ? 0x00000002u : 0u));
        var active = televisions.Values.Where(t => t.Visible && !t.IsBlack).ToArray();
        foreach (var tv in televisions.Values) tv.SetAudio(audioEnabled && active.FirstOrDefault() == tv);
        closeScreens.Enabled = televisions.Values.Any(t => t.Visible);
        audioToggle.Text = audioEnabled ? "關閉音效" : "啟動音效";
        testSound.Enabled = audioEnabled;
        var names = new Dictionary<string, string> { ["closed"] = "電視已關閉", ["black"] = "電視黑幕中", ["hidden"] = "電視暫時隱藏", ["show"] = "電視顯示中" };
        status.Text = $"{televisions.Values.Count(t => t.Visible)} 個電視畫面顯示中 · {names[Mode]}\n\n" +
            $"{(remoteConnected ? "● 手機控制已連線" : "○ 手機控制尚未連線")}\n{note}\n\n" +
            $"音效：{(audioEnabled ? "已啟動" : "已關閉")}（本次啟動預設開啟）\n" +
            "關閉電視畫面或 Esc：收起所有畫面，保留遊戲。\n聲音使用 Windows 目前選定的音訊輸出。";
        bridge.Report(Mode, televisions.Values.Count(t => t.Visible), commandId);
    }
    private void Blackout() { audio.Stop(); foreach (var tv in televisions.Values) { tv.SetBlack(true); } note = "黑幕不會暫停遊戲；按顯示電視恢復"; UpdateStatus(); }
    private void ReloadTelevisions() { audio.Stop(); foreach (var tv in televisions.Values) tv.ReloadPage(); note = "已重新載入；遊戲資料保留"; UpdateStatus(); }
    private void CloseTelevisions()
    {
        suspended = true; audio.Stop();
        foreach (var tv in televisions.Values) tv.Hide();
        note = "畫面與進度保留；手機可重新顯示電視";
        ReturnToHost();
    }
    private void ReturnToHost()
    {
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Show(); Activate(); BringToFront(); UpdateStatus();
    }
    private void ShowHostAddress()
    {
        using var dialog = new Form { Text = "手機主持網址", Size = new Size(640, 300), StartPosition = FormStartPosition.CenterParent, Font = Font, BackColor = BackColor, ForeColor = ForeColor };
        var address = new TextBox { Text = Program.Site + "host.html", ReadOnly = true, Dock = DockStyle.Top, Height = 50 };
        var help = new Label { Text = "請在手機 Chrome／Safari 開啟，以授權 Google 帳號登入。\n\nEXE 保持開啟，就能用手機遙控電視；不必同一個 Wi-Fi。", Dock = DockStyle.Fill, Padding = new Padding(16) };
        var copy = new Button { Text = "複製網址", Dock = DockStyle.Bottom, Height = 50, BackColor = Color.FromArgb(26,48,77) };
        copy.Click += (_, _) => { Clipboard.SetText(address.Text); copy.Text = "已複製網址"; };
        dialog.Controls.Add(help); dialog.Controls.Add(address); dialog.Controls.Add(copy); dialog.ShowDialog(this);
    }
    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    { if (keyData == Keys.Escape) { CloseTelevisions(); return true; } return base.ProcessCmdKey(ref msg, keyData); }
    private void Configure()
    {
        CloseTelevisions();
        var screens = Screens();
        var selected = MonitorPolicy.Select(Info(screens), settings.Screens);
        using var dialog = new Form { Text = "選擇要顯示的電視", Size = new Size(650, 440), StartPosition = FormStartPosition.CenterParent, Font = Font, MinimizeBox = false, MaximizeBox = false };
        var list = new CheckedListBox { Dock = DockStyle.Fill, CheckOnClick = true, Font = new Font(Font.FontFamily, 15), IntegralHeight = false };
        foreach (var screen in screens) list.Items.Add($"{screen.DeviceName.Replace(@"\\.\", "")}　{screen.Bounds.Width} × {screen.Bounds.Height}{(screen.Primary ? "（主螢幕）" : "")}", selected.Contains(screen.DeviceName));
        var info = new Label { Text = "Windows 顯示模式請選「延伸」。\n單螢幕會使用主螢幕；多螢幕預設使用所有副螢幕。", Dock = DockStyle.Top, Height = 70, Padding = new Padding(10) };
        var bar = new FlowLayoutPanel { Dock = DockStyle.Bottom, Height = 65 };
        var identify = new Button { Text = "識別螢幕", AutoSize = true, Height = 48 };
        identify.Click += (_, _) => Identify(screens);
        var save = new Button { Text = "儲存並顯示", AutoSize = true, Height = 48 };
        save.Click += (_, _) => { if (list.CheckedIndices.Count == 0) { MessageBox.Show(dialog, "請至少選一個螢幕。", "選擇螢幕"); return; } settings.Screens = list.CheckedIndices.Cast<int>().Select(i => screens[i].DeviceName).ToArray(); settings.Save(); dialog.DialogResult = DialogResult.OK; };
        var reset = new Button { Text = "恢復自動選擇", AutoSize = true, Height = 48 };
        reset.Click += (_, _) => { settings.Screens = null; settings.Save(); dialog.DialogResult = DialogResult.OK; };
        bar.Controls.AddRange([identify, save, reset]); dialog.Controls.Add(list); dialog.Controls.Add(info); dialog.Controls.Add(bar);
        if (dialog.ShowDialog(this) == DialogResult.OK) _ = ShowTelevisions();
    }
    private static void Identify(Screen[] screens)
    {
        foreach (var s in screens)
        {
            var overlay = new Form { FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, Bounds = new Rectangle(s.Bounds.Left + 40, s.Bounds.Top + 40, 420, 150), TopMost = true, ShowInTaskbar = false, BackColor = Color.FromArgb(9, 24, 47) };
            overlay.Controls.Add(new Label { Dock = DockStyle.Fill, Text = s.DeviceName.Replace(@"\\.\", "") + (s.Primary ? "\n主螢幕" : ""), Font = new Font("Microsoft JhengHei UI", 36, FontStyle.Bold), ForeColor = Color.White, TextAlign = ContentAlignment.MiddleCenter });
            var timer = new System.Windows.Forms.Timer { Interval = 3000 };
            timer.Tick += (_, _) => { timer.Dispose(); overlay.Close(); };
            overlay.Show(); timer.Start();
        }
    }
    private void DisplaysChanged(object? sender, EventArgs args) { if (!IsDisposed && IsHandleCreated) BeginInvoke(() => { displayTimer.Stop(); displayTimer.Start(); }); }
    private async Task ReconcileMonitors()
    {
        if (showTask is { IsCompleted: false }) await showTask;
        if (shuttingDown) return;
        var screens = Screens();
        var retained = MonitorPolicy.Retain(Info(screens), televisions.Keys);
        foreach (var id in televisions.Keys.Except(retained).ToArray()) { televisions[id].Close(); televisions.Remove(id); }
        foreach (var pair in televisions) pair.Value.Bounds = screens.Single(s => s.DeviceName == pair.Key).Bounds;
        var primary = screens.SingleOrDefault(s => s.Primary);
        if (primary is not null && !screens.Any(s => s.WorkingArea.IntersectsWith(Bounds))) Bounds = primary.WorkingArea;
        if (screens.Length == 1 && !televisions.ContainsKey(screens[0].DeviceName)) suspended = true;
        if (!suspended && screens.Length > 1 && Mode != "black") await ShowTelevisions();
        note = "螢幕配置已變動；可在螢幕設定確認輸出"; UpdateStatus();
    }
}

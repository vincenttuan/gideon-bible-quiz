using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using System.Runtime.InteropServices;

namespace GideonStage;

internal sealed class HostForm : Form
{
    [DllImport("kernel32.dll")] private static extern uint SetThreadExecutionState(uint flags);
    private readonly Settings settings = Settings.Load();
    private readonly Dictionary<string, TvForm> televisions = [];
    private readonly GameBrowser host = new(false) { Dock = DockStyle.Fill };
    private readonly StageBridge bridge = new() { Size = new Size(1, 1), Location = new Point(-10, -10) };
    private readonly Label status = new() { Dock = DockStyle.Top, Height = 48, TextAlign = ContentAlignment.MiddleLeft, Padding = new Padding(12, 0, 0, 0), ForeColor = Color.White };
    private readonly FlowLayoutPanel toolbar = new() { Dock = DockStyle.Top, AutoSize = true, Padding = new Padding(8), WrapContents = true };
    private readonly System.Windows.Forms.Timer wakeTimer = new() { Interval = 400 };
    private readonly System.Windows.Forms.Timer displayTimer = new() { Interval = 1000 };
    private readonly NotifyIcon tray;
    private CoreWebView2Environment? environment;
    private string commandId = "";
    private bool remoteConnected, shuttingDown;
    private Task? showTask;
    private readonly SemaphoreSlim remoteGate = new(1, 1);
    private readonly HashSet<string> applied = [];
    private string note = "正在啟動…";
    private DateTime nextHeartbeat = DateTime.UtcNow;

    public HostForm(EventWaitHandle wake)
    {
        Text = $"基甸勇士｜電視控制 v{Program.Version}" + (Program.Demo ? "【操作示範】" : "");
        Font = new Font("Microsoft JhengHei UI", 11);
        BackColor = Color.FromArgb(18, 61, 52);
        StartPosition = FormStartPosition.Manual;
        var area = Screen.PrimaryScreen!.WorkingArea;
        Bounds = new Rectangle(area.Left + 20, area.Top + 20, Math.Min(1250, area.Width - 40), Math.Min(850, area.Height - 40));
        MinimumSize = new Size(700, 500);
        using var logo = typeof(HostForm).Assembly.GetManifestResourceStream("GideonStage.logo.png");
        if (logo is not null)
        {
            using var source = Image.FromStream(logo);
            var picture = new PictureBox { Width = 48, Height = 48, SizeMode = PictureBoxSizeMode.Zoom, Image = new Bitmap(source), BackColor = Color.White };
            toolbar.Controls.Add(picture);
        }
        AddButton("顯示電視", async () => await ShowTelevisions());
        AddButton("電視黑幕", () => { Blackout(); return Task.CompletedTask; });
        AddButton("重新載入電視", () => { ReloadTelevisions(); return Task.CompletedTask; });
        AddButton("螢幕設定", () => { Configure(); return Task.CompletedTask; });
        AddButton("關閉電視視窗", () => { CloseTelevisions(); return Task.CompletedTask; });
        AddButton("重連手機控制", () => { bridge.Reconnect(); return Task.CompletedTask; });
        AddButton("主控首頁", () => { host.NavigateHost(); return Task.CompletedTask; });
        Controls.Add(host); Controls.Add(status); Controls.Add(toolbar); Controls.Add(bridge);
        host.EscapePressed += ReturnToHost;
        var menu = new ContextMenuStrip();
        menu.Items.Add("返回控制視窗", null, (_, _) => ReturnToHost());
        menu.Items.Add("顯示電視", null, async (_, _) => await ShowTelevisions());
        menu.Items.Add("關閉電視視窗", null, (_, _) => CloseTelevisions());
        menu.Items.Add("結束程式（手機將無法控制電視）", null, (_, _) => Close());
        tray = new NotifyIcon { Icon = SystemIcons.Application, Text = "基甸勇士電視控制", ContextMenuStrip = menu, Visible = true };
        tray.DoubleClick += (_, _) => ReturnToHost();
        wakeTimer.Tick += (_, _) => { if (wake.WaitOne(0)) ReturnToHost(); if (DateTime.UtcNow >= nextHeartbeat) { nextHeartbeat = DateTime.UtcNow.AddSeconds(20); UpdateStatus(); } };
        wakeTimer.Start();
        displayTimer.Tick += (_, _) => { displayTimer.Stop(); ReconcileMonitors(); };
        SystemEvents.DisplaySettingsChanged += DisplaysChanged;
        bridge.Connection += online => { remoteConnected = online; UpdateStatus(); };
        bridge.Ready += UpdateStatus;
        bridge.Command += async (action, id) =>
        {
            if (!applied.Add(id)) return;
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
                _ = host.Initialize(environment, Program.Page("host.html"));
                await ShowTelevisions();
            }
            catch (Exception e) { Program.Report(e); }
        };
        FormClosing += (_, _) =>
        {
            shuttingDown = true;
            CloseTelevisions();
            SystemEvents.DisplaySettingsChanged -= DisplaysChanged;
            wakeTimer.Dispose(); displayTimer.Dispose(); tray.Dispose();
            SetThreadExecutionState(0x80000000);
        };
    }
    private void AddButton(string text, Func<Task> action)
    {
        var button = new Button { Text = text, AutoSize = true, Height = 48, Padding = new Padding(10, 8, 10, 8), BackColor = Color.FromArgb(244, 238, 221), ForeColor = Color.FromArgb(18, 61, 52), FlatStyle = FlatStyle.Flat };
        button.Click += async (_, _) => { try { await action(); } catch (Exception e) { Program.Report(e); } };
        toolbar.Controls.Add(button);
    }
    private static Screen[] Screens() => Screen.AllScreens.OrderBy(s => s.DeviceName.Length).ThenBy(s => s.DeviceName, StringComparer.Ordinal).ToArray();
    private static MonitorInfo[] Info(Screen[] screens) => screens.Select(s => new MonitorInfo(s.DeviceName, s.Primary)).ToArray();
    private Task ShowTelevisions() => showTask is { IsCompleted: false } ? showTask : showTask = ShowTelevisionsCore();
    private async Task ShowTelevisionsCore()
    {
        if (environment is null || shuttingDown) return;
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
                    tv.ReturnToHost += ReturnToHost;
                    tv.FormClosed += (_, _) => { televisions.Remove(id); if (!shuttingDown) UpdateStatus(); };
                    tv.Show();
                    loads.Add(tv.Initialize(environment));
                }
                tv.SetBlack(false); tv.Show();
            }
            UpdateStatus();
            await Task.WhenAll(loads);
        }
        finally { UpdateStatus(); }
    }
    private string Mode => televisions.Count == 0 ? "closed" : televisions.Values.All(t => !t.Visible) ? "hidden" : televisions.Values.Where(t => t.Visible).All(t => t.IsBlack) ? "black" : "show";
    private void UpdateStatus()
    {
        if (shuttingDown) return;
        // Keep the stage computer awake while the remote-control application is running.
        SetThreadExecutionState(0x80000001u | (televisions.Count > 0 ? 0x00000002u : 0u));
        var active = televisions.Values.Where(t => t.Visible && !t.IsBlack).ToArray();
        foreach (var tv in televisions.Values) tv.SetMuted(active.FirstOrDefault() != tv);
        var names = new Dictionary<string, string> { ["closed"] = "電視已關閉", ["black"] = "電視黑幕中", ["hidden"] = "電視暫時隱藏", ["show"] = "電視顯示中" };
        status.Text = $"{(remoteConnected ? "● 手機控制已連線" : "○ 手機控制尚未連線")} ｜ {names[Mode]}（{televisions.Values.Count(t => t.Visible)} 個畫面）｜ {note}";
        bridge.Report(Mode, televisions.Values.Count(t => t.Visible), commandId);
    }
    private void Blackout() { foreach (var tv in televisions.Values) { tv.SetBlack(true); tv.Show(); } note = "黑幕不會暫停遊戲；按顯示電視恢復"; UpdateStatus(); }
    private void ReloadTelevisions() { foreach (var tv in televisions.Values) tv.ReloadPage(); note = "已重新載入；遊戲資料保留"; UpdateStatus(); }
    private void CloseTelevisions() { foreach (var tv in televisions.Values.ToArray()) tv.Close(); televisions.Clear(); note = "程式仍在執行，手機可重新顯示電視"; UpdateStatus(); }
    private void ReturnToHost()
    {
        foreach (var tv in televisions.Values) if (Screen.FromControl(tv).Primary) tv.Hide();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Show(); Activate(); BringToFront(); UpdateStatus();
    }
    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    { if (keyData == Keys.Escape) { ReturnToHost(); return true; } return base.ProcessCmdKey(ref msg, keyData); }
    private void Configure()
    {
        ReturnToHost();
        var screens = Screens();
        var selected = MonitorPolicy.Select(Info(screens), settings.Screens);
        using var dialog = new Form { Text = "選擇要顯示的電視", Size = new Size(650, 440), StartPosition = FormStartPosition.CenterParent, Font = Font, MinimizeBox = false, MaximizeBox = false };
        var list = new CheckedListBox { Dock = DockStyle.Fill, CheckOnClick = true, Font = new Font(Font.FontFamily, 15), IntegralHeight = false };
        foreach (var screen in screens) list.Items.Add($"{screen.DeviceName.Replace(@"\\.\", "")}　{screen.Bounds.Width} × {screen.Bounds.Height}{(screen.Primary ? "（主螢幕）" : "")}", selected.Contains(screen.DeviceName));
        var info = new Label { Text = "Windows 顯示模式請選「延伸」。\n單螢幕會使用主螢幕；多螢幕預設使用前兩個副螢幕。", Dock = DockStyle.Top, Height = 70, Padding = new Padding(10) };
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
            var overlay = new Form { FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.Manual, Bounds = new Rectangle(s.Bounds.Left + 40, s.Bounds.Top + 40, 420, 150), TopMost = true, ShowInTaskbar = false, BackColor = Color.FromArgb(18, 61, 52) };
            overlay.Controls.Add(new Label { Dock = DockStyle.Fill, Text = s.DeviceName.Replace(@"\\.\", "") + (s.Primary ? "\n主螢幕" : ""), Font = new Font("Microsoft JhengHei UI", 36, FontStyle.Bold), ForeColor = Color.White, TextAlign = ContentAlignment.MiddleCenter });
            var timer = new System.Windows.Forms.Timer { Interval = 3000 };
            timer.Tick += (_, _) => { timer.Dispose(); overlay.Close(); };
            overlay.Show(); timer.Start();
        }
    }
    private void DisplaysChanged(object? sender, EventArgs args) { if (!IsDisposed && IsHandleCreated) BeginInvoke(() => { displayTimer.Stop(); displayTimer.Start(); }); }
    private void ReconcileMonitors()
    {
        var screens = Screens();
        var retained = MonitorPolicy.Retain(Info(screens), televisions.Keys);
        foreach (var id in televisions.Keys.Except(retained).ToArray()) { televisions[id].Close(); televisions.Remove(id); }
        foreach (var pair in televisions) pair.Value.Bounds = screens.Single(s => s.DeviceName == pair.Key).Bounds;
        var primary = screens.SingleOrDefault(s => s.Primary);
        if (primary is not null && !screens.Any(s => s.WorkingArea.IntersectsWith(Bounds))) Bounds = primary.WorkingArea;
        note = "螢幕配置已變動；確認設定後再按顯示電視"; UpdateStatus();
    }
}

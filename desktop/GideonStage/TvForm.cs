using Microsoft.Web.WebView2.Core;

namespace GideonStage;

internal sealed class TvForm : Form
{
    public string MonitorId { get; }
    private readonly GameBrowser browser = new(true) { Dock = DockStyle.Fill };
    private readonly Panel blackout = new() { Dock = DockStyle.Fill, BackColor = Color.Black, Visible = false };
    private readonly Label hint = new() { Dock = DockStyle.Bottom, Height = 46, BackColor = Color.FromArgb(9, 24, 47),
        ForeColor = Color.White, TextAlign = ContentAlignment.MiddleCenter, Text = "按 Esc 收起所有電視，返回控制視窗", Font = new Font("Microsoft JhengHei UI", 15) };
    private readonly System.Windows.Forms.Timer hintTimer = new() { Interval = 7000 };
    public event Action? ReturnToHost;
    public event Action<string>? Sound;
    public bool IsBlack { get; private set; }
    public TvForm(Screen screen)
    {
        MonitorId = screen.DeviceName;
        Text = "基甸勇士 TV — " + screen.DeviceName;
        AutoScaleMode = AutoScaleMode.None;
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        Bounds = screen.Bounds;
        ShowInTaskbar = false;
        TopMost = false;
        BackColor = Color.Black;
        Controls.Add(browser);
        Controls.Add(hint);
        Controls.Add(blackout);
        browser.Sound += kind => Sound?.Invoke(kind);
        browser.EscapePressed += () => ReturnToHost?.Invoke();
        hintTimer.Tick += (_, _) => { hint.Visible = false; hintTimer.Stop(); };
        Shown += (_, _) => hintTimer.Start();
        FormClosed += (_, _) => hintTimer.Dispose();
    }
    public Task Initialize(CoreWebView2Environment environment) => browser.Initialize(environment, Program.Page("display.html"));
    public void SetBlack(bool black) { IsBlack = black; blackout.Visible = black; if (black) blackout.BringToFront(); }
    public void SetAudio(bool enabled) => browser.SetAudio(enabled);
    public void ReloadPage() => browser.Reload();
    protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
    { if (keyData == Keys.Escape) { ReturnToHost?.Invoke(); return true; } return base.ProcessCmdKey(ref msg, keyData); }
}

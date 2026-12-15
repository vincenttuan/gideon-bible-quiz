using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GideonStage;

internal sealed class GameBrowser : UserControl
{
    private readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(9, 24, 47) };
    private readonly Panel cover = new() { Dock = DockStyle.Fill, BackColor = Color.FromArgb(9, 24, 47) };
    private readonly Label message = new() { AutoSize = false, Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter,
        ForeColor = Color.White, Font = new Font("Microsoft JhengHei UI", 20), Text = "正在連線，請稍候…" };
    private readonly Button retry = new() { Dock = DockStyle.Bottom, Height = 70, Text = "重新連線", Visible = false, Font = new Font("Microsoft JhengHei UI", 18) };
    private bool ready;
    private bool audioEnabled;
    private readonly bool tv;
    public event Action? EscapePressed;
    public event Action<string>? Sound;
    public GameBrowser(bool television)
    {
        tv = television;
        Controls.Add(web);
        cover.Controls.Add(message);
        cover.Controls.Add(retry);
        Controls.Add(cover);
        cover.BringToFront();
        retry.Click += (_, _) => Reload();
    }
    public async Task Initialize(CoreWebView2Environment environment, string url)
    {
        try
        {
            await web.EnsureCoreWebView2Async(environment);
            if (IsDisposed) return;
            ready = true;
            web.CoreWebView2.Settings.AreDevToolsEnabled = !tv;
            web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = !tv;
            web.CoreWebView2.Settings.IsStatusBarEnabled = false;
            web.CoreWebView2.Settings.AreBrowserAcceleratorKeysEnabled = !tv;
            web.CoreWebView2.IsMuted = true;
            web.CoreWebView2.WebMessageReceived += (_, e) => {
                if (e.Source != Program.Page("display.html")) return;
                try {
                    using var data = System.Text.Json.JsonDocument.Parse(e.WebMessageAsJson);
                    var root = data.RootElement;
                    string? type = root.GetProperty("type").GetString();
                    if (type == "display-ready") ReportAudio();
                    if (type == "display-sound" && audioEnabled) {
                        string? kind = root.GetProperty("kind").GetString();
                        if (kind is "open" or "reveal" or "finish") Sound?.Invoke(kind);
                    }
                } catch (Exception error) { Program.Log("Display message rejected: " + error.Message); }
            };
            web.KeyDown += (_, e) =>
            {
                if (e.KeyCode == Keys.Escape)
                { e.Handled = true; e.SuppressKeyPress = true; BeginInvoke(() => EscapePressed?.Invoke()); }
            };
            web.CoreWebView2.NavigationStarting += (_, e) =>
            {
                if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var target) && target.AbsoluteUri.StartsWith(Program.Site, StringComparison.Ordinal))
                { message.Text = "正在連線，請稍候…"; retry.Visible = false; cover.Visible = true; cover.BringToFront(); }
                else
                {
                    e.Cancel = true;
                    if (!tv) OpenExternal(e.Uri);
                }
            };
            web.CoreWebView2.NewWindowRequested += (_, e) => { e.Handled = true; if (!tv) OpenExternal(e.Uri); };
            web.CoreWebView2.NavigationCompleted += (_, e) =>
            {
                if (e.IsSuccess) cover.Visible = false;
                else Fail("網頁尚未連上\n請檢查網路，再按重新連線。\n按 Esc 可返回主控台。");
            };
            web.CoreWebView2.ProcessFailed += (_, _) => Fail("網頁需要重新載入\n遊戲資料會保留，請按重新連線。\n按 Esc 返回主控台。");
            web.CoreWebView2.Navigate(url);
        }
        catch (Exception e) { Program.Log(e.ToString()); Fail("無法開啟網頁\n請關閉程式後重新開啟。\n" + e.Message); }
    }
    private static void OpenExternal(string uri)
    {
        if (Uri.TryCreate(uri, UriKind.Absolute, out var target) && target.Scheme == "https")
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri) { UseShellExecute = true });
    }
    private void Fail(string text) { if (IsDisposed) return; message.Text = text; retry.Visible = ready; cover.Visible = true; cover.BringToFront(); }
    public void Reload() { if (ready && !IsDisposed) web.CoreWebView2.Reload(); }
    public void NavigateHost() { if (ready) web.CoreWebView2.Navigate(Program.Page("host.html")); }
    public void SetAudio(bool value) { if (audioEnabled == value) return; audioEnabled = value; ReportAudio(); }
    private void ReportAudio() { if (ready && !IsDisposed) web.CoreWebView2.PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(new { type = "stage-audio", enabled = audioEnabled })); }
}

using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace GideonStage;

// Only this dedicated page receives a narrow bridge. Host/TV pages have no native API.
internal sealed class StageBridge : WebView2
{
    public event Action<string, string>? Command;
    public event Action<bool>? Connection;
    public event Action? Ready;
    private readonly string url = Program.Page("stage.html");
    public async Task Initialize(CoreWebView2Environment environment)
    {
        await EnsureCoreWebView2Async(environment);
        CoreWebView2.Settings.AreDevToolsEnabled = false;
        CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        CoreWebView2.IsMuted = true;
        CoreWebView2.NavigationStarting += (_, e) => { if (e.Uri != url) e.Cancel = true; };
        CoreWebView2.NewWindowRequested += (_, e) => e.Handled = true;
        CoreWebView2.WebMessageReceived += (_, e) =>
        {
            if (e.Source != url) return;
            try
            {
                using var data = JsonDocument.Parse(e.WebMessageAsJson);
                var root = data.RootElement;
                switch (root.GetProperty("type").GetString())
                {
                    case "ready": Ready?.Invoke(); break;
                    case "connection": Connection?.Invoke(root.GetProperty("online").GetBoolean()); break;
                    case "command":
                        string? action = root.GetProperty("action").GetString(), id = root.GetProperty("id").GetString();
                        if (action is "show" or "black" or "close" or "reload" && id is { Length: > 0 and <= 80 })
                            BeginInvoke(() => Command?.Invoke(action, id));
                        break;
                    case "diagnostic": Program.Log("Stage page: " + root.GetProperty("message").GetString()); break;
                }
            }
            catch (Exception error) { Program.Log("Bridge message rejected: " + error.Message); }
        };
        CoreWebView2.ProcessFailed += (_, e) => { Program.Log("Stage process failed: " + e.ProcessFailedKind); Connection?.Invoke(false); BeginInvoke(() => CoreWebView2.Reload()); };
        CoreWebView2.Navigate(url);
    }
    public void Report(string mode, int screens, string commandId)
    {
        if (CoreWebView2 is null || IsDisposed) return;
        CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { type = "status", mode, screens, commandId, version = Program.Version }));
    }
    public void Reconnect() { if (CoreWebView2 is not null) CoreWebView2.Reload(); }
}

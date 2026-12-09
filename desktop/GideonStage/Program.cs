using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace GideonStage;

internal static class Program
{
    public const string Version = "1.0.0";
    public const string Site = "https://vincenttuan.github.io/gideon-bible-quiz/";
    public static bool Demo { get; private set; }
    public static string DataFolder { get; private set; } = "";
    public static string Page(string name) => Site + name + (Demo ? "?mode=demo&gameId=demo-local" : "");

    [STAThread]
    private static void Main(string[] args)
    {
        Demo = args.Contains("--demo");
        DataFolder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "GideonBibleQuiz", Demo ? "StageDemo" : "Stage");
        Directory.CreateDirectory(DataFolder);
        string user = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Environment.UserDomainName + "\\" + Environment.UserName)))[..16];
        string key = "Local\\GideonStage-" + user + (Demo ? "-demo" : "");
        using var mutex = new Mutex(true, key, out bool first);
        using var wake = new EventWaitHandle(false, EventResetMode.AutoReset, key + "-wake");
        if (!first) { wake.Set(); return; }
        ApplicationConfiguration.Initialize();
        Application.ThreadException += (_, e) => Report(e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) => Log(e.ExceptionObject.ToString() ?? "Error");
        try
        {
            CoreWebView2Environment.GetAvailableBrowserVersionString();
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show("此電腦需要 Microsoft Edge WebView2 才能顯示遊戲。\n按「是」開啟 Microsoft 官方安裝頁，安裝後再開啟本程式。", "安裝 WebView2", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("https://developer.microsoft.com/microsoft-edge/webview2/") { UseShellExecute = true });
            return;
        }
        using var host = new HostForm(wake);
        Application.Run(host);
    }
    public static void Log(string message)
    {
        try { File.AppendAllText(Path.Combine(DataFolder, "stage.log"), $"{DateTimeOffset.Now:O} {message}\n"); } catch { }
    }
    public static void Report(Exception e)
    {
        Log(e.ToString());
        MessageBox.Show("操作未完成，請再試一次。\n" + e.Message, "基甸勇士電視控制", MessageBoxButtons.OK, MessageBoxIcon.Warning);
    }
}

internal sealed class Settings
{
    public string[]? Screens { get; set; }
    public static Settings Load()
    {
        try { return JsonSerializer.Deserialize<Settings>(File.ReadAllText(Path.Combine(Program.DataFolder, "settings.json"))) ?? new(); }
        catch { return new(); }
    }
    public void Save()
    {
        string path = Path.Combine(Program.DataFolder, "settings.json");
        File.WriteAllText(path + ".tmp", JsonSerializer.Serialize(this));
        File.Move(path + ".tmp", path, true);
    }
}

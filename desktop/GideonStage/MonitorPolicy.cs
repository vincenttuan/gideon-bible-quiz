namespace GideonStage;

public record MonitorInfo(string Id, bool Primary);
public static class MonitorPolicy
{
    // IDs are persisted, never list positions; the primary display need not be DISPLAY1.
    public static string[] Select(IReadOnlyList<MonitorInfo> monitors, string[]? saved)
    {
        if (monitors.Count == 0) return [];
        if (monitors.Count == 1) return [monitors[0].Id];
        if (saved is not null)
            return saved.Where(id => monitors.Any(m => m.Id == id)).Distinct().ToArray();
        return monitors.Where(m => !m.Primary).Take(2).Select(m => m.Id).ToArray();
    }

    // Topology changes only retain existing TVs. They never create an unsolicited primary TV.
    public static string[] Retain(IReadOnlyList<MonitorInfo> monitors, IEnumerable<string> active) =>
        active.Where(id => monitors.Any(m => m.Id == id)).Distinct().ToArray();
}

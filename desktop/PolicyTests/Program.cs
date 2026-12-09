using GideonStage;
int passed = 0;
void Expect(string name, string[] actual, params string[] expected)
{ if (!actual.SequenceEqual(expected)) throw new Exception(name + ": " + string.Join(',', actual)); Console.WriteLine("PASS " + name); passed++; }
MonitorInfo a = new("DISPLAY1", true), b = new("DISPLAY2", false), c = new("DISPLAY3", false), d = new("DISPLAY4", false);
Expect("no screen", MonitorPolicy.Select([], null));
Expect("one screen falls back to primary", MonitorPolicy.Select([a], null), a.Id);
Expect("one screen overrides disconnected saved selection", MonitorPolicy.Select([a], [b.Id]), a.Id);
Expect("two screens use secondary", MonitorPolicy.Select([a,b], null), b.Id);
Expect("three screens use both secondary", MonitorPolicy.Select([a,b,c], null), b.Id,c.Id);
Expect("four screens default to first two secondary", MonitorPolicy.Select([a,b,c,d], null), b.Id,c.Id);
Expect("primary need not be first", MonitorPolicy.Select([a with {Primary=false}, b with {Primary=true}, c], null), a.Id,c.Id);
Expect("saved manual primary allowed", MonitorPolicy.Select([a,b,c], [a.Id,c.Id]), a.Id,c.Id);
Expect("missing manual screen does not take over host", MonitorPolicy.Select([a,b], [c.Id]));
Expect("partial disconnect keeps available selection", MonitorPolicy.Select([a,b], [b.Id,c.Id]), b.Id);
Expect("duplicate IDs removed", MonitorPolicy.Select([a,b], [b.Id,b.Id]), b.Id);
Expect("hot unplug never automatically takes over primary", MonitorPolicy.Retain([a], [b.Id,c.Id]));
Expect("hotplug retains existing TV only", MonitorPolicy.Retain([a,b,c], [b.Id]), b.Id);
Console.WriteLine($"{passed} monitor policy cases passed.");

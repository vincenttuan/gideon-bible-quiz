using System.Media;

namespace GideonStage;

// Match the quiz's gentle open/reveal/final notes. Native playback works without
// a click on the TV and has one owner across all outputs.
internal sealed class StageAudio : IDisposable
{
    private readonly SoundPlayer player = new();
    private MemoryStream? stream;
    public void Play(string kind)
    {
        Stop();
        stream = new MemoryStream(AudioWave.Create(kind));
        player.Stream = stream;
        player.Play();
    }
    public void Stop() { player.Stop(); player.Stream = null; stream?.Dispose(); stream = null; }
    public void Dispose() { Stop(); player.Dispose(); }
}

namespace GideonStage;

public static class AudioWave
{
    public static byte[] Create(string kind)
    {
        double[] notes = kind switch {
            "finish" => [523,659,784,1047], "reveal" => [659,784],
            "open" or "test" => [523,659], _ => []
        };
        if (notes.Length == 0) throw new ArgumentException("Unknown sound", nameof(kind));
        const int rate = 22050;
        int count = (int)((notes.Length * .16 + .3) * rate);
        using var buffer = new MemoryStream();
        using var writer = new BinaryWriter(buffer);
        writer.Write("RIFF"u8); writer.Write(36 + count * 2); writer.Write("WAVEfmt "u8);
        writer.Write(16); writer.Write((short)1); writer.Write((short)1);
        writer.Write(rate); writer.Write(rate * 2); writer.Write((short)2); writer.Write((short)16);
        writer.Write("data"u8); writer.Write(count * 2);
        for (int sample = 0; sample < count; sample++) {
            double amplitude = 0;
            for (int n = 0; n < notes.Length; n++) {
                double t = sample / (double)rate - n * .16;
                if (t >= 0 && t < .3) amplitude += .14 * Math.Min(1, t / .005) * Math.Exp(-14 * t) * Math.Sin(2 * Math.PI * notes[n] * t);
            }
            writer.Write((short)(Math.Clamp(amplitude, -1, 1) * short.MaxValue));
        }
        return buffer.ToArray();
    }
}

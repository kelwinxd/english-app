# Gera a voz PROVISORIA (Windows) e o tempo de cada som (visema) em JSON.
param([string]$Text, [string]$Out, [int]$Rate = 0)
Add-Type -AssemblyName System.Speech
Add-Type -ReferencedAssemblies System.Speech -TypeDefinition @"
using System; using System.Text; using System.Globalization; using System.Speech.Synthesis;
public static class VozLeo {
  // O Windows calcula AudioPosition como se fosse 16 kHz, mas grava o wav em 22,05 kHz.
  const double K = 16000.0 / 22050.0;
  static string N(double d) { return (d * K).ToString("F4", CultureInfo.InvariantCulture); }
  public static string Run(string voice, string text, string wav, int rate) {
    var v = new StringBuilder(); var w = new StringBuilder();
    using (var s = new SpeechSynthesizer()) {
      s.SelectVoice(voice); s.Rate = rate; s.SetOutputToWaveFile(wav);
      s.VisemeReached += (o, e) => v.Append(v.Length > 0 ? "," : "").Append("[" + N(e.AudioPosition.TotalSeconds) + "," + N(e.Duration.TotalSeconds) + "," + e.Viseme + "]");
      s.SpeakProgress += (o, e) => w.Append(w.Length > 0 ? "," : "").Append("[" + N(e.AudioPosition.TotalSeconds) + ",\"" + e.Text.Replace("\"", "") + "\"]");
      s.Speak(text); s.SetOutputToNull();
    }
    return "{\"visemes\":[" + v + "],\"words\":[" + w + "]}";
  }
}
"@
$all = (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'en-*' }
$voice = ($all | Sort-Object { "$($_.VoiceInfo.Gender)" -ne 'Male' } | Select-Object -First 1).VoiceInfo.Name
if (-not $voice) { throw 'Nenhuma voz em ingles instalada.' }
[IO.File]::WriteAllText("$Out.json", [VozLeo]::Run($voice, $Text, "$Out.wav", $Rate))
$voice

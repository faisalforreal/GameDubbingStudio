$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$params=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())) | ConvertFrom-Json
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
 if($params.list){$voice.GetInstalledVoices() | ForEach-Object { if($_.Enabled){$_.VoiceInfo.Name} }; exit}
 if($params.voice -and $params.voice -ne 'System default'){$voice.SelectVoice($params.voice)}
 $voice.Rate=[int]$params.rate
 $voice.SetOutputToWaveFile($params.out)
 $voice.Speak([string]$params.text)
} finally { $voice.Dispose() }

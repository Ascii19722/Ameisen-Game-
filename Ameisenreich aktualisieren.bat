@echo off
rem Ameisenreich: holt bei jedem Doppelklick den neuesten Stand von GitHub und startet das Spiel.
rem Der Spielstand bleibt erhalten.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText('%~f0'); $a=$t.IndexOf(':'+':SKRIPT::')+10; $env:AMEISEN_BAT='%~f0'; Invoke-Expression $t.Substring($a)"
if errorlevel 1 pause
exit /b
::SKRIPT::
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$repo = 'Ascii19722/Ameisen-Game-'
$zweig = 'main'
$version = '44.5.1'
$ziel = Join-Path $env:LOCALAPPDATA 'Ameisenreich'
$exe = Join-Path $ziel 'Ameisenreich.exe'
$tokenDatei = Join-Path $env:LOCALAPPDATA 'Ameisenreich-Token.txt'
# Frueher hiess das Spiel 'Ameisen-Sim': Schluessel und Programm-Ordner weiterbenutzen (spart 150 MB Download)
$alterToken = Join-Path $env:LOCALAPPDATA 'Ameisen-Sim-Token.txt'
if (-not (Test-Path $tokenDatei) -and (Test-Path $alterToken)) { Copy-Item $alterToken $tokenDatei }
$alterOrdner = Join-Path $env:LOCALAPPDATA 'Ameisen-Sim'
Get-Process -Name 'Ameisen-Sim' -ErrorAction SilentlyContinue | Stop-Process -Force
if (-not (Test-Path $ziel) -and (Test-Path (Join-Path $alterOrdner 'Ameisen-Sim.exe'))) {
  try {
    Start-Sleep -Seconds 1
    Rename-Item $alterOrdner 'Ameisenreich'
    Rename-Item (Join-Path $ziel 'Ameisen-Sim.exe') 'Ameisenreich.exe'
  } catch { Write-Host '  (Alter Ordner bleibt, Programm wird neu geladen)' }
}
$neu = Join-Path $env:TEMP 'ameisen-neu.zip'

Write-Host ''
Write-Host '  Ameisenreich: hole den neuesten Stand ...' -ForegroundColor Yellow

function Hole($token) {
  $kopf = @{ 'User-Agent' = 'Ameisenreich' }
  if ($token) { $kopf['Authorization'] = "Bearer $token" }
  Invoke-WebRequest -Uri "https://api.github.com/repos/$repo/zipball/$zweig" -Headers $kopf -OutFile $neu -UseBasicParsing
}

$token = ''
if (Test-Path $tokenDatei) { $token = (Get-Content $tokenDatei -Raw).Trim() }
try { Hole $token }
catch {
  Write-Host ''
  Write-Host '  Das Projekt ist privat. Einmalig wird ein GitHub-Schluessel (Token) gebraucht:' -ForegroundColor Cyan
  Write-Host '   1. Gleich oeffnet sich GitHub im Browser (vorher ggf. anmelden).'
  Write-Host '   2. Token name: Ameisenreich   Expiration: No expiration (oder 1 Jahr)'
  Write-Host '   3. Repository access: "Only select repositories" -> Ameisen-Game- auswaehlen'
  Write-Host '   4. Permissions -> Repository permissions -> Contents: "Read-only"'
  Write-Host '   5. Unten "Generate token" klicken, den Schluessel kopieren'
  Write-Host '   6. Hier ins Fenster einfuegen (Rechtsklick) und Enter druecken'
  Write-Host ''
  Start-Process 'https://github.com/settings/personal-access-tokens/new'
  $token = (Read-Host '  Schluessel').Trim()
  Hole $token
  Set-Content -Path $tokenDatei -Value $token
  Write-Host '  Schluessel gespeichert - beim naechsten Mal geht es ohne.' -ForegroundColor Green
}

# Laeuft das Spiel noch? Dann schliessen (es speichert dabei).
Get-Process -Name 'Ameisenreich' -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }
Start-Sleep -Seconds 1
Get-Process -Name 'Ameisenreich' -ErrorAction SilentlyContinue | Stop-Process -Force

if (-not (Test-Path $exe)) {
  $ezip = Join-Path $env:TEMP "electron-v$version-win32-x64.zip"
  Write-Host '  Lade Electron herunter (einmalig, ca. 150 MB) ...'
  Invoke-WebRequest -Uri "https://github.com/electron/electron/releases/download/v$version/electron-v$version-win32-x64.zip" -OutFile $ezip -UseBasicParsing
  if (Test-Path $ziel) { Remove-Item $ziel -Recurse -Force }
  Expand-Archive -Path $ezip -DestinationPath $ziel -Force
  Rename-Item (Join-Path $ziel 'electron.exe') 'Ameisenreich.exe'
  Remove-Item $ezip -Force
}

Write-Host '  Spiel wird erneuert ...'
$tmp = Join-Path $env:TEMP 'ameisen-neu'
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
Expand-Archive -Path $neu -DestinationPath $tmp -Force
$quelle = (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName
$app = Join-Path $ziel 'resources\app'
if (Test-Path $app) { Remove-Item $app -Recurse -Force }
New-Item -ItemType Directory -Path $app | Out-Null
foreach ($teil in 'index.html', 'src', 'tools', 'electron', 'bilder', 'package.json') {
  if (Test-Path (Join-Path $quelle $teil)) { Copy-Item (Join-Path $quelle $teil) $app -Recurse -Force }
}
# Diese Datei selbst auf den neuesten Stand bringen (der Kopf bis ::SKRIPT:: bleibt immer gleich)
$neueBat = Join-Path $quelle 'Ameisenreich aktualisieren.bat'
if (Test-Path $neueBat) { Copy-Item $neueBat $env:AMEISEN_BAT -Force }
Remove-Item $tmp -Recurse -Force
Remove-Item $neu -Force

# Verknuepfung zum Spiel und diese Datei auf den Desktop
try {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $shell = New-Object -ComObject WScript.Shell
  # Gibt es schon eine Verknuepfung 'Ameisenreich' fuer ein anderes Spiel (z. B. die Godot-Version), bleibt sie unberuehrt
  $linkPfad = Join-Path $desktop 'Ameisenreich.lnk'
  if ((Test-Path $linkPfad) -and ($shell.CreateShortcut($linkPfad).TargetPath -ne $exe)) { $linkPfad = Join-Path $desktop 'Ameisenreich (Zuschauen).lnk' }
  $link = $shell.CreateShortcut($linkPfad)
  $link.TargetPath = $exe
  $link.WorkingDirectory = $ziel
  $link.Save()
  $hier = Join-Path $desktop 'Ameisenreich aktualisieren.bat'
  if ($env:AMEISEN_BAT -ne $hier) { Copy-Item $env:AMEISEN_BAT $hier -Force }
  # alte Verknuepfung mit dem frueheren Namen weg
  $altLink = Join-Path $desktop 'Ameisen-Sim.lnk'
  if (Test-Path $altLink) { Remove-Item $altLink -Force }
} catch { Write-Host "  (Desktop-Verknuepfung: $($_.Exception.Message))" }

Write-Host ''
Write-Host '  Fertig! Das Spiel startet jetzt.' -ForegroundColor Green
Start-Sleep -Seconds 1
Start-Process $exe

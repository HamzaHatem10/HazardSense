# Resumable download that survives dropped connections.
# Usage: .\fetch.ps1 -Url <url> -Out <file> [-Size <expected bytes>]
param([Parameter(Mandatory)][string]$Url, [Parameter(Mandatory)][string]$Out, [long]$Size = 0)

for ($i = 1; $i -le 200; $i++) {
    # -f: never save an HTTP error page into the file
    curl.exe -fsSL -C - --connect-timeout 30 --speed-limit 1000 --speed-time 60 -o $Out $Url
    $code = $LASTEXITCODE
    $have = if (Test-Path $Out) { (Get-Item $Out).Length } else { 0 }
    if ($code -eq 0 -and ($Size -eq 0 -or $have -ge $Size)) { "done: $Out ($have bytes)"; exit 0 }
    # 33 = server does not support range for an already-complete file
    if ($code -eq 33 -and $Size -gt 0 -and $have -ge $Size) { "done: $Out ($have bytes)"; exit 0 }
    "attempt ${i}: curl exit $code, have $have bytes; retrying"
    Start-Sleep -Seconds 3
}
exit 1

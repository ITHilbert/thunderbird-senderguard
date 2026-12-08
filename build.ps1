# Baut vertrauensliste.xpi aus dem Ordner .\vertrauensliste
# (ZIP mit "/" als Pfadtrenner, wie Thunderbird es erwartet)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$src = Join-Path $PSScriptRoot "vertrauensliste"
$manifest = Get-Content (Join-Path $src "manifest.json") -Raw | ConvertFrom-Json
$out = Join-Path $PSScriptRoot ("vertrauensliste-" + $manifest.version + ".xpi")
if (Test-Path $out) { Remove-Item $out -Force }

$zip = [System.IO.Compression.ZipFile]::Open($out, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem $src -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($src.Length + 1).Replace("\", "/")
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $rel) | Out-Null
    }
} finally {
    $zip.Dispose()
}
Write-Output "Erstellt: $out"

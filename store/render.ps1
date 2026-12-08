# Erzeugt Katalog-Icon und Screenshots mit Microsoft Edge (headless) aus den Demo-Seiten in store\screens
$ErrorActionPreference = "Stop"
$edge = @("C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", "C:\Program Files\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw "Microsoft Edge nicht gefunden" }

$screens = Join-Path $PSScriptRoot "screens"
$out = Join-Path $PSScriptRoot "images"
New-Item -ItemType Directory -Force $out | Out-Null
$profileDir = Join-Path $env:TEMP "senderguard-render-profile"

function Save-Shot($page, $file, $w, $h, $extra) {
    $url = "file:///" + ((Join-Path $screens $page) -replace "\\", "/")
    $target = Join-Path $out $file
    if (Test-Path $target) { Remove-Item $target }
    $args = @("--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
        "--user-data-dir=$profileDir", "--force-device-scale-factor=1", "--window-size=$w,$h",
        "--virtual-time-budget=4000", "--screenshot=$target") + $extra + @($url)
    Start-Process -FilePath $edge -ArgumentList $args -Wait -NoNewWindow
    if (-not (Test-Path $target)) { throw "Screenshot fehlgeschlagen: $file" }
    Write-Output "Erstellt: $target"
}

# Icon groß rendern (Headless-Fenster dürfen nicht zu klein sein) und dann verkleinern
Save-Shot "icon.html" "icon-512.png" 512 512 @("--default-background-color=00000000")
Add-Type -AssemblyName System.Drawing
$big = [System.Drawing.Image]::FromFile((Join-Path $out "icon-512.png"))
foreach ($size in 128, 64) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($big, 0, 0, $size, $size)
    $g.Dispose()
    $bmp.Save((Join-Path $out "icon-$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    Write-Output "Erstellt: icon-$size.png"
}
$big.Dispose()
Remove-Item (Join-Path $out "icon-512.png")

Save-Shot "demo-mail.html" "1-warnbanner.png" 1280 800 @()
Save-Shot "demo-mail.html#dialog" "2-link-schutz.png" 1280 800 @()
Save-Shot "demo-options.html" "3-vertrauensliste.png" 1280 800 @()
Save-Shot "demo-options.html#blocked" "4-sperrliste.png" 1280 800 @()

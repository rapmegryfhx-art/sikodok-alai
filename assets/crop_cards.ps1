Add-Type -AssemblyName System.Drawing

$srcPath = "d:\2026\PKP\Rencana Aksi Perubahan\Reminder\sikodok-alai-vercel\assets\mockup_reference.jpg"
$img = [System.Drawing.Image]::FromFile($srcPath)
$W = $img.Width
$H = $img.Height

function Crop-Image($x, $y, $w, $h, $destName) {
    $rect = New-Object System.Drawing.Rectangle($x, $y, $w, $h)
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $w, $h)), $rect, [System.Drawing.GraphicsUnit]::Pixel)
    $destPath = "d:\2026\PKP\Rencana Aksi Perubahan\Reminder\sikodok-alai-vercel\assets\$destName"
    $bmp.Save($destPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    Write-Host "Saved: $destName ($w x $h)"
}

# The 3 Hero Action Cards are located around Y: 23% to 38%
# Card 1 (AGENDA): X: 15% to 39%
$card1X = [int]($W * 0.155)
$card1Y = [int]($H * 0.222)
$card1W = [int]($W * 0.245)
$card1H = [int]($H * 0.165)
Crop-Image $card1X $card1Y $card1W $card1H "card_agenda.png"

# Icon for Card 1 (Calendar 3D):
$ico1X = [int]($W * 0.16)
$ico1Y = [int]($H * 0.235)
$ico1W = [int]($W * 0.08)
$ico1H = [int]($H * 0.14)
Crop-Image $ico1X $ico1Y $ico1W $ico1H "ico_calendar_3d.png"

# Card 2 (LINK): X: 40% to 64%
$card2X = [int]($W * 0.405)
$card2Y = [int]($H * 0.222)
$card2W = [int]($W * 0.245)
$card2H = [int]($H * 0.165)
Crop-Image $card2X $card2Y $card2W $card2H "card_link.png"

# Icon for Card 2 (Link 3D):
$ico2X = [int]($W * 0.41)
$ico2Y = [int]($H * 0.235)
$ico2W = [int]($W * 0.08)
$ico2H = [int]($H * 0.14)
Crop-Image $ico2X $ico2Y $ico2W $ico2H "ico_link_3d.png"

# Card 3 (SANDI-AI): X: 65% to 89%
$card3X = [int]($W * 0.655)
$card3Y = [int]($H * 0.222)
$card3W = [int]($W * 0.245)
$card3H = [int]($H * 0.165)
Crop-Image $card3X $card3Y $card3W $card3H "card_sandiai.png"

# Icon for Card 3 (Shield 3D):
$ico3X = [int]($W * 0.66)
$ico3Y = [int]($H * 0.235)
$ico3W = [int]($W * 0.08)
$ico3H = [int]($H * 0.14)
Crop-Image $ico3X $ico3Y $ico3W $ico3H "ico_shield_3d.png"

# Mascot precise crop:
$mX = [int]($W * 0.165)
$mY = [int]($H * 0.015)
$mW = [int]($W * 0.18)
$mH = [int]($H * 0.23)
Crop-Image $mX $mY $mW $mH "mascot_head.png"

# Slogan at bottom right: X: 73% to 99%, Y: 89% to 98%
$slogX = [int]($W * 0.72)
$slogY = [int]($H * 0.88)
$slogW = [int]($W * 0.27)
$slogH = [int]($H * 0.10)
Crop-Image $slogX $slogY $slogW $slogH "slogan_bottom.png"

# Bottom Left text: X: 0.5% to 14%, Y: 82% to 95%
$blX = [int]($W * 0.005)
$blY = [int]($H * 0.82)
$blW = [int]($W * 0.135)
$blH = [int]($H * 0.14)
Crop-Image $blX $blY $blW $blH "sidebar_bottom_quote.png"

$img.Dispose()

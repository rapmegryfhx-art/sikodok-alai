Add-Type -AssemblyName System.Drawing

$srcPath = "d:\2026\PKP\Rencana Aksi Perubahan\Reminder\sikodok-alai-vercel\assets\mockup_reference.jpg"
$img = [System.Drawing.Image]::FromFile($srcPath)
$W = $img.Width
$H = $img.Height

# Let's crop the mascot with the full cyber ring glow:
# Mascot center is at ~X: 25%, Y: 12%
$x = [int]($W * 0.145)
$y = [int]($H * 0.005)
$w = [int]($W * 0.205)
$h = [int]($H * 0.235)

$rect = New-Object System.Drawing.Rectangle($x, $y, $w, $h)
$bmp = New-Object System.Drawing.Bitmap($w, $h)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $w, $h)), $rect, [System.Drawing.GraphicsUnit]::Pixel)
$bmp.Save("d:\2026\PKP\Rencana Aksi Perubahan\Reminder\sikodok-alai-vercel\assets\mascot_cyber.png", [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()

# Also let's crop the BPS building on the right
$bx = [int]($W * 0.73)
$by = [int]($H * 0.10)
$bw = [int]($W * 0.265)
$bh = [int]($H * 0.38)
$rectB = New-Object System.Drawing.Rectangle($bx, $by, $bw, $bh)
$bmpB = New-Object System.Drawing.Bitmap($bw, $bh)
$gB = [System.Drawing.Graphics]::FromImage($bmpB)
$gB.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$gB.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $bw, $bh)), $rectB, [System.Drawing.GraphicsUnit]::Pixel)
$bmpB.Save("d:\2026\PKP\Rencana Aksi Perubahan\Reminder\sikodok-alai-vercel\assets\building_cut.png", [System.Drawing.Imaging.ImageFormat]::Png)
$gB.Dispose()
$bmpB.Dispose()

$img.Dispose()
Write-Host "Refined crops saved."

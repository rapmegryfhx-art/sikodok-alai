Add-Type -AssemblyName System.Drawing

$srcPath = "d:\2026\PKP\Rencana Aksi Perubahan\Reminder\sikodok-alai-vercel\assets\mockup_reference.jpg"
$img = [System.Drawing.Image]::FromFile($srcPath)
Write-Host "Image size: $($img.Width) x $($img.Height)"

# Function to crop and save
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

# Image is 1024 x 576 or similar aspect ratio. Let's check proportions
# Let's inspect mascot:
# If image is 1024x576 or 1920x1080
$W = $img.Width
$H = $img.Height

# Mascot is around X: 16% to 35%, Y: 0% to 40%
$mascotX = [int]($W * 0.16)
$mascotY = [int]($H * 0.02)
$mascotW = [int]($W * 0.19)
$mascotH = [int]($H * 0.40)
Crop-Image $mascotX $mascotY $mascotW $mascotH "mascot_robot.png"

# Building on the right: X: 70% to 100%, Y: 10% to 50%
$bldgX = [int]($W * 0.70)
$bldgY = [int]($H * 0.10)
$bldgW = [int]($W * 0.30)
$bldgH = [int]($H * 0.45)
Crop-Image $bldgX $bldgY $bldgW $bldgH "bps_building.png"

# Header Banner (from top X: 14% to 100%, Y: 0% to 26%)
$bannerX = [int]($W * 0.13)
$bannerY = 0
$bannerW = [int]($W * 0.87)
$bannerH = [int]($H * 0.28)
Crop-Image $bannerX $bannerY $bannerW $bannerH "header_banner.png"

# BPS Logo from sidebar top (X: 1.5% to 12.5%, Y: 2% to 18%)
$logoX = [int]($W * 0.015)
$logoY = [int]($H * 0.02)
$logoW = [int]($W * 0.11)
$logoH = [int]($H * 0.17)
Crop-Image $logoX $logoY $logoW $logoH "sidebar_bps_logo.png"

$img.Dispose()

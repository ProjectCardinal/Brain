$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$bitmap=[Drawing.Bitmap]::new(1100,580)
$canvas=[Drawing.Graphics]::FromImage($bitmap)
$canvas.TextRenderingHint='AntiAliasGridFit'
function Write-ChartLabel($label,$x,$y,$size,$color,$family='Segoe UI') {
 $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
 $font=[Drawing.Font]::new($family,$size,[Drawing.FontStyle]::Regular,[Drawing.GraphicsUnit]::Pixel)
 $canvas.DrawString($label,$font,$brush,[float]$x,[float]$y)
 $font.Dispose()
 $brush.Dispose()
}
function Add-ChartBar($x,$y,$width,$height,$color) {
 $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($color))
 $canvas.FillRectangle($brush,[float]$x,[float]$y,[float]$width,[float]$height)
 $brush.Dispose()
}
$mint='#82DFCE'
$gold='#FFBE71'
$white='#FBF6EC'
$muted='#BDCED1'
Add-ChartBar 0 0 1100 580 '#10191D'
Write-ChartLabel 'PROJECT CARDINAL   /   SMITHY                                   BALANCE STUDY   01' 48 34 19 $mint 'Consolas'
Write-ChartLabel 'When does the new sword win?' 46 78 46 $white 'Georgia'
Write-ChartLabel 'At Floor 75, the new common sword overtakes a fully enhanced Floor 50 rare at level 4.' 48 147 23 $muted
$labels=@('Floor 75 common   /   Lv 1','Floor 50 rare           /   Lv 25','Floor 50 rare           /   Lv 30','Floor 75 common   /   Lv 4')
$scale=125/[math]::Pow(1.02,25)
$values=@(100,($scale*1.33),($scale*1.38),106)
for($i=0;$i -lt 4;$i++) {
 $y=219+62*$i
 $color=if($i -in 1,2){$gold}else{$mint}
 Write-ChartLabel $labels[$i] 48 $y 22 $white
 Add-ChartBar 353 ($y+6) 594 22 '#2B393E'
 Add-ChartBar 353 ($y+6) (5.4*$values[$i]) 22 $color
 Write-ChartLabel ($values[$i].ToString('F1',[Globalization.CultureInfo]::InvariantCulture)) 968 $y 25 $color 'Consolas'
}
Add-ChartBar 893 211 2 239 '#FDF8ED'
Add-ChartBar 50 476 997 1 '#425055'
Write-ChartLabel 'Power index relative to a fresh Floor 75 common (100). Equal weapon types and attack speeds.' 48 492 20 $muted
Write-ChartLabel 'Assumptions    +2% base per floor    /    +25% rare base    /    +2% per upgrade, then +1% after Lv 10' 48 528 19 $muted
$bitmap.Save((Join-Path $PSScriptRoot 'balance.png'),[Drawing.Imaging.ImageFormat]::Png)
$canvas.Dispose()
$bitmap.Dispose()

# mkiso.ps1 - Gera ISO9660 de PS2 (sem instalar nada, roda no PowerShell do Windows)
# uso: powershell -ExecutionPolicy Bypass -File mkiso.ps1 -Root iso_root -Out PS2RPG.iso
param(
    [Parameter(Mandatory=$true)][string]$Root,
    [Parameter(Mandatory=$true)][string]$Out,
    [string]$VolumeId = "PS2RPG"
)
$ErrorActionPreference = "Stop"
$SECTOR = 2048

function LE32([uint32]$v){ return [byte[]][BitConverter]::GetBytes($v) }
function BE32([uint32]$v){ $b = [BitConverter]::GetBytes($v); [Array]::Reverse($b); return [byte[]]$b }
function LE16([uint16]$v){ return [byte[]][BitConverter]::GetBytes($v) }
function BE16([uint16]$v){ $b = [BitConverter]::GetBytes($v); [Array]::Reverse($b); return [byte[]]$b }
function Both32([uint32]$v){ return [byte[]]((LE32 $v) + (BE32 $v)) }
function Both16([uint16]$v){ return [byte[]]((LE16 $v) + (BE16 $v)) }
function Put([byte[]]$dst, [int]$off, [byte[]]$src){ [Array]::Copy($src, 0, $dst, $off, $src.Length) }
function Txt([string]$s, [int]$len){ return [byte[]][Text.Encoding]::ASCII.GetBytes($s.PadRight($len).Substring(0,$len)) }

$now = Get-Date
function DirDate(){
    return [byte[]]@([byte]($now.Year-1900), [byte]$now.Month, [byte]$now.Day,
                     [byte]$now.Hour, [byte]$now.Minute, [byte]$now.Second, [byte]0)
}
function VolDate(){
    $b = New-Object byte[] 17
    Put $b 0 ([Text.Encoding]::ASCII.GetBytes($now.ToString("yyyyMMddHHmmss") + "00"))
    return ,$b
}
function NoDate(){
    $b = New-Object byte[] 17
    Put $b 0 ([Text.Encoding]::ASCII.GetBytes("0000000000000000"))
    return ,$b
}

function DirRecord([byte[]]$ident, [uint32]$lba, [uint32]$size, [bool]$isDir){
    $len = 33 + $ident.Length
    if($len % 2 -eq 1){ $len++ }
    $r = New-Object byte[] $len
    $r[0] = [byte]$len
    Put $r 2  (Both32 $lba)
    Put $r 10 (Both32 $size)
    Put $r 18 (DirDate)
    if($isDir){ $r[25] = 2 } else { $r[25] = 0 }
    Put $r 28 (Both16 1)
    $r[32] = [byte]$ident.Length
    Put $r 33 $ident
    return ,$r
}

# ---- arquivos (SYSTEM.CNF + executavel) ----
if(-not (Test-Path -LiteralPath $Root)){ throw "Pasta '$Root' nao encontrada" }
$files = @(Get-ChildItem -LiteralPath $Root -File | Sort-Object { $_.Name.ToUpper() } -CaseSensitive)
if($files.Count -eq 0){ throw "Nenhum arquivo em '$Root'" }
if(-not ($files | Where-Object { $_.Name -ieq "SYSTEM.CNF" })){ throw "SYSTEM.CNF nao encontrado em '$Root'" }

# LBAs: 16 PVD, 17 terminador, 18 path table L, 19 path table M, 20 raiz, 21+ arquivos
$lbaRoot = 20; $lbaPTL = 18; $lbaPTM = 19
$cur = 21
$entries = @()
foreach($f in $files){
    $data = [IO.File]::ReadAllBytes($f.FullName)
    $secs = [Math]::Max(1, [int][Math]::Ceiling($data.Length / $SECTOR))
    $entries += ,@{ Name = $f.Name.ToUpper(); Data = $data; Lba = $cur; Secs = $secs }
    $cur += $secs
}
$total = $cur

# ---- diretorio raiz ----
$rootBytes = New-Object byte[] $SECTOR
$pos = 0
$dot    = DirRecord ([byte[]]@(0)) $lbaRoot $SECTOR $true
$dotdot = DirRecord ([byte[]]@(1)) $lbaRoot $SECTOR $true
Put $rootBytes $pos $dot;    $pos += $dot.Length
Put $rootBytes $pos $dotdot; $pos += $dotdot.Length
foreach($e in $entries){
    $rec = DirRecord ([Text.Encoding]::ASCII.GetBytes($e.Name + ";1")) $e.Lba $e.Data.Length $false
    if($pos + $rec.Length -gt $SECTOR){ throw "Arquivos demais para o diretorio raiz" }
    Put $rootBytes $pos $rec; $pos += $rec.Length
}

# ---- path tables (so a raiz) ----
$ptL = New-Object byte[] $SECTOR; $ptM = New-Object byte[] $SECTOR
$ptL[0] = 1; Put $ptL 2 (LE32 $lbaRoot); Put $ptL 6 (LE16 1)
$ptM[0] = 1; Put $ptM 2 (BE32 $lbaRoot); Put $ptM 6 (BE16 1)
$ptSize = 10

# ---- Primary Volume Descriptor ----
$pvd = New-Object byte[] $SECTOR
$pvd[0] = 1; Put $pvd 1 ([Text.Encoding]::ASCII.GetBytes("CD001")); $pvd[6] = 1
Put $pvd 8   (Txt "PLAYSTATION" 32)
Put $pvd 40  (Txt $VolumeId.ToUpper() 32)
Put $pvd 80  (Both32 $total)
Put $pvd 120 (Both16 1)
Put $pvd 124 (Both16 1)
Put $pvd 128 (Both16 $SECTOR)
Put $pvd 132 (Both32 $ptSize)
Put $pvd 140 (LE32 $lbaPTL)
Put $pvd 148 (BE32 $lbaPTM)
Put $pvd 156 $dot
Put $pvd 190 (Txt "" 384)
Put $pvd 574 (Txt "PS2RPG HOMEBREW" 128)
Put $pvd 702 (Txt "" 111)
Put $pvd 813 (VolDate)
Put $pvd 830 (VolDate)
Put $pvd 847 (NoDate)
Put $pvd 864 (NoDate)
$pvd[881] = 1

$term = New-Object byte[] $SECTOR
$term[0] = 255; Put $term 1 ([Text.Encoding]::ASCII.GetBytes("CD001")); $term[6] = 1

# ---- grava ----
if([IO.Path]::IsPathRooted($Out)){ $outPath = $Out } else { $outPath = [IO.Path]::GetFullPath((Join-Path (Get-Location).Path $Out)) }
$fs = [IO.File]::Create($outPath)
try {
    $zeros = New-Object byte[] ($SECTOR*16)
    $fs.Write($zeros, 0, $zeros.Length)
    $fs.Write($pvd, 0, $SECTOR)
    $fs.Write($term, 0, $SECTOR)
    $fs.Write($ptL, 0, $SECTOR)
    $fs.Write($ptM, 0, $SECTOR)
    $fs.Write($rootBytes, 0, $SECTOR)
    foreach($e in $entries){
        $fs.Write($e.Data, 0, $e.Data.Length)
        $pad = $e.Secs*$SECTOR - $e.Data.Length
        if($pad -gt 0){ $p = New-Object byte[] $pad; $fs.Write($p, 0, $pad) }
        Write-Host ("  + {0,-12} {1,9} bytes  (LBA {2})" -f $e.Name, $e.Data.Length, $e.Lba)
    }
} finally { $fs.Close() }
Write-Host ("ISO criada: {0}  ({1} setores, {2} bytes)" -f $outPath, $total, ($total*$SECTOR))

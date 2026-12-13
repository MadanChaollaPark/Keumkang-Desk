# PowerShell 7, following Verify.ps1 -Browser -Printing. Package only explicit files.
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Executable,
    [Parameter(Mandatory)] [ValidateSet('x64','x86')] [string] $Architecture,
    [Parameter(Mandatory)] [string] $Destination,
    [string] $Documents = (Join-Path $PSScriptRoot 'artifacts'),
    [string] $ExpectedCommit = (git -C $PSScriptRoot rev-parse HEAD)
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$binary = Get-Item -LiteralPath $Executable
$project = [xml](Get-Content -LiteralPath "$PSScriptRoot/KeumkangDesk.csproj" -Raw)
$version = $project.Project.PropertyGroup.Version
if ($ExpectedCommit -cnotmatch '^[0-9a-f]{40}$' -or $version -notmatch '^\d+\.\d+\.\d+$' -or
    $binary.Name -cne 'Haeju.exe' -or $binary.VersionInfo.ProductName -ne '해주 종무실' -or
    $binary.VersionInfo.ProductVersion -cne "$version+$ExpectedCommit") {
    throw 'Use a self-contained Haeju release matching the selected commit and version'
}
$reader = [IO.BinaryReader]::new([IO.File]::OpenRead($binary.FullName))
try {
    $reader.BaseStream.Position = 0x3c
    $reader.BaseStream.Position = $reader.ReadInt32() + 4
    $machine = $reader.ReadUInt16()
} finally { $reader.Dispose() }
if (($Architecture -eq 'x64' -and $machine -ne 0x8664) -or ($Architecture -eq 'x86' -and $machine -ne 0x14c)) {
    throw 'Architecture and executable do not match'
}

$files = [ordered]@{
    'Haeju.exe' = $binary.FullName
    'Haeju-Live.pdf' = "$Documents/Haeju-Live.pdf"
    'Haeju-Guide.pdf' = "$Documents/Haeju-Guide.pdf"
    'Haeju-Desk-Card.pdf' = "$Documents/Haeju-Desk-Card.pdf"
    'Haeju-Setup.pdf' = "$Documents/Haeju-Setup.pdf"
    'Haeju-Emergency.pdf' = "$Documents/print-emergency.pdf"
    'Haeju-Checklist.pdf' = "$Documents/print-checklist.pdf"
}
$notices = @('README.md','Apache-2.0.txt','microsoft.aspnetcore.app-LICENSE.txt',
    'microsoft.aspnetcore.app-THIRD-PARTY-NOTICES.txt','microsoft.netcore.app-LICENSE.txt',
    'microsoft.netcore.app-THIRD-PARTY-NOTICES.txt','microsoft.windowsdesktop.app-LICENSE.txt')
foreach ($notice in $notices) { $files["Notices/$notice"] = "$PSScriptRoot/Notices/$notice" }
foreach ($item in $files.GetEnumerator()) {
    $path = Get-Item -LiteralPath $item.Value
    if ($path.Length -le 0 -or ($path.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Check $($item.Key)" }
}
$pages = @{'Haeju-Live.pdf'=2; 'Haeju-Guide.pdf'=12; 'Haeju-Desk-Card.pdf'=1; 'Haeju-Setup.pdf'=2; 'Haeju-Emergency.pdf'=20; 'Haeju-Checklist.pdf'=1}
foreach ($item in $pages.GetEnumerator()) {
    $info = (& pdfinfo $files[$item.Key]) -join "`n"
    if ($LASTEXITCODE -or $info -notmatch '(?m)^Pages:\s+(\d+)\s*$' -or [int]$Matches[1] -ne $item.Value -or $info -notmatch '\(A4\)') {
        throw "Expected printable A4 pages for $($item.Key)"
    }
}

$base = [IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)).FullName
$folder = Join-Path $base "Haeju-$version-Windows-$Architecture"
$target = "$folder.zip"
if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $target)) { throw 'Choose an empty staging location' }
[void][IO.Directory]::CreateDirectory("$folder/Notices")
foreach ($file in $files.GetEnumerator()) {
    Copy-Item -LiteralPath $file.Value -Destination "$folder/$($file.Key)"
}
function Write-DeskLauncher([string] $Name,[string] $Options) {
    $content = @('@echo off','setlocal DisableDelayedExpansion',('start "" "%~dp0Haeju.exe" ' + $Options),'')
    [IO.File]::WriteAllText("$folder/$Name",($content -join "`r`n"),[Text.Encoding]::ASCII)
}
Write-DeskLauncher 'Open-Kumgang.cmd' '--transition'
Write-DeskLauncher 'Check-PC.cmd' '--survey'
Write-DeskLauncher 'Practice.cmd' '--demo --counter'
$start = Get-Content -LiteralPath "$PSScriptRoot/Guide/FirstRun.md" -Raw
$banner = "HAEJU   $version   /   Windows $Architecture`r`nBuild $ExpectedCommit`r`n`r`n"
[IO.File]::WriteAllText("$folder/00-Start.txt",$banner+($start -replace '\r?\n',"`r`n"),[Text.UTF8Encoding]::new($true))

$members = @($files.Keys) + @('Open-Kumgang.cmd','Check-PC.cmd','Practice.cmd','00-Start.txt')
$hashes = [ordered]@{}
foreach ($entry in $members) {
    $hashes[$entry] = (Get-FileHash -Algorithm SHA256 -LiteralPath "$folder/$entry").Hash.ToLowerInvariant()
}
if ($hashes['Haeju.exe'] -ne (Get-FileHash -Algorithm SHA256 -LiteralPath $binary.FullName).Hash) { throw 'Executable copy changed' }
$lines = foreach ($entry in $members) { $hashes[$entry] + '  ' + $entry }
[IO.File]::WriteAllLines("$folder/SHA256SUMS.txt",[string[]]$lines,[Text.Encoding]::ASCII)
$hashes['SHA256SUMS.txt'] = (Get-FileHash -LiteralPath "$folder/SHA256SUMS.txt").Hash.ToLowerInvariant()
$zip = [IO.Compression.ZipFile]::Open($target,[IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($entry in $hashes.Keys) {
        [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,"$folder/$entry",$entry,[IO.Compression.CompressionLevel]::Fastest)
    }
} finally { $zip.Dispose() }
$zip = [IO.Compression.ZipFile]::OpenRead($target)
try {
    if ($zip.Entries.Count -ne $hashes.Count) { throw 'Unexpected file count in archive' }
    foreach ($entry in $hashes.Keys) {
        $stream = $zip.GetEntry($entry).Open()
        try { $hash = Get-FileHash -InputStream $stream -Algorithm SHA256 } finally { $stream.Dispose() }
        if ($hash.Hash -ne $hashes[$entry]) { throw "Archive failed verification for $entry" }
    }
} finally { $zip.Dispose() }
[PSCustomObject]@{
    Archive=$target
    Version=$version
    Architecture=$Architecture
    Commit=$ExpectedCommit
    Entries=$hashes.Count
    ExeSHA256=$hashes['Haeju.exe']
    ArchiveSHA256=(Get-FileHash -LiteralPath $target).Hash.ToLowerInvariant()
}

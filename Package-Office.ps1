#Requires -Version 7.0
<#
.SYNOPSIS
Build the Haeju 2.2.0 dual-architecture office kit from the two release ZIPs.
.DESCRIPTION
Supply the verified SHA-256 values from the private release. Copies only two
executables, printable guides, and notices. Does not read an installation,
open a profile, enroll a desk or start any application.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $ReleaseDirectory,
    [Parameter(Mandatory)] [ValidatePattern('^[0-9a-fA-F]{64}$')] [string] $X64Sha256,
    [Parameter(Mandatory)] [ValidatePattern('^[0-9a-fA-F]{64}$')] [string] $X86Sha256,
    [Parameter(Mandatory)] [string] $Destination
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$version = '2.2.0'
$commit = 'f6466178b415a3da5eef76614dd3ff0369dd4dce'
$hashes = @{x64=$X64Sha256; x86=$X86Sha256}
$expected = @{
    x64='800da9d6ff3f9a021514043a47653ba84a936c9b0b1713637c6746af3a84120d'
    x86='d329f64013b2af86f2254f7113f1fd6d8426d2f52d493896eddf2e038c16c227'
}
$common = @('Haeju-Live.pdf','Haeju-Guide.pdf','Haeju-Setup.pdf','Haeju-Desk-Card.pdf','Haeju-Checklist.pdf',
    'Haeju-Emergency.pdf','Notices/README.md','Notices/Apache-2.0.txt','Notices/microsoft.aspnetcore.app-LICENSE.txt',
    'Notices/microsoft.aspnetcore.app-THIRD-PARTY-NOTICES.txt','Notices/microsoft.netcore.app-LICENSE.txt',
    'Notices/microsoft.netcore.app-THIRD-PARTY-NOTICES.txt','Notices/microsoft.windowsdesktop.app-LICENSE.txt')
$base = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
$parent = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)
$folder = Join-Path $parent "Haeju-$version-Office"
$target = "$folder.zip"
if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $target)) { throw 'Choose an empty staging location' }
foreach ($arch in 'x64','x86') {
    $name = "Haeju-$version-Windows-$arch.zip"
    $stream = [IO.File]::OpenRead((Join-Path $base $name))
    try {
        if ((Get-FileHash -Algorithm SHA256 -InputStream $stream).Hash -ne $hashes[$arch]) {
            throw "Release SHA-256 mismatch for $name"
        }
        $stream.Position = 0
        $zip = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read,$true)
        try {
            if ($zip.Entries.Count -ne 19) { throw "Unexpected release layout in $name" }
            [void][IO.Directory]::CreateDirectory("$folder/$arch")
            $binary = $zip.GetEntry('Haeju.exe')
            $file = "$folder/$arch/Haeju.exe"
            [IO.Compression.ZipFileExtensions]::ExtractToFile($binary,$file,$false)
            if ((Get-FileHash -LiteralPath $file).Hash -ne $expected[$arch] -or
                (Get-Item -LiteralPath $file).VersionInfo.ProductVersion -cne "$version+$commit") {
                throw "Unexpected application for $arch"
            }
            if ($arch -eq 'x64') {
                $stamp = $binary.LastWriteTime
                [void][IO.Directory]::CreateDirectory("$folder/Notices")
            }
            foreach ($part in $common) {
                $item = $zip.GetEntry($part)
                if (!$item -or !$item.Length) { throw "Missing $part in $name" }
                if ($arch -eq 'x64') {
                    [IO.Compression.ZipFileExtensions]::ExtractToFile($item,"$folder/$part",$false)
                } else {
                    $inputStream = $item.Open()
                    try { $digest = (Get-FileHash -Algorithm SHA256 -InputStream $inputStream).Hash }
                    finally { $inputStream.Dispose() }
                    if ((Get-FileHash -LiteralPath "$folder/$part").Hash -ne $digest) {
                        throw "Windows releases disagree on $part"
                    }
                }
            }
        } finally { $zip.Dispose() }
    } finally { $stream.Dispose() }
}
$launchers = [ordered]@{
    'Open-Kumgang.cmd'=' --transition'
    'Open-Haeju.cmd'=''
    'Connect-Desk.cmd'=' --connect'
    'Check-PC.cmd'=' --survey'
    'Practice.cmd'=' --demo --counter'
}
foreach ($launcher in $launchers.GetEnumerator()) {
    $commands = @('@echo off','setlocal DisableDelayedExpansion','set "APP=x86"',
        'if /I "%PROCESSOR_ARCHITECTURE%"=="AMD64" set "APP=x64"',
        'if /I "%PROCESSOR_ARCHITEW6432%"=="AMD64" set "APP=x64"',
        ('start "" "%~dp0%APP%\Haeju.exe"'+$launcher.Value),'')
    [IO.File]::WriteAllText("$folder/$($launcher.Key)",($commands -join "`r`n"),[Text.Encoding]::ASCII)
}
$start = Get-Content -LiteralPath "$PSScriptRoot/Guide/Office.txt" -Raw
[IO.File]::WriteAllText("$folder/00-Start.txt",($start -replace '\r?\n',"`r`n"),[Text.UTF8Encoding]::new($true))
$files = @('00-Start.txt') + @($launchers.Keys) + $common + @('x64/Haeju.exe','x86/Haeju.exe')
$checks = [ordered]@{}
foreach ($file in $files) { $checks[$file] = (Get-FileHash -LiteralPath "$folder/$file").Hash.ToLowerInvariant() }
$lines = foreach ($file in $files) { $checks[$file] + '  ' + $file }
[IO.File]::WriteAllText("$folder/SHA256SUMS.txt",(($lines -join "`r`n")+"`r`n"),[Text.Encoding]::ASCII)
$checks['SHA256SUMS.txt'] = (Get-FileHash -LiteralPath "$folder/SHA256SUMS.txt").Hash
$out = [IO.Compression.ZipFile]::Open($target,[IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($file in $checks.Keys) {
        $entry = $out.CreateEntry($file,[IO.Compression.CompressionLevel]::Fastest)
        $entry.LastWriteTime = $stamp
        $inputStream = [IO.File]::OpenRead("$folder/$file")
        try {
            $stream = $entry.Open()
            try { $inputStream.CopyTo($stream) } finally { $stream.Dispose() }
        } finally { $inputStream.Dispose() }
    }
} finally { $out.Dispose() }
$test = [IO.Compression.ZipFile]::OpenRead($target)
try {
    if ($test.Entries.Count -ne $checks.Count) { throw 'Unexpected number of files' }
    foreach ($file in $checks.Keys) {
        $stream = $test.GetEntry($file).Open()
        try { $digest = (Get-FileHash -Algorithm SHA256 -InputStream $stream).Hash }
        finally { $stream.Dispose() }
        if ($digest -ne $checks[$file]) { throw "Archive failed verification for $file" }
    }
} finally { $test.Dispose() }
[pscustomobject]@{Archive=$target; Entries=$checks.Count; Commit=$commit; ArchiveSHA256=(Get-FileHash -LiteralPath $target).Hash.ToLowerInvariant()}

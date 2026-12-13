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
    [Parameter(Mandatory)] [string] $Destination,
    [ValidatePattern('^[0-9a-f]{40}$')] [string] $ExpectedCommit = (git -C $PSScriptRoot rev-parse HEAD)
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$version = '2.2.0'
$commit = $ExpectedCommit
if ($commit -cnotmatch '^[0-9a-f]{40}$') { throw 'Use the exact source commit of the release' }
$hashes = @{x64=$X64Sha256; x86=$X86Sha256}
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
            $reader = [IO.StreamReader]::new($zip.GetEntry('SHA256SUMS.txt').Open())
            try { $checksums = $reader.ReadToEnd() } finally { $reader.Dispose() }
            if ($checksums -cnotmatch '(?m)^([0-9a-f]{64})  Haeju\.exe\r?$') { throw "Missing program digest in $name" }
            $programHash = $Matches[1]
            $pe = [IO.BinaryReader]::new([IO.File]::OpenRead($file))
            try {
                $pe.BaseStream.Position = 0x3c
                $pe.BaseStream.Position = $pe.ReadInt32() + 4
                $cpu = $pe.ReadUInt16()
            } finally { $pe.Dispose() }
            if (($arch -eq 'x64' -and $cpu -ne 0x8664) -or ($arch -eq 'x86' -and $cpu -ne 0x14c) -or
                (Get-FileHash -LiteralPath $file).Hash -ne $programHash -or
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

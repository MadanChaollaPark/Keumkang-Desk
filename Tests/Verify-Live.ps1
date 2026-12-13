#Requires -Version 7.0
<#
.SYNOPSIS
Verify Haeju 2.2.0 downloads and exercise the programs from the Office ZIP.
.DESCRIPTION
Use -Group Files for a read-only check of the three private Windows downloads.
Use -Group Launch for launchers and offline surveys on a Windows x64 test PC.
Live and Transfer use only disposable test profiles and loopback MariaDB fixtures.
They never start a normal book or read the installed Kumgang settings. Some
trials deliberately stop test processes. Use the same developer prerequisites
as Verify.ps1 -Browser -Database and a local disk with space under artifacts/.
.EXAMPLE
pwsh -File Tests/Verify-Live.ps1 -ReleaseDirectory D:\Haeju -Group Files
.EXAMPLE
pwsh -File Tests/Verify-Live.ps1 -ReleaseDirectory D:\Haeju -Group Live
#>
[CmdletBinding()]
param(
    [string] $ReleaseDirectory,
    [ValidateSet('All','Files','Launch','Live','Transfer')] [string] $Group = 'All',
    [switch] $List
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath "$PSScriptRoot/..").Path
$commit = 'd5a37174af3241540c2b68ba2819b9dd3cb79526'
$expected = [ordered]@{
    Office = '625a1cf3945606da2bedc2b63a6b36b884882a88168f4ad9a8ecf7090c574b6f'
    x64 = '1b80677f3a3ec2be0000501d2f37957747db6ee2d63a8f578598a7428fce744d'
    x86 = 'cddf2723c426be7fceb4e286e16ec5c52fd0bbf2657867ff6b9f8fe706944eeb'
}
$binaries = @{
    x64 = 'dfcb94c03d76a9962a49eea722d19a4e4cd28266874fa3c8bc1cb507c8d7a995'
    x86 = '91e7675e88958a5b6cfdfed111fefc1da4cc8a12737aff5f2b120662c8aa5efb'
}
$jobs = [Collections.Generic.List[object]]::new()
function Register-LiveTrial([string] $Category, [string] $Arch, [string] $Name, [string[]] $Values=@()) {
    if ($Group -in 'All',$Category) {
        $jobs.Add([pscustomobject]@{Group=$Category; Arch=$Arch; Script=$Name; Values=$Values})
    }
}
Register-LiveTrial Launch x64 office-launchers
Register-LiveTrial Launch x64 survey-office
foreach ($arch in 'x64','x86') {
    foreach ($test in 'installed-legacy','source-headers','live-session','live-recovery','live-inflight','live-outage',
        'live-find','live-repeat','live-roundtrip','live-ui','live-find-ui','live-share-ui') {
        Register-LiveTrial Live $arch $test
    }
    Register-LiveTrial Live $arch live-office @('20')
}
Register-LiveTrial Transfer x64 live-large
Register-LiveTrial Transfer x86 live-large
Register-LiveTrial Transfer x64 source-shutdown
Register-LiveTrial Transfer x64 source-snapshot
Register-LiveTrial Transfer x86 source-desks
Register-LiveTrial Transfer x64 source-restart
Register-LiveTrial Transfer x86 source-bulk
if ($List) {
    "Files  three ZIPs, both Windows builds, 2.2.0+$commit"
    foreach ($job in $jobs) { "$($job.Group)  $($job.Arch)  $($job.Script)" }
    return
}
if (!$ReleaseDirectory) { throw 'Supply -ReleaseDirectory with the three original 2.2.0 ZIPs' }
$source = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
$stage = Join-Path $root ('artifacts/verify-live-' + [guid]::NewGuid().ToString('N'))
if ($Group -ne 'Files') {
    if (!$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') { throw 'Use an x64 Windows test PC' }
    if ($Group -ne 'Launch' -and (!$env:MARIADB_BIN -or !(Test-Path -LiteralPath "$env:MARIADB_BIN/mariadb-dump.exe"))) {
        throw 'Set MARIADB_BIN to the private test tools directory'
    }
    [void](Get-Command node -CommandType Application -ErrorAction Stop)
}
foreach ($key in 'x64','x86','Office') {
    $kit = $key -eq 'Office'
    $name = if ($kit) { 'Haeju-2.2.0-Office.zip' } else { "Haeju-2.2.0-Windows-$key.zip" }
    $stream = [IO.File]::OpenRead((Join-Path $source $name))
    try {
        if ((Get-FileHash -Algorithm SHA256 -InputStream $stream).Hash -ne $expected[$key]) { throw "ZIP SHA-256 mismatch in $name" }
        $stream.Position = 0
        $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read,$true)
        try {
            $entries = if ($kit) { 22 } else { 19 }
            if ($archive.Entries.Count -ne $entries) { throw "Unexpected number of files in $name" }
            $platforms = if ($kit) { 'x64','x86' } else { $key }
            foreach ($arch in $platforms) {
                $path = if ($kit) { "$arch/Haeju.exe" } else { 'Haeju.exe' }
                $exe = $archive.GetEntry($path).Open()
                try { $hash = (Get-FileHash -Algorithm SHA256 -InputStream $exe).Hash } finally { $exe.Dispose() }
                if ($hash -ne $binaries[$arch]) { throw "Incorrect $path in $name" }
            }
            if ($kit -and $Group -ne 'Files') {
                [IO.Compression.ZipFileExtensions]::ExtractToDirectory($archive,$stage,$false)
                foreach ($arch in $platforms) {
                    $program = Get-Item -LiteralPath "$stage/$arch/Haeju.exe"
                    if ((Get-FileHash -LiteralPath $program.FullName).Hash -ne $binaries[$arch] -or
                        $program.VersionInfo.ProductVersion -cne "2.2.0+$commit") { throw "Unexpected version in $arch" }
                }
            }
        } finally { $archive.Dispose() }
    } finally { $stream.Dispose() }
    "PASS $name and Windows executable SHA-256"
}
if ($Group -eq 'Files') { return }
$before = @{}
foreach ($id in 'EXE','DESK_TEST_ROOT','HAEJU_VERIFY_RELEASE','HAEJU_ALT_DESK','HAEJU_ROUNDS','HAEJU_HOMES','HAEJU_ROWS','HAEJU_SEATS') {
    $before[$id] = [Environment]::GetEnvironmentVariable($id)
}
$location = Get-Location
$wall = [Diagnostics.Stopwatch]::StartNew()
try {
    Set-Location -LiteralPath $root
    $env:DESK_TEST_ROOT = "$stage/test"
    $env:HAEJU_VERIFY_RELEASE = '2.2.0'
    $env:HAEJU_ROUNDS = '15'
    $env:HAEJU_HOMES = '4000'
    $env:HAEJU_ROWS = '12000'
    $env:HAEJU_SEATS = '20'
    $n = 0
    foreach ($job in $jobs) {
        $n++
        $other = if ($job.Arch -eq 'x64') { 'x86' } else { 'x64' }
        $env:EXE = "$stage/$($job.Arch)/Haeju.exe"
        $env:HAEJU_ALT_DESK = "$stage/$other/Haeju.exe"
        $params = $job.Values
        if ($job.Script -eq 'office-launchers') { $params = @($stage) }
        "[$n/$($jobs.Count)] $($job.Arch) $($job.Script)"
        & node "$PSScriptRoot/$($job.Script).mjs" @params
        if ($LASTEXITCODE) { throw "Failed $($job.Script)" }
    }
    "PASS $n live release checks in $([int]$wall.Elapsed.TotalSeconds) seconds"
} finally {
    foreach ($id in $before.Keys) { [Environment]::SetEnvironmentVariable($id,$before[$id]) }
    Set-Location -LiteralPath $location.Path
}

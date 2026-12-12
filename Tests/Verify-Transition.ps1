#Requires -Version 7.0
<#
.SYNOPSIS
Check the two Haeju 2.1.1 release ZIPs and rehearse the database transition.
.DESCRIPTION
Use a developer checkout on 64-bit Windows. Copy the two unchanged 2.1.1
release ZIPs to the same directory. This verifies the exact builds, including
the executable bytes, before launching any tests. Files checks both archives
without starting the application. List shows the selected tests.

The remaining groups use the same Node, Playwright Core, Chrome and temporary
MariaDB prerequisites as Tests/Verify.ps1. Set MARIADB_BIN to the local MariaDB
test tools directory. The test server listens only on loopback. The application
uses a disposable SELECT account. No production settings, tickets, SQL exports
or human records are needed. Some trials deliberately interrupt test processes.
Use a local development disk with room for test books under artifacts/.
.EXAMPLE
pwsh -File Tests/Verify-Transition.ps1 -ReleaseDirectory D:\Haeju-2.1 -Group Files
.EXAMPLE
pwsh -File Tests/Verify-Transition.ps1 -ReleaseDirectory D:\Haeju-2.1
#>
[CmdletBinding()]
param(
    [string] $ReleaseDirectory,
    [ValidateSet('All','Files','Database','Recovery','Office')]
    [string] $Group = 'All',
    [switch] $List
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$commit = 'a8aaa3533e75aa7aebca679279bd8d25fa176ae1'
$expected = [ordered]@{
    x64 = @{ Archive = '67ff78bd4bd45cc9a3bdb40372d6d5c615560e2838e0f98403488ff70fa00ea0'
             Program = '7d3720cd044b746928a744069d035cf844efefdc99e0134e7b165cf905b0e62d' }
    x86 = @{ Archive = '1b5e2b63a03569e2329b61ea9c1e8901f37711ef0ee146f231e9c8c4baa843e5'
             Program = 'a4c43a05597b3cd22f0ddff647fd15945354f44720c720646e01e2cb59b25c37' }
}
$checks = [Collections.Generic.List[object]]::new()
function Register-TransitionTrial([string]$Category, [string]$Test, [string]$Architecture, [hashtable]$Settings) {
    if ($Group -in 'All',$Category) {
        $checks.Add([pscustomobject]@{Category=$Category; Test=$Test; Architecture=$Architecture; Settings=$Settings})
    }
}
Register-TransitionTrial Database source-snapshot x64 @{HAEJU_HOMES=7500; HAEJU_ROUNDS=30}
Register-TransitionTrial Database source-snapshot x86 @{HAEJU_HOMES=12000; HAEJU_ROUNDS=40}
Register-TransitionTrial Database source-shutdown x64 @{}
Register-TransitionTrial Database source-desks x64 @{}
Register-TransitionTrial Database source-desks x86 @{}
Register-TransitionTrial Recovery source-restart x64 @{HAEJU_ROWS=12000}
Register-TransitionTrial Recovery source-restart x86 @{HAEJU_ROWS=17500}
Register-TransitionTrial Office survey-office x64 @{}
Register-TransitionTrial Office source-bulk x64 @{HAEJU_HOMES=7000; HAEJU_SEATS=20}
Register-TransitionTrial Office source-bulk x86 @{HAEJU_HOMES=8000; HAEJU_SEATS=20}
Register-TransitionTrial Office carry-race x64 @{HAEJU_ROUNDS=100; HAEJU_SEATS=20}
Register-TransitionTrial Office carry-race x86 @{HAEJU_ROUNDS=250; HAEJU_SEATS=20}
if ($List) {
    "Files  x64 and x86 Windows ZIPs, version 2.1.1, source $commit"
    foreach ($check in $checks) { "$($check.Category)  $($check.Test)  $($check.Architecture)" }
    return
}
if (!$ReleaseDirectory) { throw 'Supply the directory containing both 2.1.1 ZIPs with -ReleaseDirectory.' }
$packages = (Resolve-Path -LiteralPath $ReleaseDirectory).Path
function Confirm-TransitionArchive([string]$Arch, [string]$Destination) {
    $name = "Haeju-2.1.1-Windows-$Arch.zip"
    $source = Join-Path $packages $name
    $stream = [IO.File]::OpenRead($source)
    try {
        $hash = (Get-FileHash -Algorithm SHA256 -InputStream $stream).Hash
        if ($hash -ne $expected[$Arch].Archive) { throw "Archive SHA-256 mismatch for $name" }
        $stream.Position = 0
        $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Read, $true)
        try {
            $program = $zip.GetEntry('Haeju.exe')
            if ($zip.Entries.Count -ne 17 -or !$program) { throw "Unexpected 2.1.1 archive layout in $name" }
            $reader = $program.Open()
            try { $inner = (Get-FileHash -Algorithm SHA256 -InputStream $reader).Hash }
            finally { $reader.Dispose() }
            if ($inner -ne $expected[$Arch].Program) { throw "Executable SHA-256 mismatch for $name" }
            if ($Destination) {
                $target = Join-Path $Destination $Arch
                [void][IO.Directory]::CreateDirectory($target)
                $dest = Join-Path $target 'Haeju.exe'
                [IO.Compression.ZipFileExtensions]::ExtractToFile($program, $dest, $false)
                if ((Get-FileHash -LiteralPath $dest).Hash -ne $inner -or
                    (Get-Item -LiteralPath $dest).VersionInfo.ProductVersion -cne "2.1.1+$commit") {
                    throw "Unexpected Windows application in $name"
                }
                return $dest
            }
        } finally { $zip.Dispose() }
    } finally { $stream.Dispose() }
}
foreach ($arch in $expected.Keys) {
    Confirm-TransitionArchive $arch ''
    "PASS $arch release ZIP and executable SHA-256"
}
if ($Group -eq 'Files') { return }
if (!$IsWindows -or ![Environment]::Is64BitOperatingSystem) { throw 'The mixed Windows trials need a 64-bit Windows test computer.' }
$null = Get-Command node -CommandType Application -ErrorAction Stop
if ($Group -ne 'Recovery') {
    if (!$env:MARIADB_BIN -or !(Test-Path -LiteralPath "$env:MARIADB_BIN/mariadb-dump.exe" -PathType Leaf)) {
        throw 'Set MARIADB_BIN to the test tools, as for Verify.ps1 -Database.'
    }
}
$folder = Join-Path $root ('artifacts/transition-' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($folder)
$executables = @{}
foreach ($arch in $expected.Keys) { $executables[$arch] = Confirm-TransitionArchive $arch $folder }
$prior = @{}
$names = @('EXE','DESK_TEST_ROOT','HAEJU_ALT_DESK','HAEJU_HOMES','HAEJU_ROUNDS','HAEJU_SEATS','HAEJU_ROWS')
foreach ($name in $names) { $prior[$name] = [Environment]::GetEnvironmentVariable($name) }
$initial = Get-Location
$wall = [Diagnostics.Stopwatch]::StartNew()
try {
    Set-Location -LiteralPath $root
    if ($Group -ne 'Recovery') {
        & node --input-type=module -e "await import('playwright-core')"
        if ($LASTEXITCODE) { throw 'Playwright Core is required for the database and office UI tests.' }
    }
    $i = 0
    foreach ($job in $checks) {
        $i++
        $which = $job.Architecture
        $other = if ($which -eq 'x64') { 'x86' } else { 'x64' }
        $env:EXE = $executables[$which]
        $env:HAEJU_ALT_DESK = $executables[$other]
        $env:DESK_TEST_ROOT = $folder
        foreach ($name in 'HAEJU_HOMES','HAEJU_ROUNDS','HAEJU_SEATS','HAEJU_ROWS') {
            $value = $job.Settings[$name]
            [Environment]::SetEnvironmentVariable($name, $value)
        }
        $test = Join-Path $PSScriptRoot ($job.Test + '.mjs')
        "[$i/$($checks.Count)] $which  $($job.Test)"
        & node $test
        if ($LASTEXITCODE) { throw "Failed $($job.Test) on $which" }
    }
    "PASS $i transition tests in $([math]::Round($wall.Elapsed.TotalSeconds)) seconds"
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $prior[$name]) }
    Set-Location -LiteralPath $initial.Path
}

# Run from a private working copy on 64-bit Windows. Only test folders are used.
[CmdletBinding()]
param(
    [string] $Executable = 'dist\Haeju.exe',
    [string] $PriorExecutable,
    [string] $Haeju20Executable,
    [string] $Haeju211Executable,
    [switch] $Browser,
    [switch] $Database,
    [switch] $Printing,
    [switch] $Scale,
    [switch] $Endurance,
    [ValidateRange(0,20)] [int] $OfficeSeats = 0,
    [string] $AlternateDeskExecutable,
    [switch] $List
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$previous = $env:EXE
$beforePrint = $env:PRINT_CHECK
$beforeDesk = $env:HAEJU_ALT_DESK
$initial = Get-Location
try {
    Set-Location -LiteralPath $root
    if ($OfficeSeats -eq 1) { throw "Use zero or between 2 and 20 desks" }
    if ($Printing -or $OfficeSeats) { $Browser = $true }
    $suite = [Collections.Generic.List[object]]::new()
    function Register-DeskTest([string] $Name, [string[]] $Values = @()) {
        $suite.Add(@{ Name = $Name; Arguments = $Values })
    }
    if (!$List) {
        $env:EXE = (Resolve-Path -LiteralPath $Executable).Path
        if (!(Test-Path -LiteralPath $env:EXE -PathType Leaf)) { throw 'Haeju executable missing' }
        if ($PriorExecutable) { $PriorExecutable = (Resolve-Path -LiteralPath $PriorExecutable).Path }
        if ($Haeju20Executable) { $Haeju20Executable = (Resolve-Path -LiteralPath $Haeju20Executable).Path }
        if ($Haeju211Executable) { $Haeju211Executable = (Resolve-Path -LiteralPath $Haeju211Executable).Path }
        if ($AlternateDeskExecutable) { $AlternateDeskExecutable = (Resolve-Path -LiteralPath $AlternateDeskExecutable).Path }
        $env:HAEJU_ALT_DESK = $AlternateDeskExecutable
        if ($Database -and (!$env:MARIADB_BIN -or !(Test-Path -LiteralPath (Join-Path $env:MARIADB_BIN 'mariadb-dump.exe')))) {
            throw 'Set MARIADB_BIN to the private MariaDB test bin directory'
        }
        if ($Printing) {
            Get-Command -Name pdfinfo -ErrorAction Stop | Out-Null
            $env:PRINT_CHECK = '1'
        } else { $env:PRINT_CHECK = $null }
        if ($Browser) {
            & node --input-type=module -e "await import('playwright-core')"
            if ($LASTEXITCODE) { throw 'Playwright Core is required for the browser suite' }
        }
    }
    Register-DeskTest smoke @($env:EXE)
    foreach ($name in 'archives','workbook','member-sheet','sheet-review','kumgang-list','registers','dump-safety','sql-variants','coverage','legacy-map','member-link','proof','carry','balance-holds','empty-fields','supplements','households','household-head','source-identity','events','enroll-race','roster','roster-source','dates','counter','payment-race','duplicate-posting','counter-watch','emergency','subscriptions','finance','handover','daybook-model','budgets','receipts','recovery','storage-safety','content-check','book-position','office-check','desk-pending','portable','repeat-backup','rescue','request-identity','retry-restore','sync-pages') {
        if ($name -eq 'balance-holds' -and $Haeju20Executable) { Register-DeskTest $name @($Haeju20Executable) }
        else { Register-DeskTest $name }
    }
    if ($PriorExecutable) { Register-DeskTest upgrade @($PriorExecutable) }
    if ($Haeju20Executable) {
        Register-DeskTest upgrade-2 @($Haeju20Executable)
        Register-DeskTest upgrade-network @($Haeju20Executable)
    }
    if ($Haeju211Executable) { Register-DeskTest upgrade-network @($Haeju211Executable) }
    if ($Browser) {
        foreach ($name in 'flow','payment-race-ui','duplicate-posting-ui','bridge-ui','data-proof','sheet-review-ui','kumgang-list-ui','registers-ui','coverage-ui','survey','day-proof','source-scope-ui','guide-images','books','external','backup-compare','dated','issues','member-link-ui','busy-transition','invitations-ui','invitation-check','desk-kits','waiting-desk','limited-counter','masked-counter','active-revoke','shift','setup','reconnect','shortcuts','screen','reading','paging-ui','search-ui','search-refresh','members-ui','modum','contacts','events-ui','enroll-review-ui','roster-ui','counter-ui','counter-source','lesson','counter-watch-ui','form-retry','rollover','restore-counter','desk-trail','emergency-ui','dates-ui','memorial-days','subscriptions-ui','finance-ui','handover-ui','budgets-ui','statement','overlap','receipts-ui','papers','recital','recovery-ui','rescue-ui','portable-ui','repeat-ui','office-check-ui') {
            Register-DeskTest $name
        }
    }
    if ($Printing) { Register-DeskTest guide-pdf }
    if ($Database) {
        Register-DeskTest mysql
        if ($Haeju211Executable) { Register-DeskTest live-upgrade @($Haeju211Executable) }
        Register-DeskTest installed-legacy
        Register-DeskTest source-headers
        Register-DeskTest live-session
        Register-DeskTest live-recovery
        Register-DeskTest live-outage
        Register-DeskTest live-inflight
        Register-DeskTest live-find
        Register-DeskTest live-repeat
        if ($OfficeSeats -ge 3 -and $AlternateDeskExecutable) { Register-DeskTest live-office @("$OfficeSeats",$AlternateDeskExecutable) }
        elseif ($OfficeSeats -ge 3) { Register-DeskTest live-office @("$OfficeSeats") }
        else { Register-DeskTest live-office }
        Register-DeskTest tls-dump
        Register-DeskTest serial-live
        Register-DeskTest transition-route
        Register-DeskTest source-scope
        if ($Browser) { foreach ($name in 'mysql-ui','live-ui','live-find-ui','live-share-ui','source-check','source-outage','catalog','legacy-voids') { Register-DeskTest $name } }
    }
    if ($Scale) {
        Register-DeskTest interrupted-postings
        Register-DeskTest trail-volume
        Register-DeskTest sheet-volume
        Register-DeskTest calendar-span
        Register-DeskTest heavy-book @('--commit-both')
        Register-DeskTest scale @('17000')
        Register-DeskTest sync-pages @('20000','19')
        if ($Browser) {
            Register-DeskTest search-load @('50000')
            Register-DeskTest exact-ledger
        }
    }
    if ($OfficeSeats) {
        Register-DeskTest kit-office @("$OfficeSeats")
        $continuity = $OfficeSeats -ge 4 -and ($OfficeSeats % 2) -eq 0
        if ($AlternateDeskExecutable) {
            if ($continuity) { Register-DeskTest continuity @("$OfficeSeats",$AlternateDeskExecutable) }
            Register-DeskTest browser-office @("$OfficeSeats",$AlternateDeskExecutable)
        } else {
            if ($continuity) { Register-DeskTest continuity @("$OfficeSeats") }
            Register-DeskTest browser-office @("$OfficeSeats")
        }
    }
    if ($Endurance) {
        Register-DeskTest idle
        Register-DeskTest repeat-clock
        Register-DeskTest cluster @('30','75')
        if ($Database) {
            Register-DeskTest live-expiry
            if ($OfficeSeats -eq 20) { Register-DeskTest live-shift @('21','30') }
            Register-DeskTest periodic
            if ($Browser) { Register-DeskTest periodic-ui }
            Register-DeskTest opening
        }
        $soak = Join-Path $root ('artifacts\endurance-' + [guid]::NewGuid().ToString('N'))
        if (!$List) { New-Item -ItemType Directory -Path $soak | Out-Null }
        Register-DeskTest soak @($env:EXE,$soak,'30','90')
    }
    $i = 0
    $wall = [Diagnostics.Stopwatch]::StartNew()
    foreach ($job in $suite) {
        $i++
        $script = Join-Path $PSScriptRoot ($job.Name + '.mjs')
        if (!(Test-Path -LiteralPath $script -PathType Leaf)) { throw "Missing $script" }
        Write-Output "[$i/$($suite.Count)] $($job.Name)"
        if ($List) { continue }
        $values = $job.Arguments
        & node $script @values
        if ($LASTEXITCODE -ne 0) { throw "Failed $($job.Name) (exit $LASTEXITCODE)" }
    }
    if (!$List) { Write-Output "PASS $i test runs in $([math]::Round($wall.Elapsed.TotalSeconds)) seconds" }
} finally {
    $env:EXE = $previous
    $env:PRINT_CHECK = $beforePrint
    $env:HAEJU_ALT_DESK = $beforeDesk
    Set-Location -LiteralPath $initial.Path
}

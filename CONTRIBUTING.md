# Working on Haeju

[Keumkang-Desk](README.md) is the repository for Haeju. Kumgang is the older application that Haeju can read from. Use synthetic records for development. Keep real office data, database settings, backups and invitation files outside the checkout.

[Source map](#source-map) · [Build and verify](#build-and-verify) · [Recovery rehearsal](#recovery-rehearsal) · [Package a release](#package-a-release)

## Source map

The [single .NET project](KeumkangDesk.csproj) builds `Haeju.exe`. Start with the feature you are changing. For example, a receipt change can involve [Receipts.cs](src/Finance/Receipts.cs), [receipts.js](Ui/receipts.js), the [functional test](Tests/receipts.mjs) and the [browser test](Tests/receipts-ui.mjs).

| Directory | Responsibility |
| --- | --- |
| [Host](src/Host) | [Startup and HTTP routes](src/Host/Program.cs), local sessions, Windows integration and practice mode |
| [Books](src/Books) | Book selection, SQLite storage, transactions, history and integrity checks |
| [Recovery](src/Recovery) | Haeju checkpoints, external backups and recovery |
| [Members](src/Members) | Households, groups and member spreadsheets |
| [Events](src/Events) | Calendar, ceremonies, enrollment and recurring requests |
| [Finance](src/Finance) | Accounts, budgets and receipts |
| [Counter](src/Counter) | Front desk operations, paper slips, payment checks and shift handover |
| [Sharing](src/Sharing) | Pairing, invitations, desk kits and synchronization |
| [Kumgang/Source](src/Kumgang/Source) | Installed database detection, PC surveys and database access |
| [Kumgang/Live](src/Kumgang/Live) | Live search and access for individual desks |
| [Kumgang/Import](src/Kumgang/Import) | SQL backups, legacy tables and temporary registers |
| [Kumgang/Transfer](src/Kumgang/Transfer) | Preview, match, reconcile and apply records |

Keep related partial declarations in the feature directory and use the existing `KeumkangDesk` namespace. [Store.cs](src/Books/Store.cs) and [Work.cs](src/Books/Work.cs) are the starting points for shared storage and transaction handling.

The project embeds files directly under [Ui](Ui). [index.html](Ui/index.html) references their names and controls script order. The PowerShell runners resolve JavaScript modules directly under [Tests](Tests). Register new cases in the relevant runner. [Guide](Guide) contains the staff manuals, printable HTML and screenshots used for releases.

## Build and verify

Run the commands below from the repository root in PowerShell 7 on Windows x64. Install the .NET 10 SDK and Node 24. The browser tests use an installed Chrome browser and `playwright-core@1.65.1`. The optional database suite uses the Windows MariaDB 11.4.8 tools and a new loopback-only database with synthetic records. The print checks require `pdfinfo`. No production server address or account is accepted by the fixtures.

```powershell
dotnet restore --locked-mode
dotnet publish -c Release -r win-x64 --self-contained true --no-restore -o dist
./Tests/Verify.ps1 -Executable dist/Haeju.exe
```

Use `-List` to inspect the selected suite, `-Scale` for large fixtures, `-Endurance` for timed runs, or `-PriorExecutable` to check an upgrade from the previous standalone app. Test results in one machine's loopback environment do not establish the actual LAN, vendor schema or printer compatibility. Verify at a pilot counter before connecting the others.

### Browser, database and print checks

```powershell
npm install --no-save --package-lock=false --ignore-scripts playwright-core@1.65.1
$env:MARIADB_BIN = 'D:\test-tools\mariadb-11.4.8-winx64\bin'
./Tests/Verify.ps1 -Executable dist/Haeju.exe -Browser -Database -Printing
# Optional mixed 64/32-bit office test. Allow memory for 20 local apps and browser sessions.
dotnet publish -c Release -r win-x86 --self-contained true --no-restore -o dist-x86
./Tests/Verify.ps1 -Executable dist/Haeju.exe -Browser -OfficeSeats 20 -AlternateDeskExecutable dist-x86/Haeju.exe
```

With `-Database` the installed-source, lookup and office suites use disposable MariaDB instances. The tests cover transport consent, changed targets, Korean encodings, per-desk withdrawal, partial lists, untouched source data and read-only transaction logs. Use `-OfficeSeats 20` with `-Database` for one primary and 19 paired clients. The default connection check uses TLS. The optional `--check-source --allow-installed-legacy` runs only the installed schema and zero-row projections with the described transport risk, and does not grant interactive consent.

With `-Database` the transition test uses two private, disposable local servers. It checks rejection of a server without TLS, a real SQL export of all 15 supported tables, a matching encrypted replica, mixed EUC-KR and UTF-8, nontransactional tables, source refresh, receipt preservation and a clean restore. These synthetic tests cannot confirm any office's actual schema or connectivity.

### Recovery rehearsal

For a recovery rehearsal, run the following with your local standalone builds. The optional last argument alternates between editions on successive desks. Use an even number of desks from 4 to 20. The first exercise replaces a simulated primary, verifies an encrypted restore, pairs the counters again and reconciles a numbered paper receipt. The second keeps two different books separate even with the same household numbers and contact details. The third begins in a blank book, registers members and payments from every desk, then links the records when an export arrives. With 20 desks it checks 80 provisional members across two approval batches. All three exercises use fresh test folders and loopback connections.

```powershell
$env:EXE = (Resolve-Path dist/Haeju.exe).Path
node Tests/continuity.mjs 20 dist-x86/Haeju.exe
```

For larger multi-desk browser checks, set `HAEJU_SAMPLE_MEMBERS` to the number of additional invented members before running `Tests/browser-office.mjs`. A value of 2500 adds 2,500 people alongside the participants. Start small when local memory is limited.

## Package a release

Package from a clean checkout after the browser and printing suite has generated the six PDFs with invented records. Choose a fresh staging directory outside the checkout.

```powershell
./Package.ps1 -Executable dist/Haeju.exe -Architecture x64 -Destination ../release
./Package.ps1 -Executable dist-x86/Haeju.exe -Architecture x86 -Destination ../release
```

The script checks the executable's commit and processor type, document pages and archive checksums. The package includes an offline **Check-PC.cmd** and an isolated **Practice.cmd**. These run the adjacent executable with `--survey` and `--demo --counter` respectively. Check the release hashes before use and keep the extraction directory private. Personal data, source settings, invitations, survey files and backups belong outside the release folder.

[Package-Office.ps1](Package-Office.ps1) combines the two verified ZIPs for mixed offices. The release checks in [Verify-Transition.ps1](Tests/Verify-Transition.ps1) and [Verify-Live.ps1](Tests/Verify-Live.ps1) target the original 2.1.1 and 2.2.0 downloads respectively. Use [Verify.ps1](Tests/Verify.ps1) for a fresh build.

The distributed application uses .NET, ASP.NET Core, Windows Desktop, Microsoft.Data.Sqlite, SQLitePCLRaw and MySqlConnector. See the [component notices](Notices/README.md).

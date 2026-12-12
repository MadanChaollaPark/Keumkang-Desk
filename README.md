# 해주 종무실 · Haeju

A standalone Korean temple desk application for 64-bit Windows. It has a local SQLite ledger, a modern light interface, a compact classic view and optional sharing between trusted office PCs. The app runs without a USB license key, a vendor login or a vendor database connection.

[Windows releases](../../releases) · [Korean quick start](Guide/start.html) · [Classic view](Guide/classic.png)

![Modern home screen with practice data](Guide/modern.png)

## 처음 사용할 때

1. Windows 64비트 PC에서 `Haeju.exe`를 두 번 누릅니다. 별도 설치 없이 기본 브라우저가 열립니다. 브라우저가 열리지 않으면 Windows 알림 영역의 연꽃 아이콘을 두 번 누릅니다.
2. 오른쪽 위 **? → 연습 장부 열기**로 예시 자료를 확인합니다. 실제 장부는 빈 상태로 시작합니다. **클래식 / 모던**은 입력 중에도 전환할 수 있습니다.
3. 여러 대가 함께 사용한다면 주 PC 한 대를 정합니다. 각 PC의 **전환 모드 → 장부 코드 확인**에서 12자리 코드를 비교합니다. 서버 주소와 포트, 장부 이름으로 만든 코드입니다. 코드가 다른 장부는 합치지 마세요. 같은 코드가 실제 장부 내용의 일치를 보장하지는 않습니다. 주 PC의 **전환 모드**에서 기존 자료의 복사본만 미리 확인합니다. 기존 금강장사에 입력한 내용은 자동으로 동기화되지 않습니다.
4. 주 PC에서 **PC 연결 → 공유 시작 → 초대 파일 만들기**를 선택합니다. 각 직원 PC에서 실행 파일을 열고 **PC 연결 → 초대 파일 열기**를 누릅니다. 등록된 모든 PC는 장부를 볼 수 있으므로 신뢰하는 직원에게만 초대 파일을 전달합니다.
5. 하루를 마치면 **자료 관리 → 백업 저장**으로 외부 저장 장치에 백업합니다. 비밀번호를 잃어버리면 복원할 수 없습니다. 브라우저만 닫으면 프로그램은 계속 작동합니다. 종료는 알림 영역의 연꽃 아이콘을 우클릭합니다.

## Scope

This is an independent implementation. It contains no vendor program files, recovered source, account credentials, legacy report binaries or live records. It does not modify or activate another product.

| Workflow | Included |
| --- | --- |
| 신도 · 가족 | Name, Dharma name, contact details, member number, household links, birth dates and notes. Find by name, contact number or code with F2. |
| 영가 관리 | Memorial records, related applicants and a printable vertical tablet. |
| 기도 · 행사 접수 | Events, prayer requests, lamp / tablet numbers, partial and subsequent payments, outstanding balances, completion and cancellation. |
| 시주 · 회계 | Income, expenses, payment types, date filters, transaction cancellation with audit reason, CSV downloads and internal confirmation slips. |
| 일정 관리 | Monthly calendar, events, daily schedule, completion status and the Korean lunar date on the dashboard. |
| 운영 | Local encrypted backups, previewable imports, recent changes and optional one-host operation on a trusted private network. |

This release does not replicate all features of the old desktop software. It does not file tax forms, issue official donation certificates, send SMS, reproduce custom Crystal Reports or automatically reconcile the original ledger. Print a test page before using real forms. Imported historical transactions are read-only and excluded from the new totals.

## Import and backup

- Work on a copy. Before committing, compare the preview counts, people, dates and family links to a known source. Test with synthetic or de-identified data first. Keep the original database backup separately. A machine image, a copied program folder and a MySQL dump serve different purposes.
- Member CSV files support UTF-8 and CP949. Excel support reads simple cell values in `xl/worksheets/sheet1.xml` from an unlocked .xlsx file. Use the CSV template for column names. Store phone numbers as text, and convert formulas to values first. Flat sheets do not reconstruct family links.
- The data-only parser recognizes common MySQL dump statements for `sindo1`, `sindo2`, `youngga`, `hmaster`, `haengsa` and `suib`. It maps selected fields, never executes the SQL and skips unrelated tables. It reads column names from CREATE TABLE or an explicit INSERT column list. Family, lunar calendar and memorial mappings must be checked. No unverified accounting balance is transferred to the new ledger.
- Import a single site’s backup only once. The same file is rejected on repeat and matching external IDs are skipped. There is no two-way sync, merge guarantee, undo for an entire import or incremental migration from subsequent dumps. Preview and verify before applying. Limits include 100 MiB input and 200,000 selected SQL rows or 150,000 spreadsheet rows. The legacy importer has only been tested with synthetic data.
- The local Windows account controls access to the app. SQLite records and exported CSV files are not encrypted by the app. Secure the Windows account, disk and export destination. The .kdb export uses password-based AES-GCM encryption and includes the change history. Backups do not transfer network permissions. Restore is allowed only into a blank profile with sharing off. Periodically verify a restore into a separate, restricted folder.
- Live data stays at `%LOCALAPPDATA%\KeumkangDesk\office`. Practice mode uses `%LOCALAPPDATA%\KeumkangDesk\practice`. To test a restore, start the executable with `--data "D:\SeparateEmptyFolder"` in a new, protected folder. Do not place the live SQLite file on a shared drive or sync it between PCs. Do not put personal data in this Git repository.

## Shared operation

Sharing is off by default. The primary PC must stay awake and running. The client process and the browser communicate over loopback. The desktop client forwards state reads and writes to the selected host over pinned HTTPS. A named one-time .kdesk invitation expires in 15 minutes, or on host restart. Host identity and registered peer settings are protected by Windows DPAPI. The desktop does not change firewall rules. Use a trusted private LAN, an internally stable address and TCP 47831. Do not expose this service to the public internet. An address change may require re-pairing.

Every invited workstation can see and edit shared business records. Backup, imports, change history, account configuration and financial cancellation are host functions. Staff identity is per paired workstation, not individual logins. Revocation blocks future requests but cannot retract information already viewed, printed or copied. The main computer is a single point of availability. There is no offline queue when a connection fails. Check for the original transaction before retrying a failed save.

## Build and verify

Use Windows, the .NET 10 SDK and NuGet access for the initial restore. The runtime and the web UI ship inside one executable. No system-wide .NET install is required for the published release. Desktop execution requires a current local web browser. The portable build is unsigned.

```powershell
dotnet restore -r win-x64 --locked-mode
dotnet publish -c Release -r win-x64 --self-contained true --no-restore -o dist
node Tests/smoke.mjs dist/Haeju.exe
```

The smoke test uses Node 24, temporary data folders and loopback only. It checks duplicate writes, revisions, ledger consistency, SQL and CSV import, backup and restore, paired client behavior and 20 concurrent writers, including 19 simulated clients. It never opens a LAN interface. Run from a private working folder and retain no production data in tests.

For the optional Chrome UI suite, install `playwright-core@1.65.1` as a local development dependency and run the commands below. The test creates synthetic PDFs and data under ignored `artifacts/`.

```powershell
$env:EXE = (Resolve-Path 'dist\Haeju.exe').Path
node Tests/flow.mjs
node Tests/bridge-ui.mjs
```

The executable bundles the .NET and ASP.NET Core Windows runtimes, Microsoft.Data.Sqlite and SQLitePCLRaw. See [third-party notices](Notices/README.md).

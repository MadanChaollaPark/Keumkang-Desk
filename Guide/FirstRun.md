해주 종무실  /  처음 사용할 때

1. 금강 프로그램, USB 인증키와 백업 원본은 그대로 두세요.
   주 PC에는 x64를, 32비트 Windows 창구에는 x86을 사용합니다.
   기존 해주 장부는 먼저 .kdb로 백업해 열어 보고, 시계 옆 해주를 모두 종료하세요.
   갱신한 장부에는 예전 해주를 쓰지 마세요. 20대 모두 2.2로 맞춥니다.
   압축을 모두 풀고 Haeju.exe를 엽니다. Practice.cmd는 연습용입니다.

2. 장부를 구분합니다.
   각 PC에서 Check-PC.cmd로 01~20번 점검표를 저장합니다. 서버 접속은 하지 않습니다.
   주 PC의 전환 모드 → 여러 PC 대조에서 .hcheck를 함께 열어 묶음과 외부백업 후보를 봅니다.
   코드가 같아도 가구와 거래를 대조하세요. 장부가 다르면 주 PC와 해주 장부를 나눕니다.

3. 주 PC 한 곳에서만 전환 모드를 엽니다.
   금강의 자료백업 → 외부백업을 사용할 수 있으면 새 폴더에 저장하고 복사본으로 진행하세요.
   외장 백업 찾기 → 백업끼리 대조로 최근 사본을 찾거나 SQL 백업 열기를 누릅니다.
   금강 DB 연결 → 이 설정으로 연결만 점검은 읽기 전용 연결과 표를 확인합니다.
   Open-Kumgang.cmd로 전환 모드를 엽니다. 금강 실시간 조회는 한 가구씩 직접 조회합니다.
   ‘암호화 안 됨’은 자료가 노출되거나 바뀔 수 있다는 뜻입니다. 서버까지 보호된 경로가
   확인되지 않으면 연결을 허용하지 말고 SQL 백업을 쓰세요. Haeju-Live.pdf를 참고하세요.
   같은 장부의 일반 창구만 창구 조회 허용에서 선택합니다. 조회 종료로 모두 닫습니다.
   해주에 보관하려면 해주에 가져오기 전 대조를 누릅니다. 조회만으로는 저장되지 않습니다.
   자료 범위 점검, 두 가구와 실제 입금일·금액을 대조한 뒤 해주에 반영합니다.
   양쪽에서 입력한 돈은 두 장부 입금 대조로 확인합니다. 해주에서 금강으로 쓰지 않습니다.
   자료가 없으면 새 업무만 시작합니다. 원본 미납은 보류하세요. 엑셀 임시 조회는 조회용입니다.

4. 주 PC의 자료 관리 → 폴더에 저장 · 검증에서 다른 장치에 .kdb를 저장합니다.
   비밀번호는 따로 보관하세요. 반복 백업은 해주가 실행 중일 때 최대 12시간 유지됩니다.
   PC 연결 → 공유 시작 → 여러 대 초대에서 간편 접수 입력 · 연락처 가림을 검토합니다.
   창구별 폴더 · 해주 포함으로 준비하고 각 창구에는 해당 번호의 폴더만 전달하세요.
   32비트 Windows 창구는 폴더의 Haeju.exe만 같은 버전의 x86으로 바꾸세요.
   한 창구에서 준비된 창구 연결 → 연결 전 점검으로 해주 장부 번호를 먼저 맞춥니다.
   연결 후 같은 분의 신도번호와 미납액을 대조한 뒤 나머지 창구를 연결하세요.
   주 PC에서 처음 설정 → 업무 전 점검을 열고 주 PC 포함 대수를 선택합니다.

5. 전환 시각 이후의 새 수납은 해주에 한 번만 기록합니다.
   저장을 확인할 수 없으면 다시 입력하지 말고 간편 창구 → 마지막 저장 확인을 누르세요.
   주 PC 연결이 끊기면 창구별 종이 양식을 씁니다. 복구 후 한 사람이 빠진 건만 옮깁니다.
   교체한 주 PC는 복원과 대조를 마친 뒤 공유합니다. 각 창구에서 이 창구 저장 대조를 확인하세요.
   마감 시 창구별 현금 대조 후 입력을 멈추고 새 외부 백업이 장부와 일치하는지 확인합니다.

안내서
Haeju-Live.pdf           금강 실시간 조회 · 한국어와 영어
Haeju-Guide.pdf          한국어 사용 안내
Haeju-Desk-Card.pdf      접수대에 놓을 한 장 안내문
Haeju-Checklist.pdf      주 PC 및 접수 PC 점검표
Haeju-Emergency.pdf      01~20번 창구용 비상 양식
Haeju-Setup.pdf          관리자용 영어 안내

Haeju  /  Administrator

Extract the entire folder. Open Haeju-Setup.pdf first. Haeju.exe runs independently on Windows.
Use x64 for the primary PC and x86 for 32-bit counters. Match the release on all desks.
Both executables are unsigned. Verify the hashes against the private release before use.
The launchers run the adjacent Haeju.exe. Check-PC.cmd writes an offline survey and
Practice.cmd uses a separate sample book. Keep actual records out of practice.
Before upgrading, verify an encrypted .kdb backup on a separate device and exit all tray instances.
Books opened by 2.1 require 2.1 or later. Recreate invitations and check shortcuts after an upgrade.
Keep one primary per distinct book. Connect a single pilot and verify the same member and balance.
Open-Kumgang.cmd opens Transition. Select 금강 실시간 조회 on the primary with Kumgang installed.
Haeju-Live.pdf explains lookup, permission for individual desks, and how to retain a reviewed copy.
If the source lacks TLS, records could be read or changed in transit. Use a verified SQL export
unless the route to that server is protected. A workstation image can omit remote records.
Use the temporary Excel lookup only for reference. Hold unverified old balances.
Record new payments once in Haeju. This is a one-way transition with no write-back to Kumgang.
Before closing, stop entry, compare the desk counts and verify a fresh external .kdb backup.
Keep backups, invitations, credentials and office data private. Store the backup password separately.
For an unreadable Haeju book, preserve the original. Haeju.exe --rescue offers a separate recovery book.
Use official procedures for tax receipts and filings, card charges, transfers and SMS.

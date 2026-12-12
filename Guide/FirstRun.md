해주 종무실  /  처음 사용할 때

1. 압축을 모두 풀고 Haeju.exe를 엽니다. 기본 브라우저에서 해주가 열립니다.
   x64는 주 PC와 일반 창구용입니다. 32비트 프로그램이 필요한 창구는 x86을 먼저 연습 장부에서 시험하세요.
   해주는 별도 프로그램입니다. 금강 설치 폴더, 인증키와 백업 원본은 그대로 보관하세요.

2. 실제 업무 전에 Practice.cmd 또는 간편 창구 → 창구 연습으로 연습합니다.
   연습용 자료가 보이면 실제 신도 정보를 입력하지 마세요. 연습 탭을 닫고 실제 화면으로 돌아오세요.

3. PC마다 같은 장부를 쓰는지 모르면 Check-PC.cmd에서 서로 다른 번호로 점검표를 저장합니다.
   주 PC의 전환 모드 → 여러 PC 대조에서 .hcheck 파일을 함께 엽니다.
   이 파일은 설정을 비교하는 데만 사용합니다. 장부의 가구와 거래일, 금액도 확인하세요.

4. 주 PC 한 대에서만 전환 모드를 엽니다. 먼저 백업 사본으로 확인하세요.
   외장 백업 찾기 또는 SQL 백업 열기에서 최근 자료를 고릅니다.
   금강 DB 연결은 승인된 읽기 전용 연결에 사용합니다. 인증서를 확인할 수 없으면 백업 사본을 사용하세요.
   가구 대조와 거래 대조를 마친 뒤에만 해주에 반영합니다. 자료가 없으면 새 업무만 한 장부에 모으세요.
   금강에서 넘어온 미납금은 원장과 대조 후 이어받습니다. 해주에 저장한 내역은 금강으로 전송되지 않습니다.

5. 주 PC에서 PC 연결 → 공유 시작을 누르고 창구별 일회용 초대를 만드세요.
   한 창구에서 먼저 확인한 뒤 나머지를 연결하세요. 각 창구에는 본인의 .kdesk 파일 한 개만 주세요.
   초대 압축 파일, 장부, 비밀번호와 점검표를 배포 폴더에 넣지 마세요. 주 PC는 켜 두세요.

6. 수납 확인이 안 되면 다시 입력하지 마세요. 간편 창구 → 마지막 저장 확인으로 점검합니다.
   주 PC와 연결이 끊기면 Haeju-Emergency.pdf의 창구별 종이 양식에 기록합니다.
   복구 후 담당자 한 명이 저장된 내역을 먼저 확인하고 누락분만 종이 접수로 옮깁니다.
   마감 후 자료 관리 → 백업 저장에서 만든 .kdb를 다른 드라이브에 복사하고 비밀번호는 따로 보관하세요.

안내서
Haeju-Guide.pdf          한국어 사용 안내
Haeju-Desk-Card.pdf      접수대에 놓을 한 장 안내문
Haeju-Checklist.pdf      주 PC 및 접수 PC 점검표
Haeju-Emergency.pdf      01~20번 창구용 비상 양식
Haeju-Setup.pdf          관리자용 영어 안내

Haeju  /  Administrator

Extract the entire folder. Open Haeju-Setup.pdf first. Haeju.exe starts a self-contained Windows app.
Use x64 for the primary and large imports. The optional x86 counter build was tested on a 64-bit Windows host.
Check-PC.cmd saves an offline settings comparison. Practice.cmd opens a separate sample book.
The two launchers run the adjacent Haeju.exe. If scripts are unavailable, use the matching app buttons.
Keep the package in a trusted folder. The executable is unsigned. Verify SHA-256 checksums from your private release.
The data lives in the Windows account that runs Haeju. The application folder alone is not a backup.
Do not send office files to GitHub. Keep passwords separate. Printed Haeju confirmations are for internal use.
The app records payments. It does not process card charges, file taxes or send SMS. Check older balances against the source.
For an upgrade, make and verify a .kdb backup first. Close the old tray app and open the new executable.
Run one primary per book. Confirm the same member and balance from a pilot counter before opening other desks.

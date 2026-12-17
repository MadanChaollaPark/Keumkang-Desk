# 해주 종무실 · Haeju 2.2

해주보살, 해주새요! 해주는 64비트와 32비트 Windows에서 사찰의 신도, 접수, 수납, 일정과 회계를 관리합니다. USB 인증키나 금강 서버 없이 독립적으로 실행됩니다. 금강장사 설치 폴더와 기존 장부는 변경하지 않습니다.

**주 PC와 금강 자료 불러오기에는 x64를 권장합니다.** 32비트 Windows 창구에는 x86 파일을 따로 제공합니다. x86은 64비트 Windows에서 32비트 프로그램으로 시험했습니다. 구형 Windows의 실행 여부는 각 PC에서 연습 장부로 먼저 확인하세요.

[Windows 다운로드](../../releases) · [금강 실시간 조회 / Live lookup](Guide/live.html) · [한국어 사용 안내](Guide/start.html) · [클래식 화면](Guide/classic.png) · [Setup in English](#running-the-office) · [주 PC용 안내](Guide/english.html) · [창구 안내문](Guide/card.html) · [일정 화면](Guide/calendar.png)

![연습 자료를 표시한 해주의 모던 화면](Guide/modern.png)

## 이전 해주에서 갱신할 때

먼저 주 PC에서 현재 장부를 비밀번호로 백업하고 다른 드라이브에 복사하세요. 모든 PC의 해주를 시계 옆 아이콘에서 종료하세요. 새 해주로 장부를 열면 예전 장부의 사본을 먼저 확인하고 관리 형식을 갱신합니다. **갱신된 장부는 해주 2.1 이상으로만 열립니다.** 예전 바로가기로 실행하지 마세요. 주 PC와 창구의 버전을 맞추세요. **PC 연결**에 이 PC의 버전과 x64 또는 x86이 표시됩니다. 두 버전의 비트 수는 달라도 됩니다. 해주 2.0과 2.1은 서로 장부를 쓰지 않습니다. 저장한 등록은 두 PC를 모두 갱신하면 다시 사용할 수 있습니다. 초대 파일은 갱신한 주 PC에서 새로 만드세요.

같은 장부는 한 번만 열립니다. 장부 파일, PC 연결 설정이나 변경 기록이 손상되면 빈 장부를 잘못 쓰지 않도록 실행을 멈춥니다. 원본 폴더와 잠금 파일을 지우지 마세요. 폴더를 네트워크 공유, 동기화 폴더에 두거나 실행 중에 복사하지 마세요. 여러 PC는 해주의 **PC 연결**을 사용하세요.

### 외장 드라이브에 검증한 백업 남기기

주 PC의 **처음 설정** 또는 **자료 관리 → 폴더에 저장 · 검증**에서 비밀번호를 두 번 입력한 뒤 외장 드라이브 폴더를 선택하세요. 해주가 새 .kdb 파일을 쓰고, 다시 읽어 해독과 장부 검사를 마친 뒤 파일 지문을 대조합니다. 기존 백업은 덮어쓰지 않습니다. 다른 드라이브 문자도 같은 물리 디스크일 수 있으니 별도 장치인지 확인하세요. 표시되는 확인 기록은 저장 당시 결과입니다. 보관한 파일은 **백업 파일 확인**에서 다시 검사할 수 있습니다. 비밀번호는 분리해서 보관하세요.

**업무 중 반복 백업**　주 PC의 **폴더에 저장 · 검증**에서 5·15·30·60분 중 간격을 선택하고 확인하면 시작합니다. 기본은 한 번만 저장합니다. 같은 비밀번호로 마지막 백업 파일을 확인하고 변경이 있으면 새 파일을 만듭니다. 파일을 자동으로 삭제하지 않으므로 여유 공간을 확인하세요. 다른 드라이브 문자도 같은 디스크일 수 있습니다. 마지막 사본이 사라지거나 손상되면 반복 백업이 멈춥니다. 새 드라이브는 폴더 선택부터 다시 확인하세요.

브라우저를 닫거나 로그아웃해도 해주가 실행 중이면 최대 12시간 동안 계속합니다. 반복 설정과 Windows 계정으로 보호한 비밀번호는 프로그램을 닫으면 사라집니다. 마감할 때 접수를 멈추고 **자료 관리 → 반복 백업 관리 → 지금 확인 · 저장**을 누르세요. 이력 일치를 보고 반복 종료를 누른 다음 별도 장치를 분리하세요. 해주를 종료한 뒤에는 다음 날 다시 설정해야 합니다.

### 원래 해주 장부가 열리지 않을 때

1. 모든 창구에서 입력을 멈추고 원래 폴더와 외장 백업을 보존하세요. 연결 창구에서 장부를 복원하면 서로 다른 기록이 생깁니다. 주 PC에서만 진행하세요.
2. 주 PC에서 실행 오류 창의 복구 선택을 누르세요. 직접 열 때는 `Haeju.exe --rescue`를 사용하세요. **새 복구 장부에서 사본과 백업 확인**을 누릅니다. 이미 복구했다면 목록에서 복구한 장부를 다시 엽니다.
3. **이 PC의 사본 찾기**는 사본을 만든 Windows 계정에서만 작동합니다. 디스크나 PC를 잃은 경우 다른 드라이브의 비밀번호 백업(.kdb)을 선택하세요. 사찰명, 저장 시각, 최근 거래일과 금액을 대조하세요.
4. 복구는 별도 장부에서 이뤄집니다. 사본을 만든 뒤 받은 금액, 발행한 확인서와 취소 내역을 먼저 대조하세요. 새 백업과 새 장부의 바로가기를 만들고 초대를 다시 발급하세요. 이전 주 PC를 동시에 열어 두지 마세요.

## 첫날 준비

**처음 설정 → 업무 전 점검**에서 이 장부를 쓰는 PC 수를 주 PC 포함으로 지정하세요. 기본값은 20대입니다. 장부와 변경 이력, 당일 마감, 복구 사본, 최근 폴더 백업, 90초 안에 연결한 창구, 버전과 금강 자료 상태를 확인합니다. 창구의 **PC 연결**에 표시된 해주 장부 번호를 주 PC와 대조하세요. 점검 결과를 저장하면 사찰명, 신도, 주소, 거래액, PC 이름과 접속 정보가 빠진 텍스트 파일을 만듭니다. 점검은 금강 서버에 접속하지 않습니다. 실제 원장 대조와 출력은 별도로 확인하세요.

1. **기존 자료를 지킵니다.** 금강장사가 열리는 PC, USB 인증키, 원본 백업을 보관합니다. 기존 프로그램에서 익숙한 두 가구, 마지막 접수 날짜와 금액, 미납 한 건을 적습니다.
2. **장부를 구분합니다.** 각 PC에서 `Haeju.exe` → **전환 모드 → 장부 코드 확인**을 선택합니다. 코드는 서버 주소, 포트, 장부 이름으로 만듭니다. 같은 코드라도 실제 가구와 금액을 대조하세요. 다른 사무실의 자료는 **장부 관리 → 빈 장부 만들기**로 분리합니다.
3. **주 PC 한 대에서만 가져옵니다.** 금강 SQL 백업의 복사본이 있으면 **전환 모드 → SQL 백업 열기**로 엽니다. 위치가 불분명하면 **외장 백업 찾기**에서 폴더를 선택합니다. 허가된 서버에 검증된 보안 연결이 가능하면 **금강 DB 연결**에서 읽기 전용으로 확인합니다. 미리 보기에서 건수, 날짜, 가구와 금액을 확인한 다음 **해주에 반영**을 누릅니다.
4. **원본을 확인할 수 없을 때** 빈 해주 장부 한 곳에 새 업무만 기록하세요. 대조 전에는 기존 미납을 임의로 생성하거나 수납하지 마세요. 나중에 원본을 불러올 때 같은 이름과 휴대전화가 한 명씩만 있으면 보류 목록에서 **같은 분으로 연결 → 신도 연결 미리 보기**를 선택할 수 있습니다. 생일과 가족까지 일치하는지 확인한 뒤 반영하면 해주 신도번호, 접수와 수납을 유지합니다. 불확실하면 보류하세요.
5. **나머지 창구를 연결합니다.** 주 PC의 **PC 연결 → 공유 시작 → 여러 대 초대**에서 2번부터 19개를 발급하면 20대입니다. 새 초대는 **간편 접수 입력 · 연락처 가림**이 기본입니다. 기존 등록은 바뀌지 않습니다. 조회 전용을 포함한 나머지 권한은 전체 연락처를 공유하므로 창구별로 확인하세요. 이름, 가족 관계와 금액은 보입니다. 주 PC에서 주소, 이메일, 생일, 기일, 메모와 축원 내용은 빼고 전화번호는 끝 네 자리만 보냅니다. 신규 등록 때 직접 적은 값은 주 PC에 전달됩니다. 기존 초대는 바뀌지 않습니다. 공유 장부를 조회할 수 있는 분에게만 초대 파일을 전달하세요. **창구별 폴더 · 해주 포함**을 선택하면 담당자 전용 폴더에 PC마다 실행 파일과 전용 초대 한 개를 준비합니다. 전체 폴더는 주 PC에 보관합니다. 한 창구에 해당 번호의 폴더만 복사하고 `Haeju.exe`를 열어 이름과 주소를 확인한 뒤 **연결 전 점검**을 누르세요. 주 PC의 **PC 연결**에 있는 해주 장부 번호와 창구 권한이 맞으면 **주 PC에 연결**합니다. 점검은 초대를 쓰지 않으며 신도나 장부 내역을 요청하지 않습니다. 사용한 초대는 폐기합니다. 기존 장부가 있거나 다른 비트 버전이 필요하면 같은 출시 버전의 해주를 따로 실행하고 **초대 파일 열기**에서 해당 창구의 `.kdesk` 하나만 선택하세요. 한 곳에서 먼저 같은 신도와 같은 금액을 확인한 뒤 나머지를 연결하세요. **초대 파일만 · ZIP**을 쓸 때는 주 PC에서만 압축을 풉니다. 창구별로 장부를 다시 불러오지 마세요.
6. **직원은 간편 창구에서 시작합니다.** 이름, 초성, 전화번호 끝 네 자리로 찾고 가족을 대조합니다. 접수할 때 받은 돈을 함께 기록하면 회계에 한 번 반영됩니다. 같은 금액을 다시 수입으로 입력하지 마세요. **바로가기**를 누르면 현재 Windows 계정에 실행 파일을 저장하고 선택한 장부와 화면을 여는 아이콘을 만듭니다.
7. **백업을 검증합니다.** 주 PC의 **자료 관리 → 백업 저장**에서 암호화된 `.kdb` 파일을 만듭니다. 별도 저장 장치에 복사하고 비밀번호는 따로 보관합니다. **백업 파일 확인**에서 일자와 건수를 확인하고, 별도 빈 장부에 시험 복원합니다. 공유를 끄고 빈 장부에서만 복원할 수 있습니다.

**처음 접수하는 직원은 간편 창구 → 창구 연습 → 연습 장부 따로 열기**를 누르세요. 연습용 탭에서 김서윤 님의 끝번호 1000으로 찾고, 동참금 10만 원을 3만 원과 7만 원으로 나누어 받습니다. 위쪽에 연습용 자료 표시가 있는지 확인하세요. 연습 후에는 연습 탭을 닫고 실제 창구로 돌아옵니다. 간편 창구에서 전화번호 끝 네 자리만 입력하면 휴대전화와 집전화의 끝자리가 정확히 일치하는 분만 표시됩니다. 같은 끝번호가 많으면 `김서윤 1000`처럼 이름과 함께 입력할 수 있습니다.

**간편 창구 → 금강 미납 확인**은 선택한 신도에게 연결된 미납과 대조가 필요한 이전 행사를 따로 보여 줍니다. 새로 접수하지 말고 원장을 확인한 뒤 **미납 이어받기**를 누르세요. 간편 접수 입력 전용 창구는 담당자에게 먼저 요청하고 새로 고침한 다음 **입금**을 누르세요. 금강에서 이미 받은 금액은 해주 수입으로 다시 잡히지 않습니다. 완납 뒤에도 원본이 달라지면 담당자가 확인할 때까지 금강 변경이 표시됩니다.

이전보다 항목이 적은 백업으로 신도나 영가 정보를 갱신하면 기존 전화번호, 주소, 생일, 기일 등이 비어 버릴 수 있습니다. 해주는 비어지는 항목을 **보류 목록**에 표시합니다. ‘휴대전화’처럼 항목 이름으로 찾을 수 있습니다. 원본과 대조하기 전에는 선택하지 마세요. 금강 쪽을 선택한 항목에 한해 빈 정보도 반영하고 대상이 바뀐 연락처의 수신 동의를 해제합니다.

**자동 확인**은 연결을 저장한 주 PC에서 5분, 15분, 30분 또는 1시간 간격으로 금강을 읽고 변경 건수를 알립니다. 이전 버전에서 저장한 주기도 같은 방식으로 동작합니다. 새 자료나 수정 내용을 자동으로 반영하지 않습니다. **전환 모드 → 지금 갱신**에서 최신 자료를 다시 읽고 대조한 뒤 **해주에 반영**을 눌러 주세요. 양쪽에서 바뀐 자료 등 충돌이 있으면 자동 확인이 중지됩니다. 다시 시작하려면 반영할 때 확인 주기를 다시 선택하세요.

**이 PC에서 찾기**는 금강 기본 폴더만 검색합니다. 다른 위치가 필요하면 **path.ini 지정 폴더 찾기**를 눌러 이번 한 번만 검색하세요. **외장 백업 찾기**에서는 폴더를 직접 고릅니다. 미리 보기나 대조 전에 주 PC에 표시된 출처와 전체 경로를 확인하세요. 경로를 확인할 수 없거나 파일이 바뀌면 다시 검색하세요.

다시 반영한 자료에서 이전 행사 접수가 사라지거나 보류되면 해당 미납의 이어받기와 입금도 보류합니다. 이전 내역과 해주 수입은 유지합니다. **전환 모드**에서 같은 장부의 전체 백업으로 접수를 확인하세요. 금액이 달라졌다면 주 PC에서 **미납 대조**를 마쳐야 합니다. **신도·가족·영가만** 읽으면 미납의 보류 상태는 바뀌지 않습니다. 자동 확인 중에도 이전 행사 금액이 달라지거나 접수를 확인할 수 없으면 해당 수납만 보류합니다. 보류 직전에 복구 사본을 만들고 변경 이력에 **금강 수납 보류**를 남깁니다. 마지막으로 반영한 금강 값과 이미 받은 수입은 바꾸지 않습니다. 서버 연결 자체가 끊기면 최신 내용을 알 수 없으므로 마지막 읽기 시각을 확인하세요. 주 PC 실행 중 저장한 연결의 갱신이 실패하면 다음 동기화에서 창구에도 **금강 갱신 확인 필요**가 표시됩니다. 미리 보기만으로는 해제되지 않습니다. 갱신이나 백업 적용 후 다시 대조하세요. 열려 있던 입력 화면이나 주 PC 재시작 뒤에는 알림이 없을 수 있습니다. 미납 수납 전 원장 확인은 계속 필요합니다.

간편 창구에서 저장 중에 창이 닫히면 해주를 열고 **마지막 저장 확인**을 누릅니다. 주 PC가 확인한 접수번호, 수납번호와 저장 당시 받은 금액을 대조합니다. 번호를 찾지 못했을 때는 주 PC 원장을 먼저 확인합니다. 저장 결과 확인은 새 접수나 수납을 만들지 않습니다. 주 PC를 교체하고 2.1에서 만든 백업을 복원한 뒤에도, 원래 창구에서 새 초대로 연결하면 같은 확인 번호를 찾을 수 있습니다. 복원본 표시가 나오면 실제 수납과 다시 대조하세요. 백업 시점 이후에 받은 내역이나 2.0에서 만든 백업은 주 PC에서 직접 대조하세요.

연결을 복구하는 동안 **간편 창구 → 종이 접수**에서 번호가 인쇄된 양식을 사용합니다. 연결 복구 후 저장 여부부터 대조한 뒤 한 사람이 같은 날짜, 창구와 줄 번호로 옮깁니다. 주 PC가 꺼지면 각 창구에서 새 입력을 공유할 수 없습니다. 공유 중 **PC 연결 → 자동 절전 방지**에서 2·4·8·12시간을 선택할 수 있습니다. 전원과 화면 잠금 설정은 그대로이며, 요청 시간 종료·공유 중지·해주 종료 시 해제됩니다. 연꽃 아이콘을 우클릭해 종료할 때까지 주 PC를 켜 두세요.

### 초대 창을 닫았을 때

창구 폴더를 빈 PC에서 처음 열면 연결 대기 화면이 나옵니다. 초대 창을 닫거나 연결이 실패해도 별도 장부에 접수되지 않습니다. **준비된 창구 연결**을 다시 누르거나 새 초대 파일을 요청하세요. 실제로 이 PC를 다른 주 PC로 쓸 때만 **담당자 설정 → 이 PC의 별도 장부 사용**을 선택합니다. 이미 입력한 해주 장부는 그대로 유지되며 주 PC와 자동으로 합쳐지지 않습니다.

### 백업 복원 후 이 창구의 저장 대조

원래 해주 Windows 계정에서 예비 주 PC의 새 초대로 연결합니다. 각 창구의 **간편 창구 → 종이 접수 → 이 창구 저장 대조**에서 요청했던 날짜를 선택하세요. 자정을 넘겼으면 전날도 확인합니다. 취소와 미확인 건부터 실제 받은 금액, 원장, 출력물과 대조하세요. 같은 번호가 보여도 확인 정보가 다르거나 누락될 수 있습니다. 대조는 저장을 반복하지 않습니다.

각 PC에 최근 확인된 5,000건의 요청 시각, 짧은 장부 번호, 처리 번호와 확인용 지문을 보관합니다. 대조할 때 연결된 주 PC에는 확인용 지문만 전송합니다. 이름과 금액은 이 PC의 대조 목록에 별도로 저장하지 않습니다. 창구의 대조 목록은 다른 PC로 복원되지 않습니다. 간편 창구와 일반 신규 접수·수입·지출이 대상입니다. 응답을 확인하지 못한 건은 **마지막 저장 확인**, 행사 일괄 등록·정기 수납과 취소·변경은 원장에서 확인하세요.

### 20대의 금강 장부가 같은지 모를 때

각 컴퓨터에 01~20번을 붙이고 전환 모드의 **여러 PC 대조**에서 해당 번호로 점검표를 저장합니다. 금강 서버에 접속하지 않습니다. USB에 푼 해주 배포 폴더에서 **Check-PC.cmd**를 열어도 같은 점검표를 만들 수 있습니다. 실행 중인 해주 장부를 전환할 필요가 없습니다.

주 PC의 **전환 모드 → 여러 PC 대조**에서 `.hcheck` 파일을 함께 고르면 설정이 같은 PC가 한 묶음으로 표시됩니다. 설정이 없거나 이 PC 안의 서버를 쓰거나 다른 사용자별 설정이 감지되면 별도 대조로 표시합니다. 서로 다른 서버 주소가 같은 장부로 연결되는 경우도 있습니다. 신도 가구, 최근 거래 날짜와 금액까지 일치하는지 확인하기 전에는 장부를 합치지 마세요. 백업 후보는 파일명과 날짜를 기준으로 찾습니다. 내용은 SQL 미리 보기에서 따로 확인하세요.

새 점검표에는 Windows 종류, 해주 버전과 종류, 금강의 외부백업 설정 여부도 포함됩니다. **외부백업 후보 PC**에서 해당 묶음의 금강을 열어 **자료백업 → 외부백업**을 확인하세요. 후보는 설정을 기준으로 한 안내입니다. 실제 권한과 서버 상태는 금강에서 확인해야 합니다. 새 빈 폴더를 사용하세요. 같은 날 받은 파일 이름이 같을 수 있습니다. 예전 점검표에서는 이 정보를 알 수 없습니다.

### 금강 원본을 한 가구씩 확인할 때

주 PC에서 `Open-Kumgang.cmd` 또는 **전환 모드 → 금강 실시간 조회**를 엽니다. 설치된 금강의 단일 DB 설정으로 먼저 보안 연결을 확인합니다. **연결하고 표 확인**은 조회에 사용할 표와 열을 검사하며 실제 기록을 가져오지 않습니다.

- **금강에서 찾기 → 가구 보기**에서 이름·법명, 전화 끝 4자리, 가구번호, 영가명으로 조회합니다. 조회 시각을 보고 **원본 다시 조회**로 최신 상태를 확인하세요. 조회는 해주 장부나 백업에 들어가지 않습니다.
- 한 표에서 검색 결과 25건, 가구별 가족·영가 각 60건, 기타 표는 각각 20건까지 표시합니다. 일부만 표시할 때는 검색을 좁히세요. 같은 거래가 여러 표에 나올 수 있어 합산하지 않습니다.
- **창구 조회 허용**에서 같은 장부의 일반 창구만 선택하세요. 간편 접수, 연락처 가림, 조회 전용 및 다른 장부로 확인된 창구에는 허용하지 않습니다. 먼저 한 대로 대조하세요. 창구는 자체 금강 연결 정보를 사용하지 않습니다.
- **조회 종료** 또는 주 PC의 화면 로그아웃·해주 종료 시 허용이 만료됩니다. 최대 8시간입니다. 조회 창을 닫아도 허용이 유지됩니다. 다음 실행 때 다시 허용해야 합니다.
- **해주에 가져오기 전 대조**는 선택한 범위를 읽습니다. 반영 전 금강 원본과 대조하세요. 보관하려면 **해주에 반영**을 누르고 외부 장치에 백업합니다. 이후 **금강에서 다시 읽기**로 변경 사항을 검토합니다. 새 접수·수납을 금강으로 보내지 않습니다.

### 금강 DB를 계속 읽을 때

주 PC 한 곳에서만 **전환 모드 → 금강 DB 연결**을 엽니다. 기존 설정은 **연결만 점검**, 관리자가 별도로 준 TLS 주소 및 읽기 전용 계정은 **직접 입력 → 이 설정으로 연결만 점검**으로 확인합니다. 점검은 표 구성만 읽습니다. 필수 열이 다른 표가 있으면 원본 버전과 읽을 범위를 확인하세요. 표가 보이지 않으면 권한이 없을 수도 있습니다. 인증서 지문은 별도 경로로 확인한 값만 사용하세요.

서버가 TLS를 지원하지 않으면 보안 주소 또는 최신 SQL 백업을 권장합니다. 보호된 경로에서만 주 PC의 **기존 금강 방식**을 검토하세요. 서버 신원을 확인하지 못하며 자료가 노출·변조될 수 있습니다. 표준 설치의 단일 IPv4 주소만 허용하며 인증서 오류, 다른 연결 설정 또는 직접 입력한 외부 주소에는 적용하지 않습니다. 이 허용은 저장하거나 자동 확인에 사용할 수 없습니다. 이 PC에서 관리하는 복사본용 옵션은 127.0.0.1 또는 ::1 전용입니다. 새 서버로 이전 예정이면 첫 SQL 백업에 옛 서버 코드를 연결하지 않고 장부 이름과 가구를 확인하세요. 이미 묶인 장부와 다른 서버는 자동으로 합치지 않습니다. 다른 주소를 새 장부에서 시험하세요.

**연결하고 미리 보기** 후 가구·거래·누락 건을 대조합니다. 갱신은 수동이 기본입니다. 처음에는 직접 갱신하고 표 변경, 미납과 삭제 표시를 살핍니다. 필요하면 연결을 저장하고 5·15·30·60분 간격을 지정합니다. 동시에 변경될 수 있는 표가 있으면 금강 입력을 잠시 멈추고 직접 대조하세요. 창구에는 마지막 반영분이 보입니다. 금강의 전체 기능을 대신하거나 양쪽 장부를 동시에 갱신하지 않습니다.

### SQL 백업이 여러 개일 때

**전환 모드 → 백업끼리 대조**에서 백업 사본 2 ~ 6개를 선택하세요. **외장 백업 찾기**와 **이 PC에서 찾기**의 결과가 여러 개이면 그 목록에서도 대조할 수 있습니다. 파일 수정 시각이 복사한 날짜인 경우가 있어 SQL 완료 시각, 확인한 마지막 거래일, 신도·가구 수와 장부 이름 묶음을 함께 보여 줍니다. 대조만으로 해주 장부가 바뀌지는 않습니다. 완료 표시가 없거나 장부 이름이 다르면 사본의 출처부터 확인하세요. 장부 이름이 같아도 같은 사찰임을 보장하지 않습니다. 올바른 사본을 하나 고른 뒤 가구와 거래 금액을 미리 보기에서 다시 대조하세요.

### 금강 엑셀만 있을 때

**전환 모드 → 엑셀 임시 조회**에서 금강 **신도 리스트** 또는 **축원문 리스트**의 `.xlsx`·`.csv` 사본을 엽니다. 검색어와 작업자 필터가 없는 **전체보기 → Excel변환** 사본인지 확인하세요. 신도 리스트는 축원번호별로 이름과 대주 표시(점)를 보여 줍니다. 축원문 리스트는 대주만 나옵니다. 명부에 개인별 번호, 전화, 생일과 돈 내역은 없습니다. 작업자 열은 쓰지 않습니다. 대주 표시, 동명이인 또는 주소가 모호한 가구는 등록 단추가 없습니다.

명부와 함께 **기도 리스트**(16열), **영가 리스트**(10열 또는 마지막 빈 열 포함 11열)도 각각 한 파일씩 임시로 열 수 있습니다. 원래 열 순서를 유지하세요. 예전 .xls는 사본을 .xlsx로 변환합니다. 기도·영가 목록에는 연락처, 주소와 작업자를 남기지 않습니다. 각 목록에서 정확한 이름, 축원번호, 복위명 또는 접수번호 등 해당 항목으로 따로 찾습니다. 한 번에 표시하는 건은 최대 50건입니다. 기도 목록의 미납을 그대로 수납하지 마세요.

기본은 주 PC만 조회합니다. 공유에 체크하면 연결한 창구가 **간편 창구 → 금강 임시 명부 조회**에서 전체 이름이나 축원번호로 조회할 수 있습니다. 연락처 가림 창구에는 주소를 보내지 않습니다. 명부는 주 PC에서 최대 12시간 임시로 열리며 명부 닫기, 프로그램 종료, 금강 DB·SQL 반영이나 장부 복원 시 사라집니다. 해주 장부와 백업에 명부가 들어가지 않으므로 사본을 보관하세요.

같은 이름의 해주 신도가 있으면 번호를 눌러 대조하세요. 신규 신도는 본인 확인 후 이름만 옮겨 등록합니다. 휴대전화도 본인에게 확인해 입력하면 SQL을 나중에 확보했을 때 **같은 분으로 연결**로 대조할 수 있습니다. 미납금은 반드시 원장을 확보한 뒤에 확인하세요.

### 금강 자료 범위 확인

**전환 모드 → 금강 자료 대조 → 자료 범위 점검**에서 지원하는 15개 표마다 읽은 행, 사용할 수 있는 열, 읽지 않은 범위, 내용이 비었거나 확인하지 못한 표를 구분합니다. 원본 표가 없거나 접근 권한이 없는 경우는 **확인 안 됨**으로 표시합니다. 외부 열과 표 이름은 보존하지 않습니다. 신도 주소록과 가족 표처럼 서로 합쳐지는 자료가 있어 입력 행 수와 해주에 보이는 기록 수는 다를 수 있습니다. 반영한 뒤에도 전환 모드에서 마지막 확인 결과를 볼 수 있습니다.

여러 장부가 섞인 SQL, 손상된 글자, 선택한 항목의 이진 값이나 별도 변경 구문이 감지되면 중단합니다. SQL에 남은 장부 이름이 설치된 장부와 다르면 연결하지 않습니다. 원본 파일을 고치지 말고 같은 사무실의 완전한 백업 사본을 확보하세요.

### 전환 중 두 장부와 실제 현금을 확인할 때

주 PC의 **전환 모드 → 두 장부 입금 대조**에서 같은 신도에 연결된 금강과 해주 입금을 날짜별로 확인합니다. 같은 금액 한 건 또는 쪼개 받은 하루 합계가 같으면 우선 표시합니다. 다른 금액도 보려면 두 장부에 모두 입금된 날을 선택합니다. 동명이인, 가족과 연결이 불명확한 금액을 이름으로 맞추지 않습니다. 선택 범위 밖의 회계와 연결 안 된 입금은 원장에서 직접 확인하세요. 한 화면에 표시된 후보를 출력할 수 있습니다. 겹치는 금액만으로 취소하거나 다시 수납하지 마세요.

**시주·회계 → 결산·계표 → 창구별 현금 대조**에서 준비금과 실제 현금을 적습니다. 중간에 인계한 현금을 포함하세요. 창구 이름을 중복 사용하면 같은 줄로 합쳐집니다. 종이 접수는 따로 확인합니다. 기타 수단, 저장이 불분명한 건과 차이가 있으면 원장과 먼저 맞춥니다. 대조용 입력은 화면을 닫으면 사라집니다. 출력 후 마감은 따로 진행하세요.

## 지원 업무

| 메뉴 | 주요 기능 |
| --- | --- |
| 신도 · 가족 | F2 검색, 대주 변경, 분가, 가족 이동, 영가 연결, 모임, 연락 동의, 사찰 내부 상담 기록, 개인·가족 납부 내역 |
| 영가 관리 · 일정 | 기일, 반혼재·49재·100재 일정, 양력·음력과 윤달, 행사와 일정 관리, 위패 |
| 기도 · 행사 접수 | 번호별 현황, 가족 동참, 연등, 축원문과 명부, 생축·망축 낭독, 정기 납부, 미납 이월과 대조 |
| 시주 · 회계 | 수입·지출, 분할 납부, 창구별·과목별·월별 집계, 연간 예산과 실적, 현금 점검, 마감과 재개, 내부 수납 확인서와 취소 이력 |
| 전환 모드 | 금강 DB 읽기, SQL·ZIP·GZip 백업 미리 보기, 가구 찾기, 변경 사항 대조, 원본 자료 조회, 선택한 행사와 미납 인수 |
| 자료 관리 | 신도 XLSX·CSV, 사찰 정보, 장부 분리, 암호화 백업과 시험 복원, 작업 이력 |
| PC 연결 | 주 PC에서 공유, 창구별 초대, 조회 전용, 최근 연결 확인, 주소 변경, 등록 취소와 20대 점검표 |

**영가 관리 → 영가 상세 → 49재 · 100재 일정**에서 사망일과 양력·음력·윤달을 확인하고 필요한 재일을 선택합니다. 첫날을 사망일로 하여 초재부터 49재까지 일곱 번을 계산합니다. 반혼재(3일째)와 100재(100일째)는 별도로 선택합니다. **선택한 날짜 인쇄**는 예정표입니다. 등록 후 날짜나 장소를 바꾸면 **등록 재일표 인쇄**로 실제 일정을 출력하세요. **일정 관리 → 재일 계산**은 영가 등록 없이 계산과 인쇄만 합니다.

**시주 · 회계 → 결산 · 계표 → 예산 대비 실적**에서 연도와 장부를 고릅니다. 금강 예산과 해주 예산은 각각 따로 표시합니다. 해주 계정과목에 예산을 편성하거나 바꾸는 일은 주 PC에서 처리합니다. 예산이 없는 과목과 계정 코드가 없는 수납은 미편성 실적에 포함됩니다. 예산을 편성해도 거래를 만들지 않습니다. 연말까지 마감한 연도는 예산을 고칠 수 없습니다.

공식 기부금영수증 발급, 세무 신고, 외부 문자·우편 발송, 금강 전용 보고서와 동일한 출력은 지원하지 않습니다. 내부 수납 확인서는 세무 증빙용이 아닙니다. 금강의 모든 표와 개별 사찰의 업무 양식을 그대로 재현하지 않습니다.

**모든 창구를 함께 업데이트하세요.** 여러 창구가 같은 미납을 열었을 때 일반 입금 화면도 접수 변경과 미납 잔액을 저장 직전에 확인합니다. 다른 창구에서 먼저 입금하면 원장에서 실제 수납을 확인한 후 다시 여세요. 수납이 남아 있는 접수의 신청자를 바꾸려면 주 PC에서 원장부터 확인하세요. 기존 수납이 없는 경우에만 변경할 수 있습니다.

**같은 날짜·신청자·내용·금액을 다시 저장할 때**　새 접수와 수입·지출 입력에서 지난 내역의 번호를 확인합니다. 같은 거래라면 취소를 누르고 기존 번호를 조회하세요. 실제로 다른 건이면 확인 후 저장할 수 있습니다. 다른 창구가 확인 중에 같은 내역을 올리면 다시 대조해야 합니다. 이미 접수한 분의 잔금은 새 수입으로 적지 말고 해당 접수의 **입금**을 이용하세요.

**행사 일괄 접수**　같은 행사·날짜·동참금으로 이미 접수한 사람이 있으면 기존 번호가 표시됩니다. 별도 접수가 아니면 그 분의 선택을 해제하세요. 다른 창구가 먼저 저장한 경우 일괄 접수와 입금 전부를 멈춥니다. 접수 목록부터 확인하세요.

**장부 내용 점검**　시작할 때, 업무 전 점검과 백업을 실행할 때 저장된 값의 검사 결과를 비교합니다. 금액이나 변경 이력 등이 저장 당시에 계산한 값과 다르면 원래 폴더를 보존하고 다른 장부에서 검증한 백업으로 복구하세요. 같은 폴더에 오래된 데이터베이스 파일만 덮어씌운 경우도 확인합니다. 장부 폴더 전체가 과거 사본으로 교체되거나 이전 버전 사용 중에 생긴 오류까지 알 수는 없습니다. 실행 중인 폴더를 복사하지 말고 **백업 저장**으로 만든 `.kdb` 파일을 사용하세요. 장부 점검 파일 갱신 경고가 뜨면 저장된 금액을 반복 입력하지 말고 주 PC에서 백업 후 **업무 전 점검**을 진행하세요.

**2.1 백업 호환성**　해주 2.1에서 새로 저장한 백업에는 중복 처리를 막는 저장 확인 번호와 간편 창구 수납 근거도 들어갑니다. 해주 2.0 및 이전 버전의 백업은 2.1에서 복원할 수 있습니다. 과거 파일에 없던 확인 번호는 복구할 수 없으므로 원장과 영수증을 대조하세요. 새 백업을 복원할 때는 2.1 이상을 사용합니다. 전환 전에 원본과 이전 백업을 따로 보관하세요.

## Running the office

Upgrade the primary and every connected counter to the same 2.2 release. The primary declines linked payments submitted without the original request revision and displayed balance. If the balance changes, first compare what the other desk received. Reopen the transaction only for a genuinely separate payment.

Version 2.1 includes completed operation identifiers and counter evidence in newly created encrypted backups. Opening an existing 2.0 working book in 2.1 preserves the evidence it contains. Archives produced by 2.0 or earlier omit those identifiers. Compare receipts and the ledger manually when a payment is uncertain. Use 2.1 or later to restore a new archive. Keep a pre-upgrade backup separately. The local pending marker, invitations, workstation identity and database credentials stay outside the portable book.

Extract the Windows x64 release and run `Haeju.exe`. Use x64 for the primary and large imports. The smaller address space of the optional x86 build makes it most useful on counter PCs that require a 32-bit program. Mixed editions have been exercised on a 64-bit Windows host. Try the practice book on the actual older system before relying on it. The app opens a local page in the default browser. Closing the page leaves the tray application running. Use the lotus icon to reopen or quit. The package is unsigned and self-contained. The Windows account should have access to its own protected local profile.

| Launch option | Opens |
| --- | --- |
| `--demo` | Separate practice book populated with invented data. Never enter real records there. |
| `--setup` | Primary and counter checklists, paper fallback and desktop shortcut creation. |
| `--survey` | Save a numbered offline `.hcheck` from the known local settings and backup folder metadata. The app opens a separate dialog without opening, joining or creating a book. |
| `--transition` | The transition screen for comparing source codes and previewing an import. |
| `--connect` | Registration on a separate workstation using its one-time invitation. |
| `--counter` | Simplified search, registration and payment workflow. |
| `--demo --counter` | Six guided steps in the separate practice book, including a partial payment and settling the balance. Use only invented data. |
| `--restore` | Backup inspection and recovery on the primary PC. |

Use **클래식**, **모던** or **큰 글씨** during entry without losing the form. Each desk remembers its own display preferences.

Before pairing, use **전환 모드 → 여러 PC 대조** if you are unsure which PCs belong together. The same screen saves a check and compares up to twenty selected checks within the browser. Each `.hcheck` contains a desk number, source type, optional short code, check time, candidate count (up to 30) and the most recent candidate's modified time. Version 2 adds Windows and app architectures, app release, and an optional hint for the external backup menu. Check **외부백업 후보 PC** for each group. The report excludes file paths and login details. These unsigned reports are hints for a manual comparison. A matching code only indicates matching connection settings. Local servers can be different on different PCs even when their addresses match. No report grants any access. Keep all checks in the office and verify records independently before inviting a desk.

### Moving records safely

If the SQL backup is unavailable, **전환 모드 → 엑셀 임시 조회** can display the original five-column Kumgang member list or six-column heads-only list. It also accepts one original prayer register and one memorial register alongside the directory. Select copies, compare counts, and choose separately which lists to share with counters. Search by exact names or the original reference numbers. The active lookup lasts at most 12 hours in the primary process. It excludes operators and is absent from the ledger and backups. Masked counters receive no addresses. Check a visitor's identity separately, search for existing entries first, and confirm their mobile number for later reconciliation. Never infer a debt or a zero balance from these lists.

Use the latest verified export. The original application may offer **자료백업 → 외부백업** on a designated computer. An example filename is `backup_2026년12월12일.sql`. A PC image or copy of the application folder may lack the remote database. Work from a copy, preserve the original export and avoid running its SQL. The external finder looks for `backup_*` SQL, SQL.GZ and ZIP candidates under one selected local directory, skipping links and hidden/system locations. It returns up to 30 recent files and reports when coverage is incomplete. Use the ordinary file picker for renamed files.

The transition reader extracts selected fields from these 15 source tables. It never executes uploaded SQL.

| Data | Source tables |
| --- | --- |
| Households, family members, memorials and groups | `sindo1`, `sindo2`, `youngga`, `modum` |
| Events, registrations, numbered places and memorial participation | `hmaster`, `haengsa`, `hsjeobsu`, `yghs` |
| Prior finances, account codes, annual budgets, collections and subscriptions | `suib`, `sujicd`, `ysgs`, `sunab`, `jeonggi_hs` |
| Calendar and prayer notes | `keumcld`, `chuck_memo` |

- **Budgets.** Annual plans are kept apart from payments. Review them in **결산 · 계표 → 예산 대비 실적**. The previous totals reflect only the history actually read. An absent or ambiguous code, invalid amount or duplicate plan must be checked against the original. A prior plan never changes the Haeju chart or cash totals. Only the primary can set a budget on a local account or revise an existing plan with a reason.
- **Live lookup.** Open `Open-Kumgang.cmd` and choose **금강 실시간 조회** on the primary. Search and re-read a household without importing the book. Results show the original read time and are deliberately bounded. The main operator can grant individual, full-access paired desks a fresh lookup through pinned TLS. The primary alone contacts Kumgang. Grants end at logout, app exit, explicit withdrawal or eight hours. New work stays in Haeju.
- **Reviewed transfer.** The primary PC uses installed settings locally or an authorized account with SELECT access. Use **이 설정으로 연결만 점검** before a preview. It checks the selected schema, highlights missing access and incompatible columns, and reads no member records. Remote TLS requires OS certificate and hostname validation or a separately verified SHA-256 fingerprint. Prefer an authenticated TLS server with a dedicated reader or a verified export. If TLS is unavailable, an explicit temporary exception is available only for a single installed IPv4 target with no saved connection. In this mode the source hop lacks encryption and server authentication. A third party could read or alter records, so use it only on a protected path to the server. It cannot be scheduled or saved. Certificate failures never qualify. Manual unencrypted connections remain loopback only. If the host will change, leave the first file import independent of the old host. A book bound to one endpoint rejects a different endpoint. Test address changes in a separate empty book. A successful schema check alone says nothing about record accuracy.
- **Review.** Before applying a SQL file or live preview, use **거래 대조** to check a known transaction date and optional exact amount. The summary and printed proof still show the full day even when a filter is active. **가구 대조** shows the household’s last confirmed day with its income and expense totals. Check source, household relationships, date range, payment direction, known amounts, missing rows and unresolved names. A file identifier is different from a verified database code. Only associate an export with the installed database when its origin has been independently confirmed.
- **Provisional registrations.** If the office opened with an empty Haeju book, manually registered members can be linked in a separate preview before applying the original records. A unique matching name and mobile number are necessary. Check birth dates, family and identity in person. Never link on the name alone. The operator must confirm every selected group. Linking preserves the Haeju ID, payments, existing contacts and notes. Ambiguous, conflicting and already connected records cannot be joined this way. Existing numbers with dependents cannot be moved under a different head. Review up to 75 at a time.
- **Scheduled checks.** A saved 5, 15, 30 or 60 minute interval checks for changes while the primary runs. This also applies to schedules saved by older versions. Only the primary sees the counts. Use **지금 갱신** to read the source again and **해주에 반영** to apply the reviewed changes. A check never imports records or releases a collection hold. Changed or unverifiable prior balances are put on hold locally, with a checkpoint and audit entry. Conflicts pause the timer. Select an interval when applying the reviewed preview to resume checks.
- **Backup discovery.** Local discovery and offline surveys use default folders. **path.ini 지정 폴더 찾기** searches vendor-configured folders for that search only. Verify the source and full path on the primary before comparing or previewing discovered files.
- **Reviewed changes.** Changed records are matched by their original identifiers. Simultaneous edits and mismatches require review. Missing rows are retained. An older or incomplete dated export requires extra confirmation. Haeju writes new work to its own ledger only. There is no reverse synchronization.
- **Accounting.** Historic income stays separate. Carry an outstanding registration once after checking its previous balance. Previously collected money is credited toward the balance without entering it as new income. Record only new collections in Haeju. Check held, deleted and unclassified historical amounts against the original.
- **Large accounting archives.** When the single-read limit is exceeded, **창구 우선 · 이전 회계 제외** keeps people, old event balances, schedules and other supported tables while skipping historical cash rows. Select **창구 업무 + 이전 회계 연도 지정** to read a chosen year of the old accounting table. Repeat for other years from the same verified source. This restricts only the previous accounting table, including its deleted rows. Other data is still checked each time. Missing dates require a full read to see those entries. Prior totals and statements may be incomplete. Compare them with the source, especially after a date correction across years.
- **Limits.** Use the transition screen for larger exports. It supports UTF-8 and CP949 SQL, `.sql.gz` and ZIP containing one SQL file. Limits include 512 MiB per archive, 32 MiB per SQL line or statement, and 200,000 selected rows. Choose people only when appropriate. The separate member importer accepts UTF-8/CP949 CSV and simple unlocked XLSX data from the first worksheet. Start from the provided template. The first tab must be visible. Both the 1900 and 1904 Excel date systems are recognized. Keep phone numbers, member codes and postal codes as text and compare leading zeros with the original. Convert a copy of an older `.xls` workbook in Excel before opening it here. Formula cells, overlapping columns, damaged sheet checksums, and ambiguous column headings stop the preview. This importer has a 100 MiB file limit and a 150,000 row CSV limit.

### Sharing and recovery

After restoring an earlier backup onto a spare and pairing again, check **간편 창구 → 종이 접수 → 이 창구 저장 대조** at each original station. Choose the day when the operator made the request. This explicitly compares opaque fingerprints for the desk's last 5,000 acknowledged single-counter and regular new receipts, expenses and registrations. The list stays on that station. A reused receipt number can refer to a different person after a restore. Compare unresolved entries with cash, original slips and the source book before re-entering anything. Check unacknowledged submissions through **마지막 저장 확인** and check batches, installment collections and later edits separately in the ledger.

Use **전환 모드 → 백업끼리 대조** to compare 2–6 SQL copies before choosing a source. The SQL completion stamp and the last usable posting date are separate from the file modification time. A shared database name alone does not establish that two offices use the same ledger.

For one primary and 19 counters, use **PC 연결 → 공유 시작 → 여러 대 초대** and select **창구별 폴더 · 해주 포함**. Keep the parent directory private and copy just the numbered subfolder to its assigned PC. For another CPU architecture, pair the appropriate Haeju release with that folder’s invitation. Open Haeju on a fresh counter, confirm its origin, then use **연결 전 점검**. Check the book number against **PC 연결** on the primary before enrolling. This optional check verifies the pinned connection and invitation without spending it or retrieving records. Test a household and one payment on a single counter before adding the rest. Remove spent tickets.

**폴더에 저장 · 검증** defaults to one verified encrypted copy. An optional repeat runs every 5, 15, 30 or 60 minutes for up to 12 hours while Haeju remains open. The primary checks the last file and writes a new copy only after changes. Keep enough space, keep the password separate and leave the trusted drive connected. Closing the tab or logging out leaves the repeat running. At closing, pause intake, select **자료 관리 → 반복 백업 관리 → 지금 확인 · 저장**, confirm the history matches, then stop the repeat. Previous copies are retained. Restarting Haeju clears the schedule.

If needed, select **PC 연결 → 자동 절전 방지** on the sharing primary to request a temporary 2, 4, 8 or 12 hour hold on automatic system sleep. This is off by default. It ends on timeout, stopping sharing or exit. The display can still lock, and the primary must remain powered on. Headless tests simulate the request without changing the workstation’s power state.

A single primary PC serves each shared book over a trusted private IPv4 network on TCP 47831. Keep that computer awake. The desktop client forwards requests to the enrolled host over HTTPS with its certificate fingerprint pinned. No firewall or router settings are changed. Do not expose the service to the public internet. Single invitations last 15 minutes. A batch supports 15, 60 or 120 minutes. Unused invitations expire on host restart. Treat each invitation like a temporary credential. Distribute only one to its intended computer and remove used copies.

An enrolled workstation sees names, family relationships, transaction titles and amounts. **조회 전용** blocks writes. **간편 접수 입력** opens at the counter and permits new members and the simplified registration, gift and payment actions only. Edits, cancellations, bulk operations and separate financial postings are blocked by the primary. **간편 접수 입력 · 연락처 가림** has the same posting limits. Before sending records the primary omits address, email, personal dates, notes and prayer text, and shares only the last four digits of phone numbers. Newly typed details are sent to the primary for registration. Avoid writing personal details in shared names or titles. Select this option for new invitations where full contact details are unnecessary. Existing desks need new invitations to change roles. **조회 및 입력** allows standard desk work. Issue separate invitations for each group. Counseling records and receipt administration remain on the primary PC. Staff attribution identifies the workstation. If a counter window closes while saving, use **마지막 저장 확인** to check the original result. The local marker holds the book and request identifiers, time and status only. The primary records the initial receipt in the original transaction. A lookup never submits another payment. An absent proof is inconclusive. Check the ledger manually after a recovery to a new book or a switch to a different host. Revocation blocks subsequent requests. Active windows check the registration while a form is open. An explicit refusal clears the displayed records and unsent input. A temporary outage preserves the input. A sleeping or disconnected computer cannot receive a revocation until it reconnects. Keep unattended Windows accounts locked. If the same host changes its address, use **PC 연결 → 주 PC 주소 변경**. Matching the pinned host identity and existing registration is required. A replacement computer requires new invitations.

| Storage | Purpose |
| --- | --- |
| `%LOCALAPPDATA%\KeumkangDesk\office` | Default SQLite data and local settings. Named books use separate subdirectories. |
| `%LOCALAPPDATA%\KeumkangDesk\practice` | Isolated practice data. |
| `%LOCALAPPDATA%\KeumkangDesk\apps` | Copies of the published executable created only by the desktop shortcut action. |
| `.hsafe` | Local protection copies bound to this Windows account. Optional daily retention keeps seven daily copies. |
| `.kdb` | Portable, password-encrypted backup with change history. Keep a copy off the main computer. |

Use **자료 관리 → 장부 관리 → 빈 장부 만들기** for a recovery drill. Backup restores exclude workstation authorizations and connection credentials. Windows DPAPI protects saved connection settings and local recovery copies. The live SQLite file and exported reports are readable by anyone with file access. Restrict the Windows account, disk and export directories. Keep databases off shared or synchronized folders. Never commit production records, settings, invitations or backups.

When upgrading, save a portable backup, close the old tray process on every affected PC, and launch the new release. Recreate any desktop shortcuts from the new release. The earlier Keumkang Desk app used the same default data folder. Test old-format recovery in a blank book. Keep earlier releases and backups until the results are reconciled.

## Build and verify

Use the .NET 10 SDK on Windows x64. The functional suite needs Node 24. The browser tests use an installed Chrome browser and `playwright-core@1.65.1`. The optional database suite uses the Windows MariaDB 11.4.8 tools, PowerShell 7 and a new loopback-only database with synthetic records. The print checks require `pdfinfo`. No production server address or account is accepted by the fixtures.

```powershell
dotnet restore --locked-mode
dotnet publish -c Release -r win-x64 --self-contained true --no-restore -o dist
./Tests/Verify.ps1 -Executable dist/Haeju.exe
```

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

For a recovery rehearsal, run the following with your local standalone builds. The optional last argument alternates between editions on successive desks. Use an even number of desks from 4 to 20. The first exercise replaces a simulated primary, verifies an encrypted restore, pairs the counters again and reconciles a numbered paper receipt. The second keeps two different books separate even with the same household numbers and contact details. The third begins in a blank book, registers members and payments from every desk, then links the records when an export arrives. With 20 desks it checks 80 provisional members across two approval batches. All three exercises use fresh test folders and loopback connections.

```powershell
$env:EXE = (Resolve-Path dist/Haeju.exe).Path
node Tests/continuity.mjs 20 dist-x86/Haeju.exe
```

For larger multi-desk browser checks, set `HAEJU_SAMPLE_MEMBERS` to the number of additional invented members before running `Tests/browser-office.mjs`. A value of 2500 adds 2,500 people alongside the participants. Start small when local memory is limited.

Package from a clean checkout after the browser and printing suite has generated the five PDFs with invented records. Choose a fresh staging directory outside the checkout.

```powershell
./Package.ps1 -Executable dist/Haeju.exe -Architecture x64 -Destination ../release
./Package.ps1 -Executable dist-x86/Haeju.exe -Architecture x86 -Destination ../release
```

The script checks the executable's commit and processor type, document pages and archive checksums. The package includes an offline **Check-PC.cmd** and an isolated **Practice.cmd**. These run the adjacent executable with `--survey` and `--demo --counter` respectively. Check the release hashes before use and keep the extraction directory private. Personal data, source settings, invitations, survey files and backups belong outside the release folder.

Use `-List` to inspect the selected suite, `-Scale` for large fixtures, `-Endurance` for timed runs, or `-PriorExecutable` to check an upgrade from the previous standalone app. Test results in one machine's loopback environment do not establish the actual LAN, vendor schema or printer compatibility. Verify at a pilot counter before connecting the others.

The distributed application uses .NET, ASP.NET Core, Windows Desktop, Microsoft.Data.Sqlite, SQLitePCLRaw and MySqlConnector. See the [component notices](Notices/README.md).

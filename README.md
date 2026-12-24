# 해주 종무실 · Haeju 2.2

해주보살, 해주새요! 해주는 64비트와 32비트 Windows에서 사찰의 신도, 접수, 수납, 일정과 회계를 관리합니다. USB 인증키나 금강 서버 없이 독립적으로 실행됩니다. 금강장사 설치 폴더와 기존 장부는 변경하지 않습니다.

**[Windows 다운로드 · 2.2.0](https://github.com/MadanChaollaPark/Keumkang-Desk/releases/tag/v2.2.0)** · [한국어 사용 안내](Guide/operations-ko.md) · [English guide](Guide/operations-en.md) · [개발 안내](CONTRIBUTING.md)

> **기존 해주를 갱신하기 전에** 주 PC에서 장부를 비밀번호로 백업하고 다른 장치에 저장한 `.kdb` 파일로 복구할 수 있는지 확인하세요. 모든 PC의 시계 옆 해주 아이콘에서 프로그램을 종료한 뒤 주 PC와 창구를 같은 버전으로 갱신하세요. 갱신한 장부는 해주 2.1 이상에서만 열립니다. [갱신과 복구 안내](Guide/operations-ko.md#이전-해주에서-갱신할-때)

![연습 자료를 표시한 해주의 모던 화면](Guide/modern.png)

## 첫날 준비

1. **배포본을 고릅니다.** 처음 설치하거나 여러 PC를 함께 쓰면 `Haeju-2.2.0-Office.zip`을 내려받아 각 PC의 로컬 디스크에 전부 풉니다. 개별 배포본은 주 PC와 금강 자료 불러오기에 x64를, 32비트 Windows 창구에 x86을 권장합니다.
2. **연습 장부로 시작합니다.** `Practice.cmd`를 열어 연습용 표시를 확인하세요. 실제 신도 정보는 입력하지 마세요. x86은 64비트 Windows에서 시험했으므로 구형 PC에서도 먼저 연습하세요.
3. **주 PC를 정합니다.** Office 배포본에서 `Open-Haeju.cmd`를 엽니다. 금강 원본은 주 PC 한 곳에서만 대조하고, 창구는 **PC 연결**로 초대하세요. [여러 PC 설정](Guide/operations-ko.md#첫날-준비)

Windows 배포본은 서명되지 않았습니다. [배포 페이지](https://github.com/MadanChaollaPark/Keumkang-Desk/releases/tag/v2.2.0)에서 파일과 검증용 해시를 확인하세요.

| 업무 | 안내 |
| --- | --- |
| 신도·가족, 기도·행사, 수납과 회계 | [지원 업무](Guide/operations-ko.md#지원-업무) · [클래식 화면](Guide/classic.png) · [일정 화면](Guide/calendar.png) |
| 금강 자료 조회와 이전 | [한 가구씩 조회](Guide/operations-ko.md#금강-원본을-한-가구씩-확인할-때) · [SQL 백업 비교](Guide/operations-ko.md#sql-백업이-여러-개일-때) · [엑셀 조회](Guide/operations-ko.md#금강-엑셀만-있을-때) |
| 장부 보관과 복구 | [외장 백업](Guide/operations-ko.md#외장-드라이브에-검증한-백업-남기기) · [장부 복구](Guide/operations-ko.md#원래-해주-장부가-열리지-않을-때) |
| 인쇄용 PDF | [한국어 안내서][manual] · [창구 안내문][card] · [금강 실시간 조회][live] · [English setup][setup] |

## Running the office

Haeju is a Windows application for temple offices. Use the [Office ZIP][office] for a mix of x64 and x86 PCs. Before upgrading, verify a backup on a separate device, quit Haeju from the tray on every PC and update all desks together. The builds are unsigned. Start with the [English office guide](Guide/operations-en.md) or the [live Kumgang lookup guide][live].

## Build and verify

Keumkang-Desk is the repository for Haeju. The [Kumgang integration](src/Kumgang) reads from the older system. See the [source map](CONTRIBUTING.md#source-map), [Windows build and tests](CONTRIBUTING.md#build-and-verify), [packaging steps](CONTRIBUTING.md#package-a-release) and [third-party notices](Notices/README.md).

[office]: https://github.com/MadanChaollaPark/Keumkang-Desk/releases/download/v2.2.0/Haeju-2.2.0-Office.zip
[manual]: https://github.com/MadanChaollaPark/Keumkang-Desk/releases/download/v2.2.0/Haeju-Guide.pdf
[card]: https://github.com/MadanChaollaPark/Keumkang-Desk/releases/download/v2.2.0/Haeju-Desk-Card.pdf
[live]: https://github.com/MadanChaollaPark/Keumkang-Desk/releases/download/v2.2.0/Haeju-Live.pdf
[setup]: https://github.com/MadanChaollaPark/Keumkang-Desk/releases/download/v2.2.0/Haeju-Setup.pdf

# 숭의여자중학교 법정의무연수 이수관리

GitHub Pages 정적 프론트엔드(`docs/index.html`)와 Google Apps Script 백엔드(`gas/Code.gs`) 기반의 교직원 법정의무연수 이수관리 웹앱입니다.
이수증 원본은 브라우저 안에서만 처리하며(PDF.js · Tesseract.js · jsPDF), 주민등록번호·생년월일을 검게 가린 이미지 전용 PDF만 담당자 Google Drive에 저장합니다.

## 프로젝트 구조

```text
segms-manager/
├── docs/
│   ├── index.html              # GitHub Pages 정적 웹앱 (리퀴드 글래스 UI)
│   └── assets/
│       └── soongui-logo.png    # 숭의여자중학교 타이포 로고 (투명 모노크롬)
├── gas/
│   ├── Code.gs                 # Google Apps Script 백엔드 (API · 트리거 · 시트 메뉴)
│   └── appsscript.json         # Apps Script 매니페스트 및 권한 스코프
└── README.md
```

## 1. 구글 시트 생성 및 Apps Script 연결

1. 담당자 Google 계정으로 새 Google 스프레드시트를 생성합니다.
2. 상단 메뉴에서 **확장 프로그램 → Apps Script**를 엽니다.
3. 기본 `Code.gs` 내용을 지우고 `gas/Code.gs` 전체를 붙여넣습니다.
4. 좌측 **프로젝트 설정**에서 **편집기에서 "appsscript.json" 매니페스트 파일 표시**를 켠 뒤 `gas/appsscript.json` 내용으로 덮어씁니다.
5. 상단 함수 선택에서 `setup`을 선택해 실행하고 권한을 승인합니다.
   - 14개 시트 탭(`설정`, `교직원`, `연수목록`, `제출기록`, `현황`, `미제출자`, `기록`, `이수기준`, `과정사전`, `이수인정`, `담당자`, `확인대기`, `교내연수`, `서명`)이 자동 생성됩니다.
   - 담당자 Google Drive에 `이수증수합_{학년도}/연수별/{연수명}` 비공개 폴더가 생성됩니다.
6. 스프레드시트를 새로고침한 뒤 상단 **이수관리 → 4. 자동 갱신 트리거 설치**를 1회 실행합니다.

## 2. 초기 데이터 입력 (`설정` · `담당자` · `교직원`)

- `설정`: `학교명`, `학교도메인`(선택), `GOOGLE_CLIENT_ID`, `PIN로그인허용`(`Y`/`N`) 확인
- `담당자`: 관리자 이메일·성명·역할(`관리자` 또는 `담당`)·담당항목(`*` 또는 항목ID 쉼표 구분) 입력
  - 같은 이름의 교직원이 있으면 이름만으로는 구분할 수 없으니 학교 계정 이메일을 꼭 넣어 주세요.
- `교직원`: 최초 관리자 1명을 입력한 뒤, 웹앱 **관리 → 자세히 → 명단 엑셀**에서 전체 명단(.xlsx/.csv) 업로드

## 3. Apps Script 웹 앱 배포

> `gas/Code.gs`를 고친 뒤에는 Apps Script 편집기에 다시 붙여넣고 **배포 → 배포 관리 → 수정(연필) → 버전: 새 버전 → 배포**를 눌러야 실제 서버에 반영됩니다. 이렇게 하면 웹 앱 주소는 그대로입니다.

1. Apps Script 편집기 우측 상단 **배포 → 새 배포**를 클릭합니다.
2. 유형: **웹 앱** / 다음 사용자 권한으로 실행: **나** / 액세스 권한: **모든 사용자**
3. 발급된 웹 앱 URL(`https://script.google.com/macros/s/.../exec`)을 복사합니다.

## 4. Google OAuth 클라이언트 ID 설정

1. Google Cloud Console에서 **API 및 서비스 → 사용자 인증 정보 → OAuth 클라이언트 ID 만들기(웹 애플리케이션)**를 선택합니다.
2. **승인된 자바스크립트 원본**에 GitHub Pages 도메인(`https://<아이디>.github.io`)을 추가합니다.
3. 발급된 클라이언트 ID를 시트 `설정` 탭의 `GOOGLE_CLIENT_ID`에 입력합니다.

## 5. GitHub Pages 배포

1. `docs/index.html` 상단 설정 영역에 배포 URL과 클라이언트 ID를 입력합니다.
   ```js
   let GAS_URL = "https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec";
   let GOOGLE_CLIENT_ID = "YOUR_CLIENT_ID.apps.googleusercontent.com";
   ```
   (비워두면 `localStorage` 로컬 데모 모드로 동작합니다.)
2. GitHub 저장소 **Settings → Pages**에서 Branch `main`, Folder `/docs`로 저장합니다.

## API 명세 (`doPost` · `Content-Type: text/plain`)

| action | 인증 | 설명 |
| --- | --- | --- |
| `config` | 불필요 | 학교명, 학년도, `GOOGLE_CLIENT_ID`, PIN 허용 여부 |
| `googleLogin` | 불필요 | GIS `idToken` 검증 후 30분 세션 토큰 발급 |
| `pinLogin` | 불필요 | 성명(+부서) + 4자리 PIN 검증(SHA-256 솔트, 5회 실패 10분 잠금) |
| `bootstrap` | 토큰 | 22개 기준, 과정사전, 내 현황(관리자는 전체 명단·확인대기 포함) |
| `initUpload` | 토큰 | Drive Resumable 업로드 URL 발급 (실패 시 base64 폴백) |
| `submitCert` | 토큰 | 중복 이수번호 검사, 연수별 폴더 저장·복사·교체, `현황`/`미제출자` 갱신 |
| `saveSignature` | 토큰 | 전자서명 PNG 저장 및 시각 갱신 |
| `syncStaff` | 관리자 | 교직원 명단 신규/변경/전출 미리보기 및 반영 |
| `batchInhouse` | 관리자 | 자체 집합 연수 참석자 일괄 완료 처리 |
| `resolvePending` | 관리자 | `확인대기` 과정 사전 등록 및 동일 과정 제출자 소급 갱신 |
| `logout` | 토큰 | 세션 토큰 폐기 |

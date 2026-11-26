# ENSEMBLE

Google Sheets 연습표와 연결하는 Google Apps Script 웹앱입니다. 참가자는 자신의 일정과 빈 시간을 확인할 수 있고, 원본 시트에서 편집 권한이 있는 계정은 연습을 등록하거나 수정할 수 있습니다.

## 로컬 실행

Node.js 20 이상에서 실행합니다.

```sh
npm test
npm run build
npm run check
```

`START-HERE.html`을 열면 가상 연습표 미리보기와 복사할 배포 코드를 볼 수 있습니다. 배포 파일은 `deployment/`에 생성됩니다.

## Apps Script 배포

1. Apps Script에 표준 Google Cloud 프로젝트를 연결하고 Google Picker API, Google Drive API, Google Sheets API를 활성화합니다.
2. `deployment/Code.gs`, `deployment/Index.html`, `deployment/appsscript.json`을 Apps Script 편집기에 저장합니다.
3. 프로젝트 설정의 **스크립트 속성**에 아래 값을 넣습니다.

   | 속성 | 값 |
   | --- | --- |
   | `ENSEMBLE_SPREADSHEET_ID` | 연결할 원본 파일의 ID |
   | `ENSEMBLE_PICKER_PROJECT_NUMBER` | 연결한 Google Cloud 프로젝트 번호 |
   | `ENSEMBLE_PICKER_BROWSER_KEY` | Google Picker API와 Apps Script 웹 리퍼러로 제한한 브라우저 키 |
   | `ENSEMBLE_INSTALL_ORIGIN` | `install/` 페이지를 게시한 HTTPS 호스트의 출처 |

4. 웹 앱을 배포하고 실행 사용자를 **웹 앱에 액세스하는 사용자**로 설정합니다. 본인 계정으로 처음 확인할 때는 액세스 권한에서 **나만**을 선택합니다.
5. 웹 앱에서 **연습표 연결**을 선택합니다. Google Picker는 설정된 파일만 표시하며 앱은 `drive.file` 권한을 사용합니다.

## 모바일 설치

`install/` 디렉터리를 HTTPS 정적 호스팅의 `/install/` 경로에 게시합니다. Apps Script의 모바일 설치 링크는 현재 `/exec` 배포를 이 페이지에 연결합니다. Chrome에서 **설치하기**를 누르면 브라우저 확인창이 열립니다. 홈 화면의 ENSEMBLE 아이콘은 연결된 Apps Script 앱을 엽니다. 일정 조회와 Google 권한 승인은 Apps Script에서 진행됩니다.

[Google Picker 설정](https://developers.google.com/apps-script/guides/dialogs#file-open_dialogs)

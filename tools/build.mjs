import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, body) => {
  fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
  fs.writeFileSync(path.join(root, p), body);
};
const html = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const script = (s) => '<script>\n' + s.replace(/<\/script/gi, '<\\/script') + '\n</script>';
const template = read('src/index.html');
for (const marker of ['<!-- STYLES -->', '<!-- CORE -->', '<!-- DATA -->', '<!-- GLASS -->', '<!-- APP -->']) {
  if (!template.includes(marker)) throw new Error('Missing template marker: ' + marker);
}
const core = read('src/core.js');
const css = read('src/styles.css') + '\n' + read('src/welcome.css');
const glass = read('src/liquid-glass.js');
const app = read('src/app.js');
const fixture = JSON.parse(read('tests/source-fixture.json'));
const snapshot = JSON.stringify(fixture).replaceAll('<', '\\u003c');
const makeApp = (preview) => template
  .replace('<!-- STYLES -->', () => '<style>\n' + css + '\n</style>')
  .replace('<!-- CORE -->', () => script(core))
  .replace('<!-- DATA -->', () => script(preview
    ? 'window.__APP_MODE__ = "preview";\nwindow.__PREVIEW_RAW__ = ' + snapshot + ';'
    : 'window.__APP_MODE__ = "live";'))
  .replace('<!-- GLASS -->', () => script(glass))
  .replace('<!-- APP -->', () => script(app));

const code = '/** ENSEMBLE — built from src/core.js + apps-script/Code.gs. */\n' + core + '\n\n' + read('apps-script/Code.gs');
const live = makeApp(false);
const preview = makeApp(true);
const manifest = read('apps-script/appsscript.json');
JSON.parse(manifest);
write('deployment/Code.gs', code);
write('deployment/Index.html', live);
write('deployment/appsscript.json', manifest);
write('preview/index.html', preview);

const files = [
  ['Code.gs', code, '기본 Code.gs 내용을 이 코드로 교체하세요.'],
  ['Index.html', live, 'HTML 파일을 만들고 이름을 Index로 지정하세요.'],
  ['appsscript.json', manifest, '프로젝트 설정에서 매니페스트 표시를 켠 뒤 붙여 넣으세요.']
];
const cards = files.map(([name, text, desc], i) => `<details class="code-file"><summary><b>${html(name)}</b><span>${html(desc)}</span></summary><div class="copy-row"><button type="button" data-copy="code-${i}">전체 코드 복사</button><span class="copy-status" aria-live="polite"></span></div><textarea id="code-${i}" spellcheck="false" readonly aria-label="${html(name)} 코드">${html(text)}</textarea></details>`).join('\n');
write('START-HERE.html', `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ENSEMBLE · 시작하기</title>
<style>
:root{color-scheme:light;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","Malgun Gothic",sans-serif;color:#182236;background:#f4f6fa;font-size:16px}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 92% 8%,#ddeaff80,transparent 42%),radial-gradient(ellipse at 2% 50%,#fff4d580,transparent 50%);min-height:100vh}main{max-width:960px;margin:auto;padding:64px 24px 80px}.eyebrow{font-size:14px;letter-spacing:.2em;font-weight:750;color:#0865e5}h1{font-size:clamp(32px,6vw,60px);line-height:1.12;letter-spacing:-.06em;margin:24px 0}h2{font-size:24px;letter-spacing:-.04em;margin:0 0 16px}h3{font-size:18px;margin:22px 0 10px}p{line-height:1.8;color:#52696e}a{color:#075cda;text-underline-offset:4px}.glass{background:#ffffffb8;border:1px solid #fff;box-shadow:0 18px 50px #254d4a0b,inset 0 1px 1px #fff;border-radius:24px;padding:30px;margin:24px 0;backdrop-filter:blur(20px)}.intro{max-width:650px}.actions{display:flex;gap:12px;flex-wrap:wrap;margin:28px 0 40px}.button,button{display:inline-flex;align-items:center;justify-content:center;min-height:48px;background:#0865ed;color:#fff;border:0;padding:12px 22px;border-radius:14px;font-size:16px;font-weight:650;text-decoration:none;cursor:pointer}.button.secondary{background:#ffffffa8;color:#173663;border:1px solid #fff}.steps{padding-left:24px;line-height:1.9;color:#314e54}.steps li{margin:16px 0}.note{font-size:15px;padding:16px 18px;border-radius:14px;background:#eaf1fc;border:1px solid #d9e4f5;line-height:1.8}.code-file{border-top:1px solid #c8dcda;padding:18px 0}.code-file summary{cursor:pointer;line-height:1.7}.code-file summary b{font-size:18px}.code-file summary span{display:block;font-size:14px;color:#547075;margin:6px 0 0 22px}.copy-row{display:flex;gap:12px;align-items:center;margin:18px 0}.copy-status{font-size:14px;color:#31695d}textarea{display:block;width:100%;height:240px;background:#f8fcfc;border:1px solid #c4d8d4;border-radius:12px;padding:16px;font:13px/1.6 ui-monospace,monospace;resize:vertical}code{font-family:ui-monospace,monospace;background:#e7f0ed;padding:2px 6px;border-radius:5px;font-size:.92em}.small{font-size:14px}footer{margin-top:32px;color:#607b7b;font-size:14px;line-height:1.8}@media(max-width:600px){main{padding:40px 18px}.glass{padding:22px;border-radius:20px}.button{width:100%}}
</style></head><body><main>
<div class="eyebrow">ENSEMBLE / 앙상블</div><h1>연습표를 여는<br>조금 더 좋은 방법.</h1>
<p class="intro">내 연습을 모아 보고, 모두의 빈 시간을 찾고, 바꾼 일정을 Google 스프레드시트에 그대로 남기세요. 먼저 화면을 둘러본 뒤 세 파일로 배포하면 됩니다.</p>
<div class="actions"><a class="button" href="preview/index.html">시작 화면 미리보기</a><a class="button secondary" href="https://script.google.com/" target="_blank" rel="noopener">Apps Script 열기</a></div>
<div class="note"><b>미리보기와 실제 연동은 구분됩니다.</b> 미리보기에서 저장한 내용은 이 기기에만 남습니다. 원본 시트에 반영하려면 아래 방법으로 배포한 <code>/exec</code> 주소를 사용하세요.</div>
<section class="glass"><h2>이 순서대로 배포하세요.</h2><ol class="steps">
<li><b>Apps Script를 표준 Google Cloud 프로젝트에 연결하세요.</b><br>Google Picker API, Google Drive API, Google Sheets API를 켜세요. Google Picker API에만 제한된 브라우저 키를 만들고 Google의 Apps Script용 HTTP 리퍼러 제한을 적용하세요.</li>
<li><b>아래 세 파일을 붙여 넣으세요.</b><br>프로젝트 설정의 스크립트 속성에 <code>ENSEMBLE_SPREADSHEET_ID</code>, <code>ENSEMBLE_PICKER_PROJECT_NUMBER</code>, <code>ENSEMBLE_PICKER_BROWSER_KEY</code>를 추가하세요.</li>
<li><b>웹 앱으로 배포하세요.</b><br>실행 사용자는 <b>웹 앱에 액세스하는 사용자</b>, 첫 확인 단계에서는 액세스 권한을 <b>나만</b>으로 선택하세요.</li>
<li><b>연습표를 연결하세요.</b><br><code>/exec</code> 주소에서 <b>연습표 연결</b>을 누르고 선택기에 표시되는 원본 연습표를 승인하세요. 조회와 수정은 해당 Google 계정의 시트 권한을 따릅니다.</li>
</ol><p class="small">웹앱은 파일 단위의 <code>drive.file</code> 권한을 사용합니다. <a href="https://developers.google.com/apps-script/guides/dialogs#file-open_dialogs" target="_blank" rel="noopener">Google Picker 설정 안내</a></p></section>
<section class="glass"><h2>붙여 넣을 완성 코드</h2><p>코드를 수정하거나 빌드할 필요 없이 그대로 사용할 수 있습니다. 복사 버튼이 동작하지 않으면 코드 칸을 클릭하고 전체 선택해서 복사하세요.</p>${cards}</section>
<section class="glass"><h2>처음 켰을 때</h2><p><b>바로가기!</b>를 눌러 연습 관리 화면을 열고, 이름을 선택해 참여하는 연습을 확인하세요. ‘빈 시간 찾기’에서 곡이나 멤버를 고르면 연습실까지 비는 시간을 확인할 수 있습니다.</p><p>설정에서 첫째 주 월요일의 실제 날짜를 지정할 수 있습니다. 추천에는 시간표에 기재된 연습과 연습실 사용 일정이 반영됩니다.</p></section>
</main><script>document.querySelectorAll('[data-copy]').forEach(function(button){button.addEventListener('click',async function(){var box=document.getElementById(button.dataset.copy);var status=button.nextElementSibling;try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(box.value)}else{box.focus();box.select();if(!document.execCommand('copy'))throw Error('copy')}status.textContent='복사했습니다.'}catch(e){box.focus();box.select();status.textContent='전체가 선택됐습니다. Ctrl+C로 복사하세요.'}})})</script></body></html>`);
console.log('Built deployment/Code.gs, deployment/Index.html, deployment/appsscript.json, preview/index.html and START-HERE.html.');

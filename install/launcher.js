'use strict';

const storageKey = 'ensemble.launcher.deployment.v1';
const deploymentId = 'AKfycb[A-Za-z0-9_-]{20,150}';
const deploymentPattern = new RegExp('^' + deploymentId + '$');
const execPathPattern = new RegExp('^/macros/s/(' + deploymentId + ')/exec$');
const status = document.getElementById('status');
const instructions = document.getElementById('instructions');
const installButton = document.getElementById('install-button');
const openApp = document.getElementById('open-app');
const pairForm = document.getElementById('pair-form');
const pairUrl = document.getElementById('pair-url');
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const installedEntry = standalone || new URLSearchParams(location.search).get('source') === 'app';
const userAgent = navigator.userAgent;
const ios = /iPhone|iPad|iPod/i.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let pairedId = '';
let saved = false;
let promptEvent;
let installing = false;
let installed = false;
let checking = !ios;
let validationMessage = '';
let launchOnStart = installedEntry && !location.hash;

function execUrl(id) {
  return 'https://script.google.com/macros/s/' + id + '/exec';
}

function savePair(id) {
  pairedId = id;
  saved = false;
  try {
    localStorage.setItem(storageKey, id);
    saved = localStorage.getItem(storageKey) === id;
  } catch (_) {
    // The current page can still open a verified link if storage is blocked.
  }
}

function getPastedDeployment(value) {
  try {
    const url = new URL(value.trim());
    if (url.origin === 'https://script.google.com' && !url.username && !url.password) {
      return url.pathname.match(execPathPattern)?.[1] || '';
    }
  } catch (_) {
    return '';
  }
  return '';
}

function readPair() {
  if (location.hash) {
    const id = location.hash.startsWith('#app=') ? location.hash.slice(5) : '';
    if (deploymentPattern.test(id)) savePair(id);
    else {
      validationMessage = '연습표 주소를 확인하고 다시 붙여넣어 주세요.';
      history.replaceState(null, '', location.pathname + location.search);
    }
    return;
  }
  try {
    const id = localStorage.getItem(storageKey);
    if (deploymentPattern.test(id || '')) {
      pairedId = id;
      saved = true;
    }
  } catch (_) {
    // The form lets the user open a valid Apps Script link for this visit.
  }
}

function manualSteps() {
  if (ios) {
    const safari = /Safari\//.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS|KAKAOTALK|Instagram|FBAN|FBAV|Line\//i.test(userAgent);
    return [
      ...(!safari ? ['현재 페이지를 Safari에서 열어 주세요.'] : []),
      'Safari의 공유 메뉴에서 홈 화면에 추가를 누르세요.',
      '웹 앱으로 열기 옵션이 보이면 켠 뒤 추가를 누르세요.'
    ];
  }
  const chromeOrEdge = /Chrome\//.test(userAgent) && !/; wv\b|KAKAOTALK|Instagram|FBAN|FBAV|Line\/|SamsungBrowser|OPR/i.test(userAgent);
  return [
    ...(!chromeOrEdge ? ['현재 페이지를 Chrome 또는 Edge에서 열어 주세요.'] : []),
    'Chrome 또는 Edge의 더보기(⋮) 메뉴를 여세요.',
    '홈 화면에 추가나 앱 설치를 선택하세요. 설치 또는 바로가기 만들기가 표시되면 안내에 따라 계속하세요.'
  ];
}

function render() {
  const connected = Boolean(pairedId);
  const offline = navigator.onLine === false;
  const eligible = connected && saved && !standalone && !installed && !offline;
  pairForm.hidden = connected;
  openApp.hidden = !connected || offline;
  if (connected) openApp.href = execUrl(pairedId);
  installButton.hidden = !eligible || (!promptEvent && !installing);
  installButton.disabled = installing;
  installButton.textContent = installing ? '설치 확인 중' : '설치하기';
  instructions.hidden = !eligible || Boolean(promptEvent) || checking || installing;
  if (!instructions.hidden) {
    instructions.replaceChildren(...manualSteps().map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
  }

  if (offline) status.textContent = '인터넷에 연결되면 연습표를 열 수 있어요.';
  else if (validationMessage) status.textContent = validationMessage;
  else if (!connected) status.textContent = '원래 연습표 주소를 붙여넣어 연결해 주세요.';
  else if (!saved) status.textContent = '이 브라우저에서 연결을 저장할 수 없어요. 지금 연습표를 열 수 있어요.';
  else if (installed) status.textContent = '설치가 완료됐어요. 이제 홈 화면에서 열 수 있어요.';
  else if (installing) status.textContent = '브라우저의 설치 확인 창을 확인해 주세요.';
  else if (standalone) status.textContent = '연습표가 연결됐어요.';
  else if (promptEvent) status.textContent = '설치하기를 누른 뒤 브라우저에서 확인해 주세요.';
  else if (checking) status.textContent = '브라우저에서 제공하는 설치 옵션을 확인하고 있어요.';
  else if (ios) status.textContent = 'Safari의 공유 메뉴에서 홈 화면에 추가할 수 있어요.';
  else status.textContent = '설치 버튼이 보일 때까지 잠시 기다리거나 Chrome 메뉴에서 설치를 선택해 주세요.';
}

function launchIfInstalled() {
  if (launchOnStart && pairedId && saved && navigator.onLine !== false && window.top === window.self) {
    location.replace(execUrl(pairedId));
  }
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  checking = false;
  render();
});

window.addEventListener('appinstalled', () => {
  installed = true;
  promptEvent = null;
  render();
});

installButton.addEventListener('click', async () => {
  if (!promptEvent || installing) return;
  const event = promptEvent;
  promptEvent = null;
  installing = true;
  render();
  try {
    await event.prompt();
    if ((await event.userChoice)?.outcome === 'accepted') installed = true;
  } catch (_) {
    // Leave the browser-menu instructions available after a failed prompt.
  } finally {
    installing = false;
    render();
  }
});

pairForm.addEventListener('submit', event => {
  event.preventDefault();
  const id = getPastedDeployment(pairUrl.value);
  if (!id) {
    validationMessage = '연습표의 Google Apps Script 웹 앱 주소를 붙여넣어 주세요.';
    render();
    pairUrl.focus();
    return;
  }
  validationMessage = '';
  savePair(id);
  pairForm.reset();
  launchOnStart = installedEntry;
  render();
  launchIfInstalled();
});

window.addEventListener('online', () => {
  render();
  launchIfInstalled();
});
window.addEventListener('offline', render);

readPair();
render();
launchIfInstalled();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js', {scope:'./'}).catch(() => {
    checking = false;
    render();
  });
}
if (checking) setTimeout(() => {
  checking = false;
  render();
}, 1800);

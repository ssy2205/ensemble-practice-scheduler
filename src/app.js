(function () {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const iconPaths = {
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2M14 14h2M8 17h2"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    music:'<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
    settings:'<path d="m9.5 3-.8 2.2-2.3 1-2.1-.6-2 3.4 1.6 1.6v2.8l-1.6 1.5 2 3.5 2.1-.6 2.3 1 .8 2.2h4.1l.8-2.2 2.3-1 2.1.6 2-3.5-1.6-1.5v-2.8l1.6-1.6-2-3.4-2.1.6-2.3-1L13.6 3z"/><circle cx="11.5" cy="12" r="3.1"/>',
    refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.5-1L20 9M4 15l2.4 3A7 7 0 0 0 17.9 17"/>',
    sheet:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h8M12 13v4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    chevronLeft:'<path d="m14 6-6 6 6 6"/>',
    chevronRight:'<path d="m9 6 6 6-6 6"/>',
    chevronDown:'<path d="m6 9 6 6 6-6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M21 20v-2a6 6 0 0 0-3-5.2"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    link:'<path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0" transform="translate(1 0) scale(.92)"/>',
    save:'<path d="M5 3h12l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v6h10V3M7 21v-7h10v7"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
    spark:'<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z"/>',
    user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    alert:'<path d="m10.3 4-8 14a2 2 0 0 0 1.7 3h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>'
  };
  const icon = (name, extra = '') => '<svg class="icon ' + extra + '" viewBox="0 0 24 24" aria-hidden="true">' + (iconPaths[name] || iconPaths.calendar) + '</svg>';
  const live = !!(window.google && google.script && google.script.run);
  const STORAGE = 'ensemble.preferences.v1';
  const PREVIEW_STORAGE = 'ensemble.preview.v1';
  const INSTALL_GUIDE_SEEN = 'ensemble.install-guide.seen.v2';
  let storageWorking = true;
  function readLocal(key) { try { return localStorage.getItem(key); } catch (_) { storageWorking = false; return null; } }
  function writeLocal(key, value) { try { localStorage.setItem(key, value); return true; } catch (_) { storageWorking = false; return false; } }
  function loadPrefs() { try { return JSON.parse(readLocal(STORAGE) || '{}'); } catch (_) { return {}; } }
  const prefs = loadPrefs();
  const state = {
    model:null, raw:null, view:'schedule', week:0, person:prefs.person || '', filter:'mine',
    layout:window.matchMedia('(max-width:740px)').matches ? 'agenda' : 'calendar',
    baseDate:prefs.baseDate || '', people:new Set(), peopleSearch:'', finderSong:'', duration:120,
    start:540, end:1440, scope:'week', room:'all', results:null, resultsLimit:12, resultRequest:null,
    songSearch:'', songsFilter:'all', loading:false, saving:false, modalData:null, deferredRefresh:false,
    lastRead:null, lastError:null, readEpoch:0, atHome:true, transitioning:false, renderPending:false,
    pickerBusy:false, pickerMessage:''
  };
  const navItems = [{id:'schedule',label:'연습 일정',icon:'calendar'},{id:'finder',label:'빈 시간 찾기',icon:'search'},{id:'songs',label:'곡과 참여자',icon:'music'}];
  const tones = ['mint','blue','lilac','peach','pink','lemon'];
  const modal = $('#modal');
  const installDialog = $('#install-guide');
  const standaloneMode = window.matchMedia('(display-mode: standalone)');
  const browser = window.navigator;
  const userAgent = browser?.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent) || (browser?.platform === 'MacIntel' && browser.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(userAgent);
  let installGuideReady = false;
  let installGuideSeen = false;
  let installedHere = false;
  let deferredInstall;
  let installLaunchUrl = null;
  let glassScene=null;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let transitionToken=0, pendingRoute=null, allowRouteRender=false;
  const routeAnimations=new Set();

  function canShowInstallGuide() {
    return live && (isIOS || isAndroid) && !standaloneMode.matches && browser.standalone !== true && !installedHere;
  }

  function installSteps() {
    const inAppBrowser = /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|Line\/|NAVER\(inapp|; wv\b/i.test(userAgent);
    if (isIOS) {
      const isSafari = /Safari\//.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent);
      return [
        ...(!isSafari || inAppBrowser ? ['앱 내 메뉴에서 Safari로 열거나, 링크를 복사해 Safari 주소창에 붙여넣으세요.'] : []),
        'Safari에서 공유 버튼을 누르세요. 보이지 않으면 페이지 메뉴에서 공유를 선택하세요.',
        '홈 화면에 추가를 선택하세요. 웹 앱으로 열기 옵션이 보이면 켠 뒤 추가를 누르세요.'
      ];
    }
    const isChrome = /Chrome\//.test(userAgent) && !/EdgA|SamsungBrowser|OPR|UCBrowser/.test(userAgent);
    return [
      ...(!isChrome || inAppBrowser ? ['앱 내 메뉴에서 Chrome으로 열거나, 링크를 복사해 Chrome 주소창에 붙여넣으세요.'] : []),
      'Chrome에서 오른쪽 위 더보기(⋮) 메뉴를 누르세요.',
      '홈 화면에 추가를 선택하세요. 설치 또는 바로가기 만들기가 표시되면 해당 항목을 눌러 완료하세요.'
    ];
  }

  function syncInstallGuide() {
    const available = canShowInstallGuide() && (installLaunchUrl !== null || !!deferredInstall);
    const launchLink = $('#install-guide-launch');
    $('#install-help').hidden = !available;
    $('#install-guide-native').hidden = !available || !deferredInstall;
    launchLink.hidden = !available || !!deferredInstall || !installLaunchUrl;
    if (launchLink.hidden) launchLink.removeAttribute('href');
    else launchLink.href = installLaunchUrl;
    $('#install-guide-manual').hidden = !available || !!deferredInstall || !!installLaunchUrl;
    if (!available && installDialog.open) installDialog.close();
    return available;
  }

  function showInstallGuide() {
    if (installDialog.open || modal.open || state.pickerBusy || state.transitioning || !syncInstallGuide()) return;
    installDialog.showModal();
    if (!installGuideSeen) {
      installGuideSeen = true;
      writeLocal(INSTALL_GUIDE_SEEN, '1');
    }
  }

  function maybeShowInstallGuide() {
    if (installGuideReady && !installGuideSeen && state.atHome && !document.hidden) showInstallGuide();
  }

  async function browserInstall() {
    if (!deferredInstall || !installDialog.open) return;
    const prompt = deferredInstall;
    deferredInstall = undefined;
    installDialog.close();
    syncInstallGuide();
    try {
      await prompt.prompt();
      if ((await prompt.userChoice)?.outcome === 'accepted') return;
    } catch (_) {
      // If native installation is unavailable, keep the manual instructions accessible.
    }
    if (state.atHome) showInstallGuide();
  }

  function initInstallGuide() {
    syncInstallGuide();
    if (!canShowInstallGuide()) return;
    installGuideSeen = readLocal(INSTALL_GUIDE_SEEN) === '1';
    $('#install-guide-steps').replaceChildren(...installSteps().map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    window.addEventListener('beforeinstallprompt', event => {
      if (!canShowInstallGuide()) return;
      event.preventDefault();
      deferredInstall = event;
      syncInstallGuide();
      maybeShowInstallGuide();
    });
    window.addEventListener('appinstalled', () => {
      installedHere = true;
      deferredInstall = undefined;
      syncInstallGuide();
    });
    standaloneMode.addEventListener?.('change', syncInstallGuide);
    gas('getInstallLaunchUrl').then(value => {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password && !url.search &&
        url.pathname === '/install/' && /^#app=[A-Za-z0-9_-]+$/.test(url.hash) ? url.href : '';
    }).catch(() => '').then(url => {
      installLaunchUrl = url;
      syncInstallGuide();
      maybeShowInstallGuide();
    });
    if (installGuideSeen) return;
    const afterPaint = () => setTimeout(() => {
      installGuideReady = true;
      maybeShowInstallGuide();
    }, 1100);
    if (document.readyState === 'complete') afterPaint();
    else window.addEventListener('load', afterPaint, {once:true});
    document.addEventListener('visibilitychange', maybeShowInstallGuide);
  }

  function setSurface(home) {
    state.atHome=home;
    $('#welcome-screen').hidden=!home;
    $('#workspace-screen').hidden=home;
    document.body.classList.toggle('at-home',home);
    document.body.classList.toggle('home-arrive',home);
    if(home) {
      if(!glassScene && window.EnsembleGlass) glassScene=window.EnsembleGlass.mount($('#glass-canvas'),{maxPixels:window.matchMedia('(max-width:740px)').matches?300000:500000,fps:60});
      if(glassScene) glassScene.resume();
    } else if(glassScene) glassScene.pause();
  }
  function routeEquals(a,b) { return !!a&&!!b&&a.home===b.home&&(a.home||a.view===b.view); }
  function committedRoute() { return {home:state.atHome,view:state.view}; }
  function lockSurfaces(locked) {
    state.transitioning=locked;
    document.body.classList.toggle('surface-transitioning',locked);
    for(const id of ['#welcome-screen','#workspace-screen']) {
      const el=$(id);el.inert=locked;
      if(locked) el.setAttribute('aria-busy','true');else el.removeAttribute('aria-busy');
    }
  }
  function routeElements(route,crossSurface) {
    if(route.home) return [{el:$('#welcome-screen'),slide:true}];
    return crossSurface ? [{el:$('.app-frame'),slide:true},{el:$('#mobile-nav'),slide:false}] : [{el:$('#main'),slide:true}];
  }
  function animateRoute(parts,entering,crossSurface,fromFrames) {
    if(reducedMotion.matches||document.hidden) return Promise.resolve();
    const duration=entering?(crossSurface?620:360):(crossSurface?210:130);
    const easing=entering?'cubic-bezier(.16,1,.3,1)':'cubic-bezier(.4,0,.65,1)';
    return Promise.all(parts.map(part=>{
      if(typeof part.el.animate!=='function') return Promise.resolve();
      const from=fromFrames&&fromFrames.get(part.el);
      const frames=entering
        ? [from||{opacity:0,transform:part.slide?'translate3d(0,20px,0)':'none'},{opacity:1,transform:'none'}]
        : [from||{opacity:1,transform:'none'},{opacity:0,transform:part.slide?'translate3d(0,-12px,0)':'none'}];
      let animation;
      try {animation=part.el.animate(frames,{duration,easing,fill:'both'});} catch (_) {return Promise.resolve();}
      routeAnimations.add(animation);
      return animation.finished.catch(()=>{}).finally(()=>{routeAnimations.delete(animation);animation.cancel();});
    }));
  }
  async function transitionTo(target,historyMode) {
    if(state.saving) return;
    const hash=target.home?'#home':'#'+target.view;
    if(historyMode&&window.location.hash!==hash) history[historyMode+'State'](null,'',hash);
    if(pendingRoute&&routeEquals(pendingRoute,target)) return;
    if(!pendingRoute&&routeEquals(committedRoute(),target)) return;
    const token=++transitionToken;
    const outgoing=committedRoute();
    const crossSurface=outgoing.home!==target.home;
    const parts=routeElements(outgoing,crossSurface);
    const fromFrames=new Map();
    for(const part of parts) {
      const style=getComputedStyle(part.el);
      fromFrames.set(part.el,{opacity:style.opacity,transform:style.transform});
    }
    for(const animation of routeAnimations) animation.cancel();
    routeAnimations.clear();
    pendingRoute=target;
    lockSurfaces(true);
    if(modal.open) closeModal();
    if(installDialog.open) installDialog.close();
    try {
      if(!routeEquals(outgoing,target)) await animateRoute(parts,false,crossSurface,fromFrames);
      if(token!==transitionToken) return;
      if(!target.home) state.view=target.view;
      setSurface(target.home);
      allowRouteRender=true;
      render();
      allowRouteRender=false;
      state.renderPending=false;
      window.scrollTo({top:0,behavior:'instant'});
      await animateRoute(routeElements(target,crossSurface),true,crossSurface,routeEquals(outgoing,target)?fromFrames:null);
      if(token!==transitionToken) return;
    } finally {
      if(token===transitionToken) {
        allowRouteRender=false;
        pendingRoute=null;
        lockSurfaces(false);
        if(state.renderPending) {state.renderPending=false;render();}
        $(state.atHome?'#welcome-title':'#main').focus({preventScroll:true});
        if(state.deferredRefresh&&!modal.open) {state.deferredRefresh=false;refresh({silent:true});}
        maybeShowInstallGuide();
      }
    }
  }
  function goHome(push=true) { return transitionTo({home:true,view:state.view},push?'push':null); }
  function enterWorkspace() { return transitionTo({home:false,view:'schedule'},'push'); }
  function followRoute() {
    const hash=window.location.hash.replace('#','');
    if(state.saving) {
      const current=state.atHome?'home':state.view;
      if(hash!==current) {history.replaceState(null,'','#'+current);toast('저장을 마친 뒤 화면을 이동해 주세요.');}
      return;
    }
    transitionTo(navItems.some(item=>item.id===hash)?{home:false,view:hash}:{home:true,view:state.view},null);
  }
  function finishRouteMotion() { if(reducedMotion.matches||document.hidden) for(const animation of routeAnimations) animation.finish(); }
  if(reducedMotion.addEventListener) reducedMotion.addEventListener('change',finishRouteMotion);
  else if(reducedMotion.addListener) reducedMotion.addListener(finishRouteMotion);
  document.addEventListener('visibilitychange',finishRouteMotion);
  function tone(id) { let n=0; for (const c of String(id)) n = (n*31 + c.charCodeAt(0)) >>> 0; return tones[n % tones.length]; }
  function fmt(minutes, compact = false) { const next = minutes >= 1440; const h = Math.floor(minutes / 60) % 24; const m=minutes%60; return (next && !compact ? '익일 ' : '') + String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0') + (next && compact ? '⁺¹' : ''); }
  function durationText(minutes) { return minutes % 60 ? Math.floor(minutes/60) + '시간 ' + minutes%60 + '분' : minutes/60 + '시간'; }
  function splitSong(title) { const parts=title.split(/\s[-–—]\s/); return parts.length>1 ? {artist:parts.shift(),title:parts.join(' - ')} : {artist:'',title}; }
  const dayById = id => state.model.days.find(day => day.id === id);
  const songById = id => state.model.songs.find(song => song.id === id);
  const eventById = id => state.model.events.find(event => event.id === id);
  const weekDays = () => state.model.days.filter(day => day.week === state.week);
  const mySongs = () => state.model.songs.filter(song => song.members.some(member => member.name === state.person));
  const myEvents = () => state.model.events.filter(event => event.kind==='practice' && event.members.includes(state.person));
  function dateLabel(day, full = false) {
    if (!day) return '';
    if (!state.baseDate) return day.label;
    const date = new Date(state.baseDate + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + (day.ordinal == null ? day.week*7 + day.index : day.ordinal));
    const weekday = ['일','월','화','수','목','금','토'][date.getUTCDay()];
    return (full ? date.getUTCFullYear()+'. ' : '') + (date.getUTCMonth()+1) + '. ' + date.getUTCDate() + ' (' + weekday + ')';
  }
  function weekTitle() { const days=weekDays(); return days.length ? dateLabel(days[0]).replace(/\s*\(.*?\)|\s*[월화수목금토일]$/,'') + ' – ' + dateLabel(days[days.length-1]).replace(/\s*\(.*?\)|\s*[월화수목금토일]$/,'') : ''; }
  function remember() { writeLocal(STORAGE,JSON.stringify({person:state.person,baseDate:state.baseDate})); }
  function gas(method, payload) { return new Promise((resolve,reject) => { const run=google.script.run.withSuccessHandler(resolve).withFailureHandler(reject); if (payload===undefined) run[method](); else run[method](payload); }); }
  const connectRequired = error => live && /^(?:(?:Error|Exception|ScriptError):\s*)*CONNECT_REQUIRED:/.test(String(error?.message || error || ''));
  const canEdit = () => Boolean(state.model && (!live || state.model.canEdit === true));
  let pickerLibrary;

  function loadPicker() {
    if (window.google?.picker?.PickerBuilder) return Promise.resolve(window.google.picker);
    if (!pickerLibrary) {
      pickerLibrary = new Promise((resolve, reject) => {
        let script, settled=false;
        const fail = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (script) script.remove();
          reject(new Error('Google 파일 선택기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'));
        };
        const timer = setTimeout(fail, 12000);
        const load = () => {
          if (!window.gapi?.load) return fail();
          try {
            window.gapi.load('picker', {
              callback: () => {
                if (settled) return;
                if (!window.google?.picker?.PickerBuilder) return fail();
                settled = true;
                clearTimeout(timer);
                resolve(window.google.picker);
              },
              onerror: fail
            });
          } catch (_) { fail(); }
        };
        if (window.gapi?.load) load();
        else {
          script = document.createElement('script');
          script.src = 'https://apis.google.com/js/api.js';
          script.onload = load;
          script.onerror = fail;
          document.head.appendChild(script);
        }
      }).catch(error => {
        pickerLibrary = undefined;
        throw error;
      });
    }
    return pickerLibrary;
  }

  async function selectScheduleFile(picker, {fileId, appId, developerKey, oauthToken}) {
    const origin = window.google.script.host?.origin;
    if (!fileId || !appId || !developerKey || !oauthToken || !origin) {
      throw new Error('Google 파일 선택기 설정을 확인해 주세요.');
    }
    let dialog;
    try {
      return await new Promise((resolve, reject) => {
        try {
          const view = new picker.DocsView(picker.ViewId.SPREADSHEETS)
            .setFileIds(fileId)
            .setMimeTypes('application/vnd.google-apps.spreadsheet')
            .setMode(picker.DocsViewMode.LIST);
          dialog = new picker.PickerBuilder()
            .addView(view)
            .enableFeature(picker.Feature.NAV_HIDDEN)
            .setTitle('연습표 선택')
            .setLocale('ko')
            .setAppId(String(appId))
            .setDeveloperKey(developerKey)
            .setOAuthToken(oauthToken)
            .setOrigin(origin)
            .setCallback(response => {
              const action = response?.[picker.Response.ACTION];
              if (action === picker.Action.CANCEL) resolve(false);
              if (action === 'error') reject(new Error('Google 파일 선택기를 열지 못했습니다. 다시 시도해 주세요.'));
              if (action === picker.Action.PICKED) {
                const files = response[picker.Response.DOCUMENTS];
                if (files?.length === 1 && files[0]?.[picker.Document.ID] === fileId) resolve(true);
                else reject(new Error('지정된 연습표를 선택해 주세요.'));
              }
            })
            .build();
          dialog.setVisible(true);
        } catch (_) { reject(new Error('Google 파일 선택기를 열지 못했습니다. 다시 시도해 주세요.')); }
      });
    } finally {
      if (dialog) dialog.dispose();
    }
  }

  async function connectSchedule() {
    if (!connectRequired(state.lastError) || state.pickerBusy || state.loading) return;
    state.pickerBusy = true;
    state.pickerMessage = '';
    const startedOnHome = state.atHome;
    render();
    try {
      const picker = await loadPicker();
      let config;
      try { config = await gas('getPickerConfig'); }
      catch (_) { throw new Error('연습표 연결 설정을 불러오지 못했습니다. 다시 시도해 주세요.'); }
      if (!await selectScheduleFile(picker, config)) return;
      state.pickerBusy = false;
      await refresh({silent:true});
      if (state.model && startedOnHome && state.atHome) enterWorkspace();
    } catch (error) {
      state.pickerMessage = friendlyError(error);
    } finally {
      state.pickerBusy = false;
      render();
    }
  }

  function renderConnection() {
    const required = connectRequired(state.lastError);
    const entry = $('#enter-app');
    const label = state.pickerBusy ? '연결 중' : required ? '연습표 연결' : '바로가기!';
    entry.querySelector('.welcome-cta-label').textContent = label;
    entry.setAttribute('aria-label',required ? label : '일정 관리 화면으로 바로가기!');
    entry.disabled = state.pickerBusy || (required && state.loading);
    const status = $('#welcome-connection');
    status.hidden = !required;
    status.textContent = required ? state.pickerMessage || 'Google 파일 선택기에서 연습표 한 개를 선택해 주세요.' : '';
  }

  function forgetSchedule() {
    state.model = null;
    state.results = null;
    state.resultRequest = null;
    state.lastRead = null;
    if (modal.open) modal.close();
    state.modalData = null;
    for (const selector of ['#navigation', '#mobile-nav', '#profile', '#modal', '#main']) $(selector).replaceChildren();
    $('#mode-banner').hidden = true;
    const sheetLink = $('#sheet-link');
    sheetLink.hidden = true;
    sheetLink.removeAttribute('href');
  }

  function currentPreviewRaw() { const saved=readLocal(PREVIEW_STORAGE); if(saved) { try { const parsed=JSON.parse(saved); if(parsed && Array.isArray(parsed.values)) return parsed; } catch (_) {} } return state.raw || window.__PREVIEW_RAW__; }
  async function refresh({silent=false} = {}) {
    if (state.loading || state.saving || state.pickerBusy) return;
    if ((modal.open || state.transitioning) && silent) { state.deferredRefresh=true; return; }
    state.loading=true;
    const readEpoch=++state.readEpoch;
    $('[data-action="refresh"]').classList.add('spinning');
    try {
      let model;
      if(live) model=await gas('getSnapshot');
      else { if(window.__APP_MODE__==='live') throw new Error('이 파일은 Apps Script 배포용 화면입니다. START-HERE.html의 안내대로 배포한 /exec 주소를 열어 주세요. 설치 없이 보려면 preview/index.html을 여세요.'); state.raw=currentPreviewRaw(); model=PracticeCore.normalize(state.raw); }
      if(readEpoch!==state.readEpoch) return;
      if(!model || !Array.isArray(model.days)) throw new Error('시간표 응답 형식을 확인할 수 없습니다.');
      const unchanged=state.model && state.model.version===model.version && state.model.canEdit===model.canEdit;
      state.model=model;
      if(!model.people.includes(state.person)) state.person=model.people[0]||'';
      state.people=new Set([...state.people].filter(name=>model.people.includes(name)));
      if (!state.people.size && state.person) state.people.add(state.person);
      state.lastRead=new Date(); state.lastError=null;state.pickerMessage='';if(!unchanged) state.results=null;
      if(silent&&unchanged) updateSync();else render();
      if(!silent) toast(live?'시간표를 최신 내용으로 불러왔습니다.':'미리보기 시간표를 불러왔습니다.');
    } catch(error) {
      if(readEpoch!==state.readEpoch) return;
      state.lastError=error;
      if(connectRequired(error) && state.model) forgetSchedule();
      if(!state.model) render();
      else if(!silent) toast(friendlyError(error),true);
      updateSync();
    } finally { state.loading=false; $('[data-action="refresh"]').classList.remove('spinning'); if(connectRequired(state.lastError)) renderConnection(); }
  }
  function friendlyError(error) { const text=String(error && error.message || error || '알 수 없는 오류'); return text.replace(/^(?:(?:Error|Exception|ScriptError):\s*)*/,'').replace(/^[A-Z_]+:\s*/,''); }
  function toast(message,error=false) { const el=document.createElement('div'); el.className='toast'+(error?' error':''); el.innerHTML=icon(error?'alert':'check')+'<span>'+esc(message)+'</span>'; $('#toast-area').appendChild(el); setTimeout(()=>el.remove(),5500); }
  function updateSync() {
    const el=$('#sync-indicator');
    el.className='sync-indicator'+(state.lastError?' error':live?' live':'');
    const time=state.lastRead ? new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(state.lastRead) : '';
    el.textContent=connectRequired(state.lastError)?'연습표 연결 필요':state.lastError?'연결 확인 필요':live?(time?'동기화 '+time:'Sheets 연결 중'):'기기 미리보기';
    el.title=live?'직접 수정한 시간표는 수동 새로고침 또는 화면이 보일 때 60초 간격으로 갱신합니다.':'Google 스프레드시트에는 저장되지 않는 미리보기입니다.';
  }
  function renderChrome() {
    $('#navigation').innerHTML=navItems.map(item=>'<button class="nav-button '+(state.view===item.id?'active':'')+'" data-view="'+item.id+'" '+(state.view===item.id?'aria-current="page"':'')+'>'+icon(item.icon)+'<span>'+item.label+'</span></button>').join('');
    $('#mobile-nav').innerHTML=navItems.map(item=>'<button data-view="'+item.id+'" class="'+(state.view===item.id?'active':'')+'" '+(state.view===item.id?'aria-current="page"':'')+'>'+icon(item.icon)+'<span>'+item.label+'</span></button>').join('')+'<button data-action="settings">'+icon('user')+'<span>내 설정</span></button>';
    $('#breadcrumb-current').textContent=navItems.find(item=>item.id===state.view).label;
    $('#profile').innerHTML='<div class="avatar">'+esc(state.person.slice(-2))+'</div><div class="profile-copy"><label class="sr-only" for="profile-person" hidden>내 이름</label><select id="profile-person" data-change="person" aria-label="내 이름 선택">'+state.model.people.map(name=>'<option '+(name===state.person?'selected ':'')+'value="'+esc(name)+'">'+esc(name)+'</option>').join('')+'</select><small>나의 연습 모아보기</small></div>';
    const banner=$('#mode-banner');
    banner.hidden=live&&canEdit();
    if(!live) banner.innerHTML=icon('info')+'<span><strong>미리보기</strong> · 수정 내용은 '+(storageWorking?'이 기기에만':'이 창이 열려 있는 동안만')+' 저장됩니다.</span><button data-action="settings">연결 안내</button>';
    else if(!canEdit()) banner.innerHTML=icon('info')+'<span><strong>보기 전용</strong> · 원본 연습표의 편집 권한이 있는 계정으로 일정을 수정할 수 있습니다.</span>';
    const sheetLink=$('#sheet-link');
    sheetLink.hidden=!state.model.sheet?.url;
    if(!sheetLink.hidden) sheetLink.href=state.model.sheet.url;
    updateSync();
  }
  function render() {
    if(state.transitioning&&!allowRouteRender) {state.renderPending=true;return;}
    renderConnection();
    if(!state.model) {if(state.lastError)renderError(state.lastError);return;}
    renderChrome();
    if(state.view==='finder') renderFinder();
    else if(state.view==='songs') renderSongs();
    else renderSchedule();
  }
  function heading(eyebrow,title,subtitle,action) { return '<div class="page-heading"><div><div class="eyebrow">'+esc(eyebrow)+'</div><h1>'+esc(title)+'</h1><p>'+esc(subtitle)+'</p></div>'+(action||'')+'</div>'; }
  function renderSchedule() {
    const days=weekDays(); const ids=new Set(days.map(day=>day.id));
    const events=myEvents().filter(event=>ids.has(event.dayId));
    const minutes=events.reduce((sum,event)=>sum+event.end-event.start,0);
    const songs=mySongs();
    const uniqueSongs=new Set(events.map(event=>event.songId));
    const next=events.slice().sort((a,b)=>dayById(a.dayId).index-dayById(b.dayId).index || a.start-b.start)[0];
    const heroText=next ? '다음 합을 맞출 곡은<br>'+esc(splitSong(next.title).title) : '한 번 더 맞출 시간이<br>필요한가요?';
    const addPractice=canEdit()?'<div class="heading-actions"><button class="button button-primary" data-action="new">'+icon('plus')+'<span>연습 추가</span></button></div>':'';
    $('#main').innerHTML=heading('YOUR REHEARSAL',state.person+'의 연습실','내가 참여하는 곡부터, 모두가 만날 수 있는 시간까지.',addPractice)+
      '<div class="hero-grid"><section class="welcome-card"><div class="tiny-label">'+(state.week+1)+'주차 · 선택한 주의 첫 연습</div><h2>'+heroText+'</h2><p>'+(next?esc(dateLabel(dayById(next.dayId)))+' · '+fmt(next.start)+' · '+esc(next.rooms.join(' / ')):'빈 시간을 찾아 함께 연습을 잡아보세요.')+'</p><div class="glass-record" aria-hidden="true"><span class="record-center"></span></div></section><section class="stat-card glass"><div class="stat-top"><span>연습 횟수</span><span class="stat-icon">'+icon('calendar')+'</span></div><div class="stat-value"><strong>'+events.length+'</strong><span>회</span></div><div class="stat-caption">'+uniqueSongs.size+'곡을 함께 맞춥니다</div></section><section class="stat-card glass"><div class="stat-top"><span>총 연습 시간</span><span class="stat-icon lilac">'+icon('clock')+'</span></div><div class="stat-value"><strong>'+Number((minutes/60).toFixed(1))+'</strong><span>시간</span></div><div class="stat-caption">'+(state.week+1)+'주차 · '+esc(state.person)+' 기준</div></section></div>'+
      '<section class="calendar-panel glass"><div class="panel-toolbar"><div class="week-control"><button class="icon-button" data-action="prev-week" aria-label="이전 주" '+(state.week===0?'disabled':'')+'>'+icon('chevronLeft')+'</button><h2>'+esc(weekTitle())+'</h2><button class="icon-button" data-action="next-week" aria-label="다음 주" '+(state.week>=Math.max(...state.model.days.map(d=>d.week))?'disabled':'')+'>'+icon('chevronRight')+'</button><span class="week-label">'+(state.week+1)+'주차</span></div><div class="calendar-tools"><div class="segmented" aria-label="일정 필터"><button class="'+(state.filter==='mine'?'active':'')+'" data-filter="mine" aria-pressed="'+(state.filter==='mine')+'">내 연습</button><button class="'+(state.filter==='all'?'active':'')+'" data-filter="all" aria-pressed="'+(state.filter==='all')+'">전체 연습</button></div><div class="segmented compact" aria-label="일정 보기 방식"><button class="'+(state.layout==='calendar'?'active':'')+'" data-layout="calendar" aria-label="시간표 보기" aria-pressed="'+(state.layout==='calendar')+'">'+icon('grid')+'</button><button class="'+(state.layout==='agenda'?'active':'')+'" data-layout="agenda" aria-label="목록 보기" aria-pressed="'+(state.layout==='agenda')+'">'+icon('list')+'</button></div></div></div>'+
      (state.layout==='calendar'?calendarMarkup(days):agendaMarkup(days))+
      '<div class="legend-row"><span class="legend-item"><i class="legend-square tone-mint"></i>내 연습</span><span class="legend-item"><i class="legend-square" style="background:#dde5e0"></i>다른 연습</span><span class="legend-item"><i class="legend-square" style="background:repeating-linear-gradient(135deg,#dce2de,#dce2de 2px,#f0f3f1 2px,#f0f3f1 4px)"></i>공통 일정·미정</span><span class="legend-note">'+(state.layout==='calendar'&&canEdit()?'빈 칸을 누르면 연습을 추가할 수 있어요.':'연습을 누르면 상세 정보를 볼 수 있어요.')+'</span></div></section>'+
      '<div class="under-grid"><section class="section-card glass"><div class="section-title"><h2>함께하는 곡 <span style="color:var(--faint);font-size:.8rem;margin-left:4px">'+songs.length+'</span></h2><button class="text-button" data-view="songs">곡별로 보기</button></div>'+songs.map(song=>songRow(song)).join('')+'</section><section class="section-card glass finder-prompt"><div class="prompt-symbol" aria-hidden="true"><i></i><i></i><i></i></div><h3>한 번 더 맞춰볼까요?</h3><p class="section-caption">참여할 사람을 고르면<br>모두 비어 있는 시간과 연습실을 찾아드려요.</p><button class="button button-quiet" data-view="finder">'+icon('search')+'빈 시간 찾기</button></section></div>';
  }
  function songRow(song) { const info=splitSong(song.title); const role=song.members.filter(member=>member.name===state.person).map(member=>member.role).join(' · '); return '<div class="song-row"><span class="song-badge tone-'+tone(song.id)+(song.id.length>3?' long-code':'')+'">'+esc(song.id)+'</span><div class="song-row-copy"><strong>'+esc(info.title)+'</strong><span>'+esc(info.artist || song.category)+' · '+new Set(song.members.map(m=>m.name)).size+'명</span></div><span class="role-badge">'+esc(role)+'</span></div>'; }
  function calendarMarkup(days) {
    const dayIds=new Set(days.map(day=>day.id));
    const relevant=state.model.slots.filter(slot=>dayIds.has(slot.dayId));
    const available=canEdit()?relevant.filter(slot=>!slot.value&&slot.editable):[];
    const start=Math.min(540,...relevant.map(slot=>slot.start)); const end=Math.max(1440,...relevant.map(slot=>slot.end));
    const px=58/60; const height=(end-start)*px;
    let timeLabels=''; for(let time=start;time<end;time+=60) timeLabels+='<span class="time-label" style="top:'+((time-start)*px)+'px">'+fmt(time,true)+'</span>';
    function placement(item, day) { const roomIndex=Math.max(0,day.rooms.indexOf(item.rooms[0]));const x=roomIndex/day.rooms.length*100;const width=item.rooms.length/day.rooms.length*100;return 'top:'+Math.max(0,(item.start-start)*px)+'px;height:'+Math.max(20,(item.end-item.start)*px-6)+'px;left:'+x+'%;width:calc('+width+'% - 6px)'; }
    return '<div class="calendar-overflow-hint">좌우로 넘겨 전체 요일을 확인하세요.</div><div class="calendar-scroll" tabindex="0" aria-label="주간 시간표, 가로로 스크롤할 수 있습니다"><div class="calendar-inner" style="--days:'+days.length+'"><div class="calendar-header"><div class="time-header">KST</div>'+days.map(day=>'<div class="day-header"><span class="day-label">'+esc(dateLabel(day))+'</span><div class="room-headings" style="--rooms:'+day.rooms.length+'">'+day.rooms.map(room=>'<span>'+esc(room)+'</span>').join('')+'</div></div>').join('')+'</div><div class="calendar-body"><div class="time-column" style="height:'+height+'px">'+timeLabels+'</div>'+days.map(day=>'<div class="day-body" style="height:'+height+'px"><div class="room-divider"></div>'+available.filter(slot=>slot.dayId===day.id).map(slot=>'<button class="calendar-slot empty-slot" style="'+placement(slot,day)+'" data-slot="'+esc(slot.id)+'" aria-label="'+esc(dateLabel(day)+' '+fmt(slot.start)+' '+slot.rooms.join(', ')+'에 연습 추가')+'">'+icon('plus')+'</button>').join('')+state.model.events.filter(event=>event.dayId===day.id).map(event=>{
      const style=placement(event,day);
      const mine=event.members.includes(state.person); const muted=state.filter==='mine' && !mine && event.kind==='practice';
      const title=event.kind==='practice'?splitSong(event.title).title:event.title;
      const classes='calendar-slot '+(event.kind==='blocker'?'blocker':'tone-'+tone(event.songId))+(muted?' muted-event':'')+(event.end-event.start<=60?' short':'');
      return '<button class="'+classes+'" style="'+style+'" data-event="'+esc(event.id)+'" aria-label="'+esc(dateLabel(day)+' '+fmt(event.start)+'부터 '+fmt(event.end)+' '+event.title+' '+event.rooms.join(', '))+'" title="'+esc(event.title+' · '+fmt(event.start)+'–'+fmt(event.end))+'">'+(event.kind==='practice'?'<span class="slot-code">'+esc(event.songId)+'</span>':'')+'<span class="slot-title">'+esc(title)+'</span><span class="slot-time">'+fmt(event.start,true)+'–'+fmt(event.end,true)+'</span></button>';
    }).join('')+'</div>').join('')+'</div></div></div>';
  }
  function agendaMarkup(days) {
    let found=false;
    const out=days.map(day=>{
      const events=state.model.events.filter(event=>event.dayId===day.id && (state.filter==='all' || event.members.includes(state.person) || (event.blockAll && ['전수','돌리기','28대 포함 돌리기','전전야제','리허설','공연'].includes(event.label)))).sort((a,b)=>a.start-b.start || a.rooms[0].localeCompare(b.rooms[0]));
      if(!events.length) return '';
      found=true;
      return '<div class="agenda-date">'+esc(dateLabel(day))+'</div>'+events.map(event=>'<button class="agenda-card" data-event="'+esc(event.id)+'"><div class="agenda-time">'+fmt(event.start,true)+' – '+fmt(event.end,true)+'<small>'+esc(event.rooms.join(' / '))+'</small></div><span class="song-badge tone-'+tone(event.songId||'')+((event.songId||'').length>3?' long-code':'')+'">'+(event.kind==='practice'?esc(event.songId):icon('calendar'))+'</span><div class="agenda-info"><strong>'+esc(splitSong(event.title).title)+'</strong><span>'+esc(event.kind==='practice'?event.members.join(' · '):'공통 일정 또는 세부 내용이 없는 구간')+'</span></div>'+icon('chevronRight')+'</button>').join('');
    }).join('');
    return '<div class="agenda">'+(found?out:'<div class="empty-state"><span class="empty-symbol">'+icon('calendar')+'</span><h3>이 주에는 등록된 연습이 없어요.</h3><p>다른 주를 선택하거나, 새로운 연습 시간을 찾아보세요.</p><button class="button button-quiet" data-view="finder">빈 시간 찾기</button></div>')+'</div>';
  }
  function renderFinder() {
    $('#main').innerHTML=heading('FIND YOUR NEXT SESSION','언제, 같이 맞춰볼까요?','사람을 고르면, 겹치는 연습 없이 만날 시간을 찾습니다.')+
      '<div class="finder-layout"><section class="finder-panel glass"><h2>누구와 연습하나요?</h2><p>곡을 선택해 참여자를 한 번에 불러오거나,<br>함께할 사람을 직접 골라보세요.</p><div class="field"><label for="finder-song">곡으로 참여자 선택</label><select id="finder-song" data-change="finder-song"><option value="">사람 직접 고르기</option>'+songOptions(state.finderSong)+'</select></div><div class="people-head"><span>참여자 <span id="selected-count" style="color:var(--green)">'+state.people.size+'</span>명</span><div><button class="text-button" data-action="select-all">전체 선택</button><span style="color:var(--line);padding:0 7px">/</span><button class="text-button" data-action="clear-people">비우기</button></div></div><div class="people-search">'+icon('search')+'<input class="search-input" id="people-search" type="search" placeholder="이름 검색" value="'+esc(state.peopleSearch)+'" aria-label="참여자 이름 검색" autocomplete="off"></div><div class="people-list" id="people-list">'+peopleMarkup()+'</div><p class="selected-summary" id="selected-summary">'+selectedSummary()+'</p><div class="form-separator"></div><div class="finder-parameters"><div class="field-row"><div class="field"><label for="finder-scope">찾을 기간</label><select id="finder-scope" data-change="scope"><option value="week" '+(state.scope==='week'?'selected':'')+'>'+(state.week+1)+'주차 · '+esc(weekTitle())+'</option><option value="all" '+(state.scope==='all'?'selected':'')+'>전체 3주</option></select></div><div class="field"><label for="finder-duration">연습 시간</label><select id="finder-duration" data-change="duration">'+[60,120,180,240].map(value=>'<option value="'+value+'" '+(state.duration===value?'selected':'')+'>'+durationText(value)+'</option>').join('')+'</select></div></div><div class="field-row"><div class="field"><label for="finder-start">시작 가능 시간</label><select id="finder-start" data-change="start">'+timeOptions(480,1440,state.start)+'</select></div><div class="field"><label for="finder-end">종료할 시간</label><select id="finder-end" data-change="end">'+timeOptions(540,1500,state.end)+'</select></div></div><div class="field"><label for="finder-room">연습실</label><select id="finder-room" data-change="room"><option value="all">빈 연습실 모두</option><option value="L101" '+(state.room==='L101'?'selected':'')+'>L101</option><option value="L201" '+(state.room==='L201'?'selected':'')+'>L201</option></select></div></div><button class="button button-primary full-width find-button" data-action="find">'+icon('search')+'함께 가능한 시간 찾기</button><p class="finder-footnote">'+icon('info')+'<span>시간표에 등록된 연습 기준입니다. 개인 수업·약속은 포함되지 않습니다. 돌리기 등 공통 일정과 미정 구간은 제외합니다.</span></p></section><section id="finder-results">'+resultsMarkup()+'</section></div>';
  }
  function songOptions(selected) { return state.model.songs.map(song=>'<option value="'+esc(song.id)+'" '+(song.id===selected?'selected':'')+'>'+esc(song.id+' · '+song.title)+'</option>').join(''); }
  function peopleMarkup() { const names=state.model.people.filter(name=>name.includes(state.peopleSearch.trim())); return names.length?names.map(name=>'<button class="person-chip '+(state.people.has(name)?'selected':'')+'" data-person="'+esc(name)+'" aria-pressed="'+state.people.has(name)+'">'+(state.people.has(name)?icon('check'):icon('plus'))+esc(name)+'</button>').join(''):'<span class="section-caption">일치하는 이름이 없어요.</span>'; }
  function selectedSummary() { return state.people.size?esc([...state.people].join(' · ')):'함께할 사람을 한 명 이상 선택해 주세요.'; }
  function updatePeople() { $('#people-list').innerHTML=peopleMarkup(); $('#selected-count').textContent=state.people.size; $('#selected-summary').innerHTML=selectedSummary(); invalidateResults(); }
  function invalidateResults() { state.results=null;state.resultRequest=null;if($('#finder-results')) $('#finder-results').innerHTML=resultsMarkup(); }
  function resultsMarkup() {
    if(state.results===null) return '<div class="results-empty"><div class="empty-illustration" aria-hidden="true"><span class="bubble">'+icon('calendar')+'</span><span class="bubble">'+icon('people')+'</span></div><h3>우리 모두의 빈 시간</h3><p>참여자와 시간을 선택하면<br>가능한 연습 시간을 여기서 확인할 수 있어요.</p></div>';
    const req=state.resultRequest;
    const description=esc(req.people.length+'명 · '+durationText(req.duration)+' · '+fmt(req.start)+'–'+fmt(req.end));
    let html='<div class="results-header"><h2>함께 가능한 시간 <span class="results-count">'+state.results.length+'개</span></h2><span class="available-pill">연습실 확인 완료</span></div><p class="results-description">'+description+'<br>겹치는 후보가 함께 표시됩니다. 예약할 때 최신 시간표를 다시 확인합니다.</p>';
    if(!state.results.length) return html+'<div class="empty-state results-empty"><span class="empty-symbol">'+icon('clock')+'</span><h3>이 조건에 맞는 시간이 없어요.</h3><p>연습 시간을 줄이거나 검색 기간을 전체로 바꿔보세요. 원본에 연습실이 지정되지 않은 구간은 예약 후보에 포함되지 않습니다.</p></div>';
    html+='<div class="result-list">'+state.results.slice(0,state.resultsLimit).map((result,index)=>'<article class="result-card glass"><div class="result-top"><span class="result-date">'+esc(dateLabel(dayById(result.dayId)))+'</span><span class="available-pill">'+durationText(result.end-result.start)+' 가능</span></div><h3>'+fmt(result.start)+' <span style="color:#9bb0a2;font-weight:300">–</span> '+fmt(result.end)+'</h3><div class="result-bottom"><div><p class="result-people">선택한 '+req.people.length+'명 모두 가능</p><div class="result-rooms">'+result.rooms.map(room=>'<span class="room-tag">'+esc(room)+'</span>').join('')+'</div></div>'+(canEdit()?'<button class="button button-quiet button-small" data-result="'+index+'">이 시간에 잡기</button>':'')+'</div></article>').join('')+'</div>';
    if(state.results.length>state.resultsLimit) html+='<button class="button button-quiet full-width show-more" data-action="more-results">다음 '+Math.min(12,state.results.length-state.resultsLimit)+'개 더 보기</button>';
    return html;
  }
  function runFind() {
    if(!state.people.size) return toast('함께할 사람을 한 명 이상 선택해 주세요.',true);
    if(state.start>=state.end || state.end-state.start<state.duration) return toast('연습 시간을 포함할 수 있도록 시작과 종료 시간을 확인해 주세요.',true);
    const request={people:[...state.people],duration:state.duration,dayIds:(state.scope==='all'?state.model.days:weekDays()).map(day=>day.id),start:state.start,end:state.end,rooms:state.room==='all'?[]:[state.room]};
    try { state.results=PracticeCore.findAvailability(state.model,request);state.resultRequest=request;state.resultsLimit=12;$('#finder-results').innerHTML=resultsMarkup();if(window.innerWidth<960) $('#finder-results').scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}); }
    catch(error){toast(friendlyError(error),true);}
  }
  function renderSongs() {
    const songs=state.model.songs.filter(song=>(state.songsFilter!=='mine' || song.members.some(m=>m.name===state.person)) && (song.title+' '+song.id+' '+song.members.map(m=>m.name).join(' ')).toLowerCase().includes(state.songSearch.toLowerCase().trim()));
    $('#main').innerHTML=heading('THE SETLIST','곡마다, 함께하는 사람들.','곡별 참여자를 확인하고, 한 번에 다음 연습 시간을 찾아보세요.')+'<div class="songs-toolbar"><div class="segmented"><button data-songs-filter="all" class="'+(state.songsFilter==='all'?'active':'')+'">전체 '+state.model.songs.length+'곡</button><button data-songs-filter="mine" class="'+(state.songsFilter==='mine'?'active':'')+'">내가 참여하는 '+mySongs().length+'곡</button></div><div class="people-search">'+icon('search')+'<input class="search-input" id="song-search" type="search" placeholder="곡 이름, 번호, 참여자 검색" aria-label="곡 검색" value="'+esc(state.songSearch)+'"></div></div><div class="song-grid" id="song-grid">'+songs.map(song=>songCard(song)).join('')+'</div>'+(songs.length?'':'<div class="empty-state glass"><h3>검색 결과가 없어요.</h3><p>다른 곡 이름이나 참여자 이름을 입력해 주세요.</p></div>');
  }
  function songCard(song) { return '<article class="song-card glass"><div class="song-card-top"><span class="song-badge tone-'+tone(song.id)+(song.id.length>3?' long-code':'')+'">'+esc(song.id)+'</span><span class="category-label">'+esc(song.category)+'</span></div><h2>'+esc(song.title)+'</h2><div class="member-list">'+song.members.map(member=>'<div class="member-line '+(member.name===state.person?'is-me':'')+'"><strong>'+esc(member.name)+'</strong><span>'+esc(member.role)+'</span></div>').join('')+'</div><button class="button" data-song-find="'+esc(song.id)+'">'+icon('search')+'이 멤버로 빈 시간 찾기</button></article>'; }
  function timeOptions(start,end,selected) { let html='';for(let n=start;n<=end;n+=60) html+='<option value="'+n+'" '+(Number(selected)===n?'selected':'')+'>'+fmt(n)+'</option>';return html; }
  function modalHeader(title,subtitle) { return '<div class="modal-header"><div><h2 id="modal-title">'+esc(title)+'</h2>'+(subtitle?'<p>'+esc(subtitle)+'</p>':'')+'</div><button class="icon-button" data-action="close-modal" aria-label="닫기">'+icon('close')+'</button></div>'; }
  function showModal(html) { modal.innerHTML=html;if(!modal.open) modal.showModal(); }
  function closeModal() { if(state.saving) return;modal.close();state.modalData=null;if(state.deferredRefresh){state.deferredRefresh=false;refresh({silent:true});} }
  function openPractice(options={}) {
    if(!state.model) return;
    const event=options.eventId?eventById(options.eventId):null;
    if(event && (!canEdit() || !event.editable)) return openReadOnly(event);
    if(!canEdit()) return;
    const day=dayById(options.dayId || (event&&event.dayId)) || weekDays()[0] || state.model.days[0];
    const songId=options.songId || (event&&event.songId) || state.finderSong || (mySongs()[0]&&mySongs()[0].id) || state.model.songs[0].id;
    state.modalData={eventId:event?event.id:null,version:state.model.version,mode:event?'save':'book',songId,dayId:day.id,start:options.start==null?(event?event.start:Math.max(day.start,540)):options.start,end:options.end==null?(event?event.end:Math.max(day.start,540)+60):options.end,room:options.room||(event&&event.rooms[0])||day.rooms[0],people:options.people||[],confirmDelete:false};
    renderPracticeModal();
  }
  function renderPracticeModal(error='') {
    const data=state.modalData; const event=data.eventId?eventById(data.eventId):null; const song=songById(data.songId);
    const moving=data.mode==='move'||data.mode==='book';
    const day=dayById(data.dayId);
    let html=modalHeader(event?'연습 일정 수정':'새로운 연습 잡기',event?dateLabel(dayById(event.dayId))+' · '+fmt(event.start)+'–'+fmt(event.end)+' · '+event.rooms.join(' / '):'참여자와 연습실이 모두 비어 있는지 확인하고 저장합니다.');
    html+='<form id="practice-form"><div class="modal-body"><div class="field"><label for="edit-song">연습할 곡</label><select id="edit-song" name="song" data-change="edit-song">'+songOptions(data.songId)+'</select></div>';
    if(song) html+='<div class="modal-info"><strong>참여자 '+new Set(song.members.map(m=>m.name)).size+'명</strong><br>'+esc(song.members.map(m=>m.name).join(' · '))+(data.people.length?'<br><span>빈 시간 검색에서 선택한 '+data.people.length+'명의 일정도 함께 확인합니다.</span>':'')+'</div>';
    if(event) html+='<div class="modal-mode"><div class="segmented"><button type="button" data-edit-mode="save" class="'+(data.mode==='save'?'active':'')+'">이 시간에 곡 변경</button><button type="button" data-edit-mode="move" class="'+(data.mode==='move'?'active':'')+'">시간·장소 이동</button></div></div>';
    if(moving) html+='<div class="field"><label for="edit-day">연습 날짜</label><select id="edit-day" name="day" data-change="edit-day">'+state.model.days.map(item=>'<option value="'+esc(item.id)+'" '+(item.id===data.dayId?'selected':'')+'>'+(item.week+1)+'주차 · '+esc(dateLabel(item))+'</option>').join('')+'</select></div><div class="field-row three"><div class="field"><label for="edit-room">연습실</label><select id="edit-room" name="room" data-change="edit-room">'+day.rooms.map(room=>'<option '+(room===data.room?'selected':'')+' value="'+esc(room)+'">'+esc(room)+'</option>').join('')+'</select></div><div class="field"><label for="edit-start">시작</label><select id="edit-start" name="start" data-change="edit-start">'+timeOptions(480,1440,data.start)+'</select></div><div class="field"><label for="edit-end">종료</label><select id="edit-end" name="end" data-change="edit-end">'+timeOptions(540,1500,data.end)+'</select></div></div><p class="finder-footnote">'+icon('info')+'<span>원본의 1시간 단위와 병합된 연습 칸을 따릅니다. 병합된 칸은 전체 시간을 사용해야 합니다.</span></p>';
    if(data.confirmDelete) html+='<p class="danger-note">이 연습을 삭제할까요? '+(live?'원본 스프레드시트에서도 이 칸의 곡이 지워집니다.':'이 기기의 미리보기 시간표에서 지워집니다.')+'</p>';
    if(error) html+='<div class="form-error" role="alert">'+esc(error)+'</div>';
    html+='</div><div class="modal-footer">'+(event?'<button type="button" class="button button-danger" data-action="delete-event">'+icon('trash')+(data.confirmDelete?'삭제 확정':'삭제')+'</button>':'')+'<div class="actions"><button type="button" class="button button-quiet" data-action="close-modal">취소</button><button type="submit" class="button button-primary" id="save-button">'+icon('check')+(event?'수정 저장':'연습 저장')+'</button></div></div></form>';
    showModal(html);
  }
  function openReadOnly(event) {
    state.modalData={readonly:true};
    const song=event.songId?songById(event.songId):null;
    const why=!canEdit()?'이 Google 계정은 원본 연습표를 볼 수 있습니다. 일정을 바꾸려면 원본의 편집 권한이 필요합니다.':event.roomInferred?'원본 시간표에 연습실 이름이 없어 이 구간은 표시만 합니다. 원본 K22/L22에 각각 L101/L201을 입력한 뒤 새로고침하면 예약·수정할 수 있습니다.':event.kind==='blocker'?'전체가 함께하는 일정이거나 세부 연습실이 지정되지 않은 구간입니다. 변경이 필요하면 원본 시간표에서 수정해 주세요.':'원본에서 보호되었거나 일정 구조를 확정할 수 없는 구간입니다. 원본 시간표를 확인해 주세요.';
    showModal(modalHeader(event.title,dateLabel(dayById(event.dayId))+' · '+fmt(event.start)+'–'+fmt(event.end)+' · '+event.rooms.join(' / '))+'<div class="modal-body">'+(song?'<div class="modal-info"><strong>함께하는 사람들</strong><br>'+esc(event.members.join(' · '))+'</div>':'')+'<p class="section-caption">'+esc(why)+'</p></div><div class="modal-footer"><div class="actions"><a class="button button-quiet" href="'+esc(state.model.sheet.url)+'" target="_blank" rel="noopener noreferrer">'+icon('sheet')+'원본 열기</a><button class="button button-primary" data-action="close-modal">확인</button></div></div>');
  }
  async function submitPractice(typeOverride) {
    if(state.saving || !canEdit() || !state.modalData || state.modalData.readonly) return;
    const data=state.modalData;
    if(typeOverride==='delete' && !data.confirmDelete){data.confirmDelete=true;renderPracticeModal();return;}
    const request={type:typeOverride||data.mode,expectedVersion:data.version,songId:data.songId};
    if(data.eventId) request.eventId=data.eventId;
    if(request.type==='book'||request.type==='move') Object.assign(request,{dayId:data.dayId,start:Number(data.start),end:Number(data.end),room:data.room,people:data.people});
    if((request.type==='book'||request.type==='move')&&request.start>=request.end) return renderPracticeModal('종료 시간을 시작 시간보다 늦게 선택해 주세요.');
    state.saving=true;
    // An earlier polling response must not replace a newly confirmed save.
    state.readEpoch++;
    modal.querySelectorAll('button,select,input').forEach(el=>el.disabled=true);
    const save=$('#save-button');if(save) save.innerHTML=icon('refresh')+'저장 중';
    try {
      let model;
      if(live) model=await gas('savePractice',request);
      else { const latest=currentPreviewRaw(); const latestModel=PracticeCore.normalize(latest);const plan=PracticeCore.planMutation(latestModel,request);state.raw=PracticeCore.applyPlan(latest,plan);writeLocal(PREVIEW_STORAGE,JSON.stringify(state.raw));model=PracticeCore.normalize(state.raw); }
      if(!model||!Array.isArray(model.days)) throw new Error('저장 결과를 확인하지 못했습니다. 새로고침해 시간표를 확인해 주세요.');
      state.model=model;state.lastRead=new Date();state.lastError=null;state.results=null;state.saving=false;
      modal.close();state.modalData=null;render();
      toast(live?(request.type==='delete'?'연습을 삭제하고 시간표에 반영했습니다.':'연습을 저장하고 시간표에 반영했습니다.'):(storageWorking?'미리보기에 저장했습니다. 원본 시간표는 바뀌지 않습니다.':'이 창에 반영했습니다. 기기 저장소를 사용할 수 없어 새로 열면 초기화됩니다.'));
    } catch(error) {
      state.saving=false;
      if(connectRequired(error)) {
        state.lastError=error;
        forgetSchedule();
        render();
        updateSync();
        return;
      }
      renderPracticeModal(friendlyError(error));
      if(/CONFLICT|다른 사람|최신/.test(String(error&&error.message))) toast('수정 창을 닫고 새로고침한 뒤 다시 확인해 주세요.',true);
    }
  }
  function openSettings(error='') {
    state.modalData={settings:true};
    showModal(modalHeader('내 설정과 연결','내 이름과 날짜 표시를 바꿀 수 있어요.')+'<form id="settings-form"><div class="modal-body"><div class="settings-section"><div class="field"><label for="settings-person">내 이름</label><select id="settings-person" name="person">'+state.model.people.map(name=>'<option value="'+esc(name)+'" '+(name===state.person?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select><small>선택한 사람의 연습과 참여 곡을 모아서 보여줍니다.</small></div></div><div class="settings-section"><h3>첫 주의 기준 날짜</h3><p>원본에는 연도와 월이 없습니다. 첫 칸인 ‘28일 월’의 실제 날짜를 알면 입력해 주세요. 비워두면 원본 표기를 그대로 보여줍니다.</p><div class="field"><label for="settings-date">28일 월요일에 해당하는 날짜</label><input id="settings-date" name="date" type="date" value="'+esc(state.baseDate)+'"><small>날짜는 화면 표시에만 사용하며, 원본 시간표를 바꾸지 않습니다.</small></div></div><div class="settings-section"><h3>Google 스프레드시트 연결</h3><div class="settings-connection">'+icon(live?'link':'info')+(live?'Apps Script로 연결됨':'현재는 기기 미리보기')+'</div><p>'+(live?'Google 파일 선택기에서 승인한 연습표를 사용합니다. 원본의 변경 내용은 수동 새로고침 또는 화면이 보일 때 60초 간격으로 확인합니다. 일정 수정에는 원본 시트의 편집 권한이 필요합니다.':'실제로 연동하려면 ZIP 안의 Apps Script 파일을 Google Apps Script에 넣고 웹 앱으로 배포해 주세요. 발급된 주소에서 이 앱을 열면 원본 시간표와 연결됩니다.')+'</p>'+(live?'':'<ol><li>README의 배포 순서대로 코드를 붙여넣기</li><li>실행 사용자: 웹 앱에 액세스하는 사용자</li><li>배포 후 받은 /exec 주소에서 이용하기</li></ol>')+'<a class="button button-quiet button-small" href="'+esc(state.model.sheet.url)+'" target="_blank" rel="noopener noreferrer">'+icon('sheet')+'원본 시간표 열기</a></div>'+(state.model.warnings.length?'<div class="settings-section"><h3>시간표 확인 사항</h3>'+state.model.warnings.map(w=>'<p style="margin-bottom:10px">'+esc(w)+'</p>').join('')+'</div>':'')+(!live?'<div class="settings-section"><h3>미리보기 초기화</h3><p>이 기기에서 수정한 미리보기를 처음의 시간표로 되돌립니다.</p><button type="button" class="button button-quiet button-small" data-action="reset-preview">미리보기 초기화</button></div>':'')+(error?'<div class="form-error" role="alert">'+esc(error)+'</div>':'')+'</div><div class="modal-footer"><div class="actions"><button type="button" class="button button-quiet" data-action="close-modal">닫기</button><button type="submit" class="button button-primary">설정 저장</button></div></div></form>');
  }
  function saveSettings(form) {
    const person=form.elements.person.value;const date=form.elements.date.value;
    if(date){const d=new Date(date+'T12:00:00Z');if(Number.isNaN(d.getTime())||d.getUTCDay()!==1||d.getUTCDate()!==28) return openSettings('첫 날짜는 원본 표기와 같은 ‘28일 월요일’이어야 합니다. 날짜를 확인하거나 비워두세요.');const mismatch=state.model.days.some(day=>{const check=new Date(d);check.setUTCDate(check.getUTCDate()+(day.ordinal==null?day.week*7+day.index:day.ordinal));return check.getUTCDate()!==day.dayOfMonth||check.getUTCDay()!==day.weekday;});if(mismatch)return openSettings('입력한 날짜가 원본의 다른 날짜와 맞지 않습니다. 원본에서 28일 월요일 다음 금요일은 1일입니다. 첫 주의 실제 연도·월을 다시 확인해 주세요.');}
    state.person=person;state.baseDate=date;remember();closeModal();render();toast('내 설정을 저장했습니다.');
  }
  function renderError(error) {
    if(connectRequired(error)) {
      $('#main').innerHTML='<section class="error-screen glass"><h1>연습표를 연결해 주세요.</h1><p>'+esc(friendlyError(error))+'</p><button type="button" class="button button-primary" data-action="connect-sheet"'+(state.pickerBusy?' disabled':'')+'>'+icon('link')+(state.pickerBusy?'연결 중':'연습표 연결')+'</button>'+(state.pickerMessage?'<p class="error-detail" role="status">'+esc(state.pickerMessage)+'</p>':'')+'</section>';
      return;
    }
    $('#main').innerHTML='<section class="error-screen glass"><h1>시간표를 불러오지 못했습니다.</h1><p>'+(live?'이 Google 계정이 원본 시간표에 접근할 수 있는지 확인해 주세요. 처음 접속했다면 Google 권한 동의가 필요할 수 있습니다.':'ZIP에 포함된 완성된 미리보기 파일을 열어 주세요. 원본 소스 템플릿만 열면 데이터가 표시되지 않습니다.')+'</p><button class="button button-primary" data-action="refresh">'+icon('refresh')+'다시 불러오기</button><p class="error-detail">'+esc(friendlyError(error))+'</p></section>';
  }
  function navigate(view) { if(!navItems.some(item=>item.id===view)) return;return transitionTo({home:false,view},'replace'); }
  function selectSongForFinder(id) { const song=songById(id);if(!song) return;state.finderSong=id;state.people=new Set(song.members.map(member=>member.name));state.results=null;state.peopleSearch='';navigate('finder'); }
  document.addEventListener('click',event=>{
    if(state.transitioning){if(event.target.closest('button,a.brand,a.welcome-brand'))event.preventDefault();return;}
    const button=event.target.closest('button,a.brand,a.welcome-brand');if(!button||button.disabled) return;
    if(button.matches('a.brand,a.welcome-brand')||button.dataset.action==='home') {event.preventDefault();goHome();return;}
    if(button.dataset.action==='enter-app') {
      if(connectRequired(state.lastError)) connectSchedule();
      else enterWorkspace();
      return;
    }
    if(button.dataset.view){navigate(button.dataset.view);return;}
    if(button.dataset.filter){state.filter=button.dataset.filter;renderSchedule();return;}
    if(button.dataset.layout){state.layout=button.dataset.layout;renderSchedule();return;}
    if(button.dataset.event){openPractice({eventId:button.dataset.event});return;}
    if(button.dataset.slot){const slot=state.model.slots.find(slot=>slot.id===button.dataset.slot);if(slot) openPractice({dayId:slot.dayId,start:slot.start,end:slot.end,room:slot.rooms[0]});return;}
    if(button.dataset.person){const name=button.dataset.person;state.people.has(name)?state.people.delete(name):state.people.add(name);state.finderSong='';$('#finder-song').value='';updatePeople();return;}
    if(button.dataset.result!==undefined){const result=state.results[Number(button.dataset.result)];if(result) openPractice({...result,room:result.rooms[0],songId:state.finderSong,people:state.resultRequest.people});return;}
    if(button.dataset.songFind){selectSongForFinder(button.dataset.songFind);return;}
    if(button.dataset.songsFilter){state.songsFilter=button.dataset.songsFilter;renderSongs();return;}
    if(button.dataset.editMode){state.modalData.mode=button.dataset.editMode;state.modalData.confirmDelete=false;renderPracticeModal();return;}
    const action=button.dataset.action;
    if(action==='install-guide') showInstallGuide();
    else if(action==='close-install-guide') installDialog.close();
    else if(action==='install-native') browserInstall();
    else if(action==='connect-sheet') connectSchedule();
    else if(action==='refresh') refresh();
    else if(action==='settings') {if(state.model) openSettings();}
    else if(action==='new') openPractice();
    else if(action==='close-modal') closeModal();
    else if(action==='prev-week'||action==='next-week'){state.week+=action==='prev-week'?-1:1;state.results=null;renderSchedule();}
    else if(action==='select-all'){state.people=new Set(state.model.people);state.finderSong='';$('#finder-song').value='';updatePeople();}
    else if(action==='clear-people'){state.people.clear();state.finderSong='';$('#finder-song').value='';updatePeople();}
    else if(action==='find') runFind();
    else if(action==='more-results'){state.resultsLimit+=12;$('#finder-results').innerHTML=resultsMarkup();}
    else if(action==='delete-event') submitPractice('delete');
    else if(action==='reset-preview') {try{localStorage.removeItem(PREVIEW_STORAGE);}catch(_){}state.raw=window.__PREVIEW_RAW__;state.model=PracticeCore.normalize(state.raw);closeModal();state.results=null;render();toast('미리보기를 처음 시간표로 되돌렸습니다.');}
  });
  document.addEventListener('change',event=>{
    if(state.transitioning)return;
    const target=event.target;const action=target.dataset.change;if(!action) return;
    if(action==='person'){state.person=target.value;remember();render();}
    else if(action==='finder-song'){state.finderSong=target.value;const song=songById(target.value);if(song) state.people=new Set(song.members.map(member=>member.name));updatePeople();}
    else if(['duration','start','end'].includes(action)){state[action]=Number(target.value);invalidateResults();}
    else if(['scope','room'].includes(action)){state[action]=target.value;invalidateResults();}
    else if(action.startsWith('edit-')){const key=action.slice(5);const map={song:'songId',day:'dayId',room:'room',start:'start',end:'end'};state.modalData[map[key]]=['start','end'].includes(key)?Number(target.value):target.value;state.modalData.confirmDelete=false;if(key==='song'||key==='day') renderPracticeModal();}
  });
  document.addEventListener('input',event=>{
    if(state.transitioning)return;
    if(event.target.id==='people-search'){state.peopleSearch=event.target.value;$('#people-list').innerHTML=peopleMarkup();}
    if(event.target.id==='song-search'){const value=event.target.value;const cursor=event.target.selectionStart;state.songSearch=value;renderSongs();const input=$('#song-search');input.focus();if(input.setSelectionRange)try{input.setSelectionRange(cursor,cursor);}catch(_){} }
  });
  document.addEventListener('submit',event=>{if(state.transitioning){event.preventDefault();return;}if(event.target.id==='practice-form'){event.preventDefault();submitPractice();}else if(event.target.id==='settings-form'){event.preventDefault();saveSettings(event.target);}});
  modal.addEventListener('cancel',event=>{event.preventDefault();closeModal();});
  modal.addEventListener('click',event=>{if(event.target===modal){const rect=modal.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeModal();}});
  window.addEventListener('focus',()=>{if(live&&state.model&&!state.atHome)refresh({silent:true});});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&live&&state.model&&!state.atHome)refresh({silent:true});});
  window.addEventListener('storage',event=>{if(!live&&event.key===PREVIEW_STORAGE){if(modal.open)state.deferredRefresh=true;else refresh({silent:true});}});
  setInterval(()=>{if(live&&!document.hidden&&state.model&&!state.atHome)refresh({silent:true});},60000);
  window.addEventListener('popstate',followRoute);
  window.addEventListener('hashchange',followRoute);
  const entryButton=$('#enter-app');
  entryButton.addEventListener('pointermove',event=>{const box=entryButton.getBoundingClientRect();entryButton.style.setProperty('--light-x',((event.clientX-box.left)/box.width*100)+'%');entryButton.style.setProperty('--light-y',((event.clientY-box.top)/box.height*100)+'%');});
  entryButton.addEventListener('pointerleave',()=>{entryButton.style.removeProperty('--light-x');entryButton.style.removeProperty('--light-y');});
  $('#welcome-mode-label').textContent=live?'Google 스프레드시트와 함께':'미리보기 · 변경 내용은 이 기기에만 저장';
  document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});
  const initialHash=window.location.hash.replace('#','');
  const directToWorkspace=navItems.some(item=>item.id===initialHash);
  if(directToWorkspace)state.view=initialHash;
  setSurface(!directToWorkspace);
  initInstallGuide();
  refresh({silent:true});
})();

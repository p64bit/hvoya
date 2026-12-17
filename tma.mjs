// Telegram Mini App & Theme integration. Zero render-blocking requests in ordinary browsers.
let initialized=false,active=false,backBound=false,tgRef=null,themeBound=false,mainBound=false,mainHandler=null
let savedBackCb=null,backVisible=false,lastMainOpts=null,sdkRequested=false,swipeGuardBound=false,closeConfirmWant=false
const THEME_KEY='hvoya-theme:v1'
const themeListeners=new Set(), homeAddedListeners=new Set(), sdkReadyListeners=new Set()
export function onHomeScreenAdded(fn){if(typeof fn==='function')homeAddedListeners.add(fn);return ()=>homeAddedListeners.delete(fn)}
export function onSdkReady(fn){if(typeof fn==='function'){sdkReadyListeners.add(fn);if(tgRef)try{fn(tgRef)}catch{}}return ()=>sdkReadyListeners.delete(fn)}
export function onThemeChange(fn){if(typeof fn==='function')themeListeners.add(fn);return ()=>themeListeners.delete(fn)}
const TG_SDK_URL='https://telegram.org/js/telegram-web-app.js'

function parseHashCtx(){
  try{
    const raw=(globalThis.location?.hash||'').replace(/^#/,'')
    if(!raw||!raw.includes('tgWebApp'))return null
    const sp=new URLSearchParams(raw)
    const dataStr=sp.get('tgWebAppData')||''
    const platform=sp.get('tgWebAppPlatform')||''
    let themeParams={}
    try{themeParams=JSON.parse(sp.get('tgWebAppThemeParams')||'{}')||{}}catch{}
    let user=null, startParam=''
    if(dataStr){
      const dp=new URLSearchParams(dataStr)
      startParam=dp.get('start_param')||''
      try{user=JSON.parse(dp.get('user')||'null')}catch{}
    }
    let colorScheme=''
    const bg=String(themeParams.bg_color||'').replace('#','')
    if(/^[0-9a-f]{6}$/i.test(bg)){
      const r=parseInt(bg.slice(0,2),16), g=parseInt(bg.slice(2,4),16), b=parseInt(bg.slice(4,6),16)
      colorScheme=(0.299*r+0.587*g+0.114*b)<128?'dark':'light'
    }
    if(!dataStr&&!platform&&!colorScheme)return null
    return {initData:dataStr,platform:platform||'unknown',user,startParam,colorScheme}
  }catch{return null}
}

function isTelegramEnv(){
  const tg=globalThis.Telegram?.WebApp
  if(tg&&(tg.initData||(tg.platform&&tg.platform!=='unknown')))return true
  if(globalThis.TelegramWebviewProxy)return true
  return Boolean(parseHashCtx())
}

function detectSdk(){
  const tg=globalThis.Telegram?.WebApp
  if(!tg)return null
  const inApp=Boolean(tg.initData||(tg.platform&&tg.platform!=='unknown'))
  return inApp?tg:null
}


function postNativeEvent(eventType,eventData={}){
  try{
    if(globalThis.TelegramWebviewProxy?.postEvent){
      globalThis.TelegramWebviewProxy.postEvent(eventType,JSON.stringify(eventData))
    }
  }catch{}
  try{
    if(globalThis.external?.notify){
      globalThis.external.notify(JSON.stringify({eventType,eventData}))
    }
  }catch{}
  try{
    if(globalThis.parent&&globalThis.parent!==globalThis){
      globalThis.parent.postMessage(JSON.stringify({eventType,eventData}),'*')
    }
  }catch{}
}

export function lockVerticalSwipes(){
  const tg=tgRef||detectSdk()
  try{tg?.disableVerticalSwipes?.()}catch{}
  postNativeEvent('web_app_setup_swipe_behavior',{allow_vertical_swipe:false})
}

export function setClosingConfirmation(enabled){
  closeConfirmWant=Boolean(enabled)
  if(!active&&!isTelegramEnv())return
  const tg=tgRef||detectSdk()
  try{
    if(closeConfirmWant)tg?.enableClosingConfirmation?.()
    else tg?.disableClosingConfirmation?.()
  }catch{}
  postNativeEvent('web_app_setup_closing_behavior',{need_confirmation:closeConfirmWant})
}

function findScrollableAncestor(node){
  let el=node&&node.nodeType===1?node:node?.parentElement
  while(el&&el!==document.body&&el!==document.documentElement){
    const cs=getComputedStyle(el)
    const oy=cs.overflowY
    if((oy==='auto'||oy==='scroll'||oy==='overlay')&&el.scrollHeight>el.clientHeight+1)return el
    el=el.parentElement
  }
  return null
}

function installTmaSwipeGuard(){
  if(swipeGuardBound||typeof document==='undefined')return
  swipeGuardBound=true
  let sx=0, sy=0, scroller=null, activeTouch=false
  document.addEventListener('touchstart',e=>{
    if(e.touches.length!==1){activeTouch=false;return}
    activeTouch=true
    sx=e.touches[0].clientX
    sy=e.touches[0].clientY
    scroller=findScrollableAncestor(e.target)
  },{passive:true})
  document.addEventListener('touchmove',e=>{
    if(!activeTouch||e.touches.length!==1)return
    const dx=e.touches[0].clientX-sx
    const dy=e.touches[0].clientY-sy
    // Block downward pull ONLY when already at the very top (prevents iOS/Telegram sheet collapse!)
    if(dy>4&&dy>Math.abs(dx)){
      const winTop=(window.scrollY||document.documentElement.scrollTop||document.body.scrollTop||0)
      const elTop=scroller?scroller.scrollTop:0
      if(winTop<=0&&elTop<=0&&e.cancelable){
        e.preventDefault()
      }
    }
  },{passive:false})
  const reset=()=>{activeTouch=false;scroller=null}
  document.addEventListener('touchend',reset,{passive:true})
  document.addEventListener('touchcancel',reset,{passive:true})
}

function bindSdk(tg){
  if(!tg)return
  tgRef=tg
  active=true
  const root=document.documentElement
  root.classList.add('tma')
  if(tg.platform)root.dataset.tgPlatform=tg.platform
  const syncMetrics=()=>{
    if(tg.viewportStableHeight)root.style.setProperty('--tma-vh',tg.viewportStableHeight+'px')
    const top=(tg.safeAreaInset?.top||0)+(tg.contentSafeAreaInset?.top||0)
    const bottom=(tg.safeAreaInset?.bottom||0)+(tg.contentSafeAreaInset?.bottom||0)
    root.style.setProperty('--tma-top',top+'px')
    root.style.setProperty('--tma-bottom',bottom+'px')
  }
  try{
    tg.ready()
    tg.expand()
    lockVerticalSwipes()
    if(closeConfirmWant)setClosingConfirmation(true)
    applyTheme(currentTheme(),false)
    syncMetrics()
    tg.onEvent?.('viewportChanged',()=>{syncMetrics();lockVerticalSwipes()})
    tg.onEvent?.('activated',()=>lockVerticalSwipes())
    tg.onEvent?.('safeAreaChanged',syncMetrics)
    tg.onEvent?.('contentSafeAreaChanged',syncMetrics)
    if(!themeBound){
      themeBound=true
      tg.onEvent?.('themeChanged',()=>{
        if(!savedTheme()&&(tg.colorScheme==='dark'||tg.colorScheme==='light'))applyTheme(tg.colorScheme,false)
      })
    }
    tg.onEvent?.('homeScreenAdded',()=>{
      try{localStorage.setItem('hvoya-home-added:v1','1')}catch{}
      for(const fn of homeAddedListeners){try{fn()}catch{}}
    })
    if(savedBackCb&&tg.BackButton&&!backBound){
      backBound=true
      tg.BackButton.onClick(()=>savedBackCb())
    }
    if(backVisible)tg.BackButton?.show?.()
    if(lastMainOpts)syncMainButton(lastMainOpts)
  }catch{}
  for(const fn of sdkReadyListeners){try{fn(tg)}catch{}}
}

function loadSdkAsync(){
  if(sdkRequested||detectSdk()||typeof document==='undefined')return
  sdkRequested=true
  const s=document.createElement('script')
  s.src=TG_SDK_URL
  s.async=true
  s.onload=()=>{const tg=detectSdk();if(tg)bindSdk(tg)}
  s.onerror=()=>{s.remove()}
  document.head.appendChild(s)
}

export function isTma(){
  if(initialized)return active
  return isTelegramEnv()
}

export function tmaStartParam(){
  return detectSdk()?.initDataUnsafe?.start_param||parseHashCtx()?.startParam||''
}

export function tmaUser(){
  const u=detectSdk()?.initDataUnsafe?.user||parseHashCtx()?.user
  if(!u)return {name:'',username:'',id:null}
  const name=[u.first_name,u.last_name].filter(Boolean).join(' ').trim()
  return {name,username:u.username||'',id:u.id??null}
}

export function canRequestPhone(){
  const tg=tgRef||detectSdk()
  return Boolean(tg&&typeof tg.requestContact==='function')
}

export function requestTelegramPhone(){
  const tg=tgRef||detectSdk()
  if(!tg||typeof tg.requestContact!=='function')return Promise.resolve('')
  return new Promise(resolve=>{
    let settled=false
    const done=v=>{if(!settled){settled=true;resolve(v||'')}}
    try{
      tg.requestContact((ok,payload)=>{
        const phone=payload?.responseUnsafe?.contact?.phone_number||''
        done(ok?phone:'')
      })
      setTimeout(()=>done(''),15000)
    }catch{done('')}
  })
}

export function haptic(kind='light'){
  const hf=tgRef?.HapticFeedback||detectSdk()?.HapticFeedback
  if(!hf)return
  try{
    if(kind==='success'||kind==='error'||kind==='warning')hf.notificationOccurred?.(kind)
    else hf.impactOccurred?.(kind)
  }catch{}
}

export function syncBackButton(visible){
  backVisible=Boolean(visible)
  if(!active||!tgRef?.BackButton)return
  try{
    if(visible)tgRef.BackButton.show()
    else tgRef.BackButton.hide()
  }catch{}
}

function savedTheme(){
  try{
    const v=localStorage.getItem(THEME_KEY)
    return v==='dark'||v==='light'?v:''
  }catch{return ''}
}

let themeInitialized=false
export function currentTheme(){
  if(themeInitialized){
    const cur=document.documentElement?.dataset?.theme
    if(cur==='dark'||cur==='light')return cur
  }
  const pref=savedTheme()
  if(pref)return pref
  const tgScheme=(tgRef||detectSdk())?.colorScheme||parseHashCtx()?.colorScheme
  if(tgScheme==='dark'||tgScheme==='light')return tgScheme
  return 'dark'
}

export function applyTheme(theme,persist=false){
  themeInitialized=true
  const next=theme==='dark'?'dark':'light'
  document.documentElement.dataset.theme=next
  if(persist){
    try{localStorage.setItem(THEME_KEY,next)}catch{}
  }
  const meta=document.querySelector('meta[name="theme-color"]')
  if(meta)meta.setAttribute('content',next==='dark'?'#0b0b0d':'#f6f5f2')
  const tg=tgRef||detectSdk()
  if(tg){
    try{
      tg.setHeaderColor?.(next==='dark'?'#0b0b0d':'#f6f5f2')
      tg.setBackgroundColor?.(next==='dark'?'#0b0b0d':'#f6f5f2')
      tg.setBottomBarColor?.(next==='dark'?'#141518':'#ffffff')
    }catch{}
  }
  for(const fn of themeListeners){try{fn(next)}catch{}}
  return next
}

export function toggleTheme(){
  const next=applyTheme(currentTheme()==='dark'?'light':'dark',true)
  haptic('light')
  return next
}

let hashBound=false
export function initTheme(){
  if(typeof document!=='undefined'){
    const ua=globalThis.navigator?.userAgent||''
    const isIosDev=/iPad|iPhone|iPod/i.test(ua)||(globalThis.navigator?.platform==='MacIntel'&&(globalThis.navigator?.maxTouchPoints||0)>1)
    const isStandalone=Boolean(globalThis.navigator?.standalone||globalThis.matchMedia?.('(display-mode: standalone)')?.matches)
    document.documentElement.classList.toggle('pwaStandalone',isStandalone)
    document.documentElement.classList.toggle('iosStandalone',Boolean(isIosDev&&isStandalone))
  }
  applyTheme(currentTheme(),false)
  if(!hashBound&&typeof window!=='undefined'){
    hashBound=true
    window.addEventListener('hashchange',()=>{
      if(!savedTheme()){
        const sc=parseHashCtx()?.colorScheme
        if(sc==='dark'||sc==='light')applyTheme(sc,false)
      }
    })
    window.addEventListener('storage',e=>{
      if(e.key===THEME_KEY&&(e.newValue==='dark'||e.newValue==='light')&&e.newValue!==currentTheme())applyTheme(e.newValue,false)
    })
    window.addEventListener('message',e=>{
      if(e.origin===location.origin&&e.data?.type==='hvoya-theme'&&(e.data.theme==='dark'||e.data.theme==='light')&&e.data.theme!==currentTheme()){
        applyTheme(e.data.theme,false)
      }
    })
  }
  return currentTheme()
}

export function initTma({onBack}={}){
  if(onBack)savedBackCb=onBack
  if(initialized){initTheme();return active}
  initialized=true
  const sdk=detectSdk()
  const hashCtx=parseHashCtx()
  active=Boolean(sdk||hashCtx||globalThis.TelegramWebviewProxy)
  initTheme()
  if(!active)return false

  const root=document.documentElement
  root.classList.add('tma')
  const plat=sdk?.platform||hashCtx?.platform
  if(plat&&plat!=='unknown')root.dataset.tgPlatform=plat

  lockVerticalSwipes()
  installTmaSwipeGuard()
  if(sdk)bindSdk(sdk)
  else loadSdkAsync()
  return true
}

export function hideMainButton(){
  mainHandler=null
  lastMainOpts=null
  const mb=(tgRef||detectSdk())?.MainButton
  if(!mb)return
  try{mb.hideProgress?.();mb.hide?.()}catch{}
}

export function syncMainButton({text='',enabled=true,visible=true,progress=false,onClick=null}={}){
  if(!isTma())return false
  if(!visible||!text){hideMainButton();return false}
  lastMainOpts={text,enabled,visible,progress,onClick}
  const mb=(tgRef||detectSdk())?.MainButton
  if(!mb)return false
  mainHandler=typeof onClick==='function'?onClick:null
  try{
    if(!mainBound&&typeof mb.onClick==='function'){
      mainBound=true
      mb.onClick(()=>{if(typeof mainHandler==='function')mainHandler()})
    }
    const dark=currentTheme()==='dark'
    mb.setParams?.({
      text,
      color:enabled?(dark?'#f5f5f7':'#141518'):(dark?'#24262b':'#c8c6c0'),
      text_color:enabled?(dark?'#0b0b0d':'#ffffff'):(dark?'#737780':'#ffffff'),
      is_active:Boolean(enabled),
      is_visible:true
    })
    if(enabled)mb.enable?.();else mb.disable?.()
    if(progress)mb.showProgress?.(true);else mb.hideProgress?.()
    mb.show?.()
    return true
  }catch{return false}
}

export function openExternalUrl(url){
  const href=new URL(url,globalThis.location?.href).href
  const tg=tgRef||detectSdk()
  if(tg&&typeof tg.openLink==='function'){
    try{tg.openLink(href);return true}catch{}
  }
  const win=globalThis.open?.(href,'_blank','noopener,noreferrer')
  if(!win&&globalThis.location)globalThis.location.href=href
  return true
}

export function tmaPlatform(){
  const p=String(detectSdk()?.platform||parseHashCtx()?.platform||'').toLowerCase()
  if(p==='android'||p==='android_x')return 'android'
  if(p==='ios')return 'ios'
  if(p&&p!=='unknown')return p
  const ua=globalThis.navigator?.userAgent||''
  if(/Android/i.test(ua))return 'android'
  if(/iPad|iPhone|iPod/i.test(ua)||(globalThis.navigator?.platform==='MacIntel'&&globalThis.navigator?.maxTouchPoints>1))return 'ios'
  if(/Linux/i.test(globalThis.navigator?.platform||'')&&(globalThis.navigator?.maxTouchPoints||0)>1)return 'android'
  return ''
}

export function canAddToHomeScreen(){
  const tg=tgRef||detectSdk()
  return Boolean(tg&&typeof tg.addToHomeScreen==='function')
}

export function addToHomeScreen(){
  const tg=tgRef||detectSdk()
  if(!tg||typeof tg.addToHomeScreen!=='function')return false
  try{tg.addToHomeScreen();return true}catch{return false}
}

export function checkHomeScreenStatus(){
  try{if(localStorage.getItem('hvoya-home-added:v1')==='1')return Promise.resolve('added')}catch{}
  const tg=tgRef||detectSdk()
  if(!tg||typeof tg.checkHomeScreenStatus!=='function')return Promise.resolve('unsupported')
  return new Promise(resolve=>{
    let settled=false
    const done=v=>{if(!settled){settled=true;resolve(v||'unknown')}}
    try{
      tg.checkHomeScreenStatus(status=>{
        if(status==='added'){try{localStorage.setItem('hvoya-home-added:v1','1')}catch{}}
        done(status||'unknown')
      })
      setTimeout(()=>done('unknown'),1200)
    }catch{done('unknown')}
  })
}

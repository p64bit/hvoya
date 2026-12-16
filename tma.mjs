// Telegram Mini App & Theme integration. Safely no-ops in ordinary browsers.
let initialized=false,active=false,backBound=false,tgRef=null,themeBound=false,mainBound=false,mainHandler=null
const THEME_KEY='hvoya-theme:v1'

function detect(){
  const tg=globalThis.Telegram?.WebApp
  if(!tg)return null
  const inApp=Boolean(tg.initData||(tg.platform&&tg.platform!=='unknown'))
  return inApp?tg:null
}

export function isTma(){
  if(initialized)return active
  return Boolean(detect())
}

export function tmaStartParam(){
  return detect()?.initDataUnsafe?.start_param||''
}

export function tmaUser(){
  const u=detect()?.initDataUnsafe?.user
  if(!u)return {name:'',username:'',id:null}
  const name=[u.first_name,u.last_name].filter(Boolean).join(' ').trim()
  return {name,username:u.username||'',id:u.id??null}
}

export function canRequestPhone(){
  const tg=tgRef||detect()
  return Boolean(tg&&typeof tg.requestContact==='function')
}

export function requestTelegramPhone(){
  const tg=tgRef||detect()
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
  const hf=tgRef?.HapticFeedback||detect()?.HapticFeedback
  if(!hf)return
  try{
    if(kind==='success'||kind==='error'||kind==='warning')hf.notificationOccurred?.(kind)
    else hf.impactOccurred?.(kind)
  }catch{}
}

export function syncBackButton(visible){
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

export function currentTheme(){
  const cur=document.documentElement?.dataset?.theme
  if(cur==='dark'||cur==='light')return cur
  const pref=savedTheme()
  if(pref)return pref
  const tgScheme=(tgRef||detect())?.colorScheme
  if(tgScheme==='dark'||tgScheme==='light')return tgScheme
  return 'light'
}

export function applyTheme(theme,persist=false){
  const next=theme==='dark'?'dark':'light'
  document.documentElement.dataset.theme=next
  if(persist){
    try{localStorage.setItem(THEME_KEY,next)}catch{}
  }
  const meta=document.querySelector('meta[name="theme-color"]')
  if(meta)meta.setAttribute('content',next==='dark'?'#0d1815':'#183e35')
  const tg=tgRef||detect()
  if(tg){
    try{
      tg.setHeaderColor?.(next==='dark'?'#0d1815':'#183e35')
      tg.setBackgroundColor?.(next==='dark'?'#0d1815':'#f7f8f4')
      tg.setBottomBarColor?.(next==='dark'?'#13221e':'#ffffff')
    }catch{}
  }
  return next
}

export function toggleTheme(){
  const next=applyTheme(currentTheme()==='dark'?'light':'dark',true)
  haptic('light')
  return next
}

export function initTheme(){
  applyTheme(currentTheme(),false)
  const tg=tgRef||detect()
  if(tg&&!themeBound){
    themeBound=true
    try{
      tg.onEvent?.('themeChanged',()=>{
        if(!savedTheme()&&(tg.colorScheme==='dark'||tg.colorScheme==='light')){
          applyTheme(tg.colorScheme,false)
        }
      })
    }catch{}
  }
  return currentTheme()
}

export function initTma({onBack}={}){
  if(initialized){initTheme();return active}
  initialized=true
  tgRef=detect()
  active=Boolean(tgRef)
  initTheme()
  if(!active)return false

  const root=document.documentElement
  root.classList.add('tma')
  if(tgRef.platform)root.dataset.tgPlatform=tgRef.platform

  const syncMetrics=()=>{
    if(tgRef.viewportStableHeight)root.style.setProperty('--tma-vh',tgRef.viewportStableHeight+'px')
    const top=(tgRef.safeAreaInset?.top||0)+(tgRef.contentSafeAreaInset?.top||0)
    const bottom=(tgRef.safeAreaInset?.bottom||0)+(tgRef.contentSafeAreaInset?.bottom||0)
    root.style.setProperty('--tma-top',top+'px')
    root.style.setProperty('--tma-bottom',bottom+'px')
  }

  try{
    tgRef.ready()
    tgRef.expand()
    applyTheme(currentTheme(),false)
    syncMetrics()
    tgRef.onEvent?.('viewportChanged',syncMetrics)
    tgRef.onEvent?.('safeAreaChanged',syncMetrics)
    tgRef.onEvent?.('contentSafeAreaChanged',syncMetrics)
    if(onBack&&tgRef.BackButton&&!backBound){
      backBound=true
      tgRef.BackButton.onClick(()=>onBack())
    }
  }catch{}

  return true
}

export function hideMainButton(){
  mainHandler=null
  const mb=(tgRef||detect())?.MainButton
  if(!mb)return
  try{mb.hideProgress?.();mb.hide?.()}catch{}
}

export function syncMainButton({text='',enabled=true,visible=true,progress=false,onClick=null}={}){
  if(!isTma())return false
  const mb=(tgRef||detect())?.MainButton
  if(!mb)return false
  if(!visible||!text){hideMainButton();return false}
  mainHandler=typeof onClick==='function'?onClick:null
  try{
    if(!mainBound&&typeof mb.onClick==='function'){
      mainBound=true
      mb.onClick(()=>{if(typeof mainHandler==='function')mainHandler()})
    }
    const dark=currentTheme()==='dark'
    mb.setParams?.({
      text,
      color:enabled?(dark?'#237f56':'#183e35'):(dark?'#263c35':'#a3b5ab'),
      text_color:'#ffffff',
      is_active:Boolean(enabled),
      is_visible:true
    })
    if(enabled)mb.enable?.();else mb.disable?.()
    if(progress)mb.showProgress?.(true);else mb.hideProgress?.()
    mb.show?.()
    return true
  }catch{return false}
}

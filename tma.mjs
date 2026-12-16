// Telegram Mini App integration. Safely no-ops in ordinary browsers.
let initialized=false,active=false,backBound=false,tgRef=null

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

export function initTma({onBack}={}){
  if(initialized)return active
  initialized=true
  tgRef=detect()
  active=Boolean(tgRef)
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
    tgRef.setHeaderColor?.('#183e35')
    tgRef.setBackgroundColor?.('#f7f8f4')
    tgRef.setBottomBarColor?.('#ffffff')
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

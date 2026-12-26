import { $, $$,esc,button as b,iconBtn,api,toast,copyText,dlg,show,close,titleBar,stepper,lineItems,receipt,when,shortDate,prettyPhone,stamp,formError,changeLabel,urlOf,mediaUrl,pageHref } from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateLabel,dayOf,dateOf,plusDay,weekDay,guests,hours,hhmm,rub,least,maxParty,roomOf,minimum,slots,quote,choices,weekend,activePromo,normalizePromo,buildIcs,buildIcsMulti,plural,androidCalendarIntent,encodeCalPayload,normalizeLoyalty,calcEarnedPoints,calcLoyaltyBalance,maxRedeemablePoints,yandexMapLinks} from './domain.mjs'
import {tmaUser,haptic,canRequestPhone,requestTelegramPhone,syncMainButton,hideMainButton,isTma,openExternalUrl} from './tma.mjs'

const cacheKey=()=>{
  const h=globalThis.__HVOYA_PRESET_HASH__
  return h&&h!=='default'?'hvoya-receipts:v1:'+h:'hvoya-receipts:v1'
}
const PROFILE_KEY='hvoya-profile:v1'
const PROFILE_LOGOUT_KEY='hvoya-profile-logout:v1'
let memProfile=null, memLoggedOut=false
const memReceiptsMap=new Map()
function isLoggedOut(){
  if(memLoggedOut)return true
  try{return localStorage.getItem(PROFILE_LOGOUT_KEY)==='1'}catch{return false}
}
export function loadProfile(){
  const tg=tmaUser()
  let saved=memProfile
  try{const raw=JSON.parse(localStorage.getItem(PROFILE_KEY)||'null');if(raw)saved=raw}catch{}
  if(saved&&typeof saved==='object'){
    return {
      mode:saved.mode==='telegram'?'telegram':'phone',
      name:saved.name||tg.name||'',
      phone:saved.phone||'',
      telegram:saved.telegram||(tg.username?'@'+tg.username:tg.id?'tg:'+tg.id:''),
      tgId:saved.tgId||tg.id||null,
      verified:Boolean(saved.verified)
    }
  }
  const hasTg=Boolean(tg.id||tg.username)&&!isLoggedOut()
  if(hasTg){
    return saveProfile({
      mode:'telegram',
      name:tg.name||tg.username||'Гость',
      phone:'',
      telegram:tg.username?'@'+tg.username:'tg:'+tg.id,
      tgId:tg.id||null,
      verified:true
    })
  }
  return {mode:'telegram',name:'',phone:'',telegram:'',tgId:null,verified:false}
}
export function saveProfile(p){
  const clean={
    mode:p.mode==='telegram'?'telegram':'phone',
    name:String(p.name||'').trim().slice(0,64),
    phone:String(p.phone||'').trim().slice(0,30),
    telegram:String(p.telegram||'').trim().slice(0,40),
    tgId:p.tgId??null,
    verified:Boolean(p.verified)
  }
  memProfile=clean
  memLoggedOut=false
  try{
    localStorage.setItem(PROFILE_KEY,JSON.stringify(clean))
    localStorage.removeItem(PROFILE_LOGOUT_KEY)
  }catch{}
  return clean
}
export function logoutProfile(){
  memProfile=null
  memLoggedOut=true
  try{
    localStorage.removeItem(PROFILE_KEY)
    localStorage.setItem(PROFILE_LOGOUT_KEY,'1')
  }catch{}
}
export function consumeTgAuthHash(){
  try{
    const rawHash=String(globalThis.location?.hash||'')
    const m=rawHash.match(/[#&]tgauth=([A-Za-z0-9_-]{12,1200})/i)
    if(!m)return null
    const b64=m[1].replace(/-/g,'+').replace(/_/g,'/')
    const pad=b64+'='.repeat((4-b64.length%4)%4)
    const bin=atob(pad)
    const bytes=new Uint8Array(bin.length)
    for(let k=0;k<bin.length;k++)bytes[k]=bin.charCodeAt(k)
    const obj=JSON.parse(new TextDecoder().decode(bytes))
    if(!obj||(!obj.u&&!obj.id))return null
    if(obj.ts&&Math.abs(Date.now()-Number(obj.ts))>86400000)return null
    const prev=loadProfile()
    const saved=saveProfile({
      mode:'telegram',
      name:String(obj.n||prev.name||'Гость').trim(),
      telegram:String(obj.u||(obj.id?'tg:'+obj.id:'')).trim(),
      tgId:obj.id??null,
      phone:prev.phone||'',
      verified:true
    })
    try{
      const cleaned=rawHash.replace(/(?:^#|&)tgauth=[A-Za-z0-9_-]+/i,'').replace(/^&/,'#')
      history.replaceState(null,'',location.pathname+location.search+(cleaned==='#'?'':cleaned))
    }catch{}
    return saved
  }catch{return null}
}
const initial=()=>{
  const p=loadProfile()
  return {contactMode:p.mode,name:p.name,phone:p.phone,telegram:p.telegram,note:'',consent:p.verified}
}
const NOTE_CHIPS=['Нужен травяной чай','Затопить пожарче','Будем с детьми','Запарка с эвкалиптом']
function formatPhoneLive(raw){
  let d=String(raw||'').replace(/\D/g,'')
  if(!d)return ''
  if(d[0]==='8')d='7'+d.slice(1)
  else if(d[0]!=='7')d='7'+d
  d=d.slice(0,11)
  let out='+7'
  if(d.length>1)out+=' ('+d.slice(1,4)
  if(d.length>=4)out+=')'
  if(d.length>4)out+=' '+d.slice(4,7)
  if(d.length>7)out+='-'+d.slice(7,9)
  if(d.length>9)out+='-'+d.slice(9,11)
  return out
}
const stored=()=>{
  const k=cacheKey()
  let ls=[]
  try{ls=JSON.parse(localStorage.getItem(k)||'[]').filter(x=>typeof x==='string'&&x.length===36)}catch{}
  return [...new Set([...(memReceiptsMap.get(k)||[]),...ls])].slice(0,50)
}
const keep=key=>{
  const k=cacheKey()
  const next=[key,...stored().filter(x=>x!==key)].slice(0,50)
  memReceiptsMap.set(k,next)
  try{localStorage.setItem(k,JSON.stringify(next));return true}catch{return true}
}
export const receiptCount=()=>stored().length
const row=(k,v)=>`<div class="row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`
const dayTitle=(d,today)=>dateLabel(d)+' · '+when(d,today)
const summary=(c,r)=>`<div class="rates">
${row('Будни до '+hhmm(c.evening*60),rub(r.weekday)+'/ч')}
${row('Будни после '+hhmm(c.evening*60),rub(r.eveningRate)+'/ч')}
${row('Выходные и праздники',rub(r.weekend)+'/ч')}
${r.extraGuest&&r.capacity>r.included?row('Сверх '+r.included+' гостей','+'+rub(r.extraGuest)+'/чел.') :''}</div>`
export function createBooking(ctx){
  const asset=id=>mediaUrl(id,ctx.data()?.version)
  let q, ticket, view, draft=initial(), key, lastBooking, lastBookings=[], fromChat=false, origin, previousSearch=null,requestInProgress=false,searchFilter='all'
  let detailSwipeLock=0
  function details(room,photoIdx=0){
    hideMainButton()
    const c=ctx.data().config,r=roomOf(c,room)
    const gal=(Array.isArray(r.gallery)&&r.gallery.length?r.gallery:[r.photo])
    const idx=((photoIdx%gal.length)+gal.length)%gal.length
    const image=gal[idx]
    const hasClip=idx===0&&['steam','forest','large'].includes(image)&&c.rooms?.[0]?.tour!==false&&!globalThis.__HVOYA_PHOTO__?.(image)&&!ctx.data()?.customCovers?.includes(image)&&!matchMedia('(prefers-reduced-motion: reduce)').matches
    const clipSrc=hasClip?urlOf('assets/'+image+'.mp4')+(ctx.data()?.version?'?v='+ctx.data().version:''):''
    const hotEx=c.extras.find(e=>e.id==='hot')
    show(`<div class="detailHero"><button type="button" class="heroZoomBtn" data-act="zoomPhoto" data-value="${esc(asset(image))}" aria-label="Увеличить фото ${esc(r.name)}">${hasClip?`<video autoplay muted loop playsinline poster="${asset(image)}" src="${clipSrc}"></video>`:`<img src="${asset(image)}" alt="${esc(r.name)}">`}<span class="zoomBadge">${i('expand',16)}</span></button>${iconBtn('close','close','Закрыть')}${gal.length>1?`<button type="button" class="detailNav prev" data-act="detailPhoto" data-room="${esc(r.id)}" data-idx="${(idx-1+gal.length)%gal.length}" aria-label="Предыдущее фото">${i('left',16)}</button><button type="button" class="detailNav next" data-act="detailPhoto" data-room="${esc(r.id)}" data-idx="${(idx+1)%gal.length}" aria-label="Следующее фото">${i('right',16)}</button><span class="detailCount">${idx+1} / ${gal.length}</span>`:''}</div>
    ${gal.length>1?`<div class="detailThumbs" role="tablist" aria-label="Фотографии бани">${gal.map((sl,k)=>`<button type="button" class="${k===idx?'on':''}" data-act="detailPhoto" data-room="${esc(r.id)}" data-idx="${k}" aria-label="Фото ${k+1}" aria-selected="${k===idx}"><img src="${asset(sl)}" alt=""></button>`).join('')}</div>`:''}
    <div class="pad flow"><h2 id="modal-title">${esc(r.name)}</h2>
      <p>${esc(r.description)}</p><p class="sub">До ${r.capacity} чел. · В будни от ${r.min} ч, в выходные от ${r.weekMin} ч</p>
      <div class="features">${r.features.map(f=>`<span>${i('check',16)} ${esc(f)}</span>`).join('')}</div>
      ${summary(c,r)}
      ${r.allowsHot&&hotEx?`<p class="sub">${esc(hotEx.title)} можно добавить при записи за ${rub(hotEx.price)} на весь сеанс.</p>`:''}
    </div>
    <div class="footbar">${b('inDetail','Выбрать время '+i('arrow',19),'solid wide',`data-room="${r.id}"`)}</div>`,'details')
    if(gal.length>1){
      const hero=$('.detailHero',dlg)
      if(hero){
        let sx=0, sy=0, tr=false
        const st=(x,y)=>{sx=x;sy=y;tr=true}
        const fn=(x,y)=>{
          if(!tr)return
          tr=false
          const dx=x-sx, dy=y-sy
          if(Math.abs(dx)>=38&&Math.abs(dx)>Math.abs(dy)*1.2){
            detailSwipeLock=Date.now()+420
            haptic('light')
            details(r.id,idx+(dx<0?1:-1))
          }
        }
        hero.addEventListener('touchstart',e=>{if(e.target?.closest?.('.detailNav,.round'))return;if(e.touches.length===1)st(e.touches[0].clientX,e.touches[0].clientY)},{passive:true})
        hero.addEventListener('touchend',e=>{if(e.changedTouches.length)fn(e.changedTouches[0].clientX,e.changedTouches[0].clientY)},{passive:true})
        hero.addEventListener('pointerdown',e=>{if(e.target?.closest?.('.detailNav,.round'))return;if(e.pointerType==='mouse'&&e.button===0)st(e.clientX,e.clientY)})
        hero.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')fn(e.clientX,e.clientY)})
      }
    }
  }
  function params(s){
    const t=dateOf(ctx.data().now)
    return `<div class="paramGrid">${[['date',i('calendar',19),shortDate(s.date)+', '+dateLabel(s.date,{weekday:'short'})],['people',i('guests',19),guests(s.people)],['duration',i('clock',19),hours(s.duration)]].map(([key,ico,value])=>b('param',ico+'<span>'+value+'</span>','',`data-key="${key}"`)).join('')}</div>`
  }
  function strip(s){
    const {now,config:c}=ctx.data(),today=dateOf(now),max=plusDay(today,c.horizon)
    let first=plusDay(s.date,-2)
    if(first<today)first=today
    if(plusDay(first,5)>max)first=plusDay(max,-5)
    if(first<today)first=today
    return `<div class="dateStrip">${Array.from({length:Math.min(6,c.horizon+1)},(_,k)=>{
      const d=plusDay(first,k), closed=c.closedDays.includes(weekDay(d))
      let st=''
      if(!closed){
        const rList=s.room?[roomOf(c,s.room)].filter(Boolean):c.rooms.filter(r=>r.enabled&&r.capacity>=s.people)
        let n=0
        for(const r of rList){
          const dur=Math.max(s.duration||r.min,minimum(c,r,d))
          n+=free({...s,date:d,room:r.id,duration:dur}).length
        }
        st=n===0?'busy':n<=Math.max(8,rList.length*6)?'few':'free'
      }
      return b('selectDate',`<span>${d===today?'Сег.':dateLabel(d,{weekday:'short'})}</span><b>${Number(d.slice(-2))}</b>${st?`<i class="stripDot ${st}" aria-hidden="true"></i>`:''}`,(s.date===d?'on ':'')+(st?'st-'+st:''),`data-value="${d}" aria-label="${dateLabel(d)}" ${closed?'disabled':''}`)
    }).join('')}${iconBtn('param','calendar','Весь календарь','','data-key="date"')}</div>`
  }
  function free(options){
    const {config:c,busy,now}=ctx.data()
    try{return slots(c,busy,options,now)}catch{return []}
  }
  function nextUseful(options,r){
    const {config:c,now}=ctx.data()
    const max=plusDay(dateOf(now),c.horizon)
    for(let n=1;n<=c.horizon;n++){
      const d=plusDay(options.date,n)
      if(d>max)break
      const choice={...options,date:d,duration:Math.max(options.duration,minimum(c,r,d))}
      if(free(choice).length)return d
    }
    return ''
  }
  function drawSearch(){
    hideMainButton()
    view='search'
    const {config:c,busy,now}=ctx.data()
    const rows=c.rooms.filter(r=>r.enabled&&q.people<=r.capacity&&(searchFilter==='hot'?r.allowsHot:searchFilter==='small'?r.capacity<=4:true)).map(r=>{
      const min=minimum(c,r,q.date)
      const opts={...q,room:r.id,duration:Math.max(q.duration,min)}
      const list=free(opts)
      const costs=list.map(start=>quote(c,{...opts,start}).total)
      const next=list.length?'':nextUseful(opts,r)
      return `<section class="searchResult">
        <div class="resultTop">
          <img src="${asset(r.photo)}" alt=""><div><h3>${esc(r.name)}</h3><span class="sub">${hours(opts.duration)} · до ${r.capacity} чел.</span></div>
          <strong>${list.length?(Math.max(...costs)!==Math.min(...costs)?'от ':'')+rub(Math.min(...costs)):''}</strong>
        </div>
        ${min>q.duration?`<p class="sub">В этот день аренда от ${min} ч. Показываем свободное время на ${min} ч.</p>`:''}
        ${list.length?timeRow(list,r.id,opts):`<p class="sub">На эту дату нет подходящих сеансов.</p>${next?b('selectDate','Свободно '+dateLabel(next)+' '+i('arrow',17),'textLink',`data-value="${next}"`):''}`}
      </section>`
    }).join('')
    show(titleBar('Свободное время')+`<div class="pad flow">${params(q)}${strip(q)}${searchFilter!=='all'?`<div class="row"><span class="sub">${searchFilter==='hot'?'Бани с чаном. Чан оплачивается отдельно.':'Бани до 4 гостей'}</span>${b('unfilter','Показать все','textLink')}</div>`:''}${rows||'<p>Для такого числа гостей нет подходящих бань.</p>'}<p class="dim">Все цены за выбранную длительность. Время местное, ${esc(city(c.timezone))}.</p></div>`,'booking searchDialog')
  }
  async function search(s,filter='all'){
    await ctx.refresh()
    searchFilter=filter
    q={...s};if(q.date<dateOf(ctx.data().now))q.date=dateOf(ctx.data().now)
    previousSearch=null;drawSearch()
  }
  const city=zone=>({'Europe/Moscow':'Москва','Europe/Kaliningrad':'Калининград','Europe/Samara':'Самара','Asia/Yekaterinburg':'Екатеринбург','Asia/Omsk':'Омск','Asia/Novosibirsk':'Новосибирск','Asia/Krasnoyarsk':'Красноярск','Asia/Irkutsk':'Иркутск','Asia/Yakutsk':'Якутск','Asia/Vladivostok':'Владивосток','Asia/Magadan':'Магадан','Asia/Kamchatka':'Камчатка'}[zone]||zone)
  function timeRow(list,room,s){
    const c=ctx.data().config, r=roomOf(c,room), isWknd=weekend(c,s.date), evMin=c.evening*60
    const renderBtn=start=>{
      const isStart=view==='form'&&s.start!=null&&start===s.start
      const inRange=view==='form'&&s.start!=null&&start>s.start&&start<s.start+s.duration*60
      const cls=isStart?'on':inRange?'inRange':''
      return b('time',hhmm(start),cls,`data-value="${start}" data-room="${room}" aria-pressed="${isStart||inRange}" title="${rub(quote(c,{...s,start}).total)}"`)
    }
    const groups=[
      {key:'morning',label:'Утро',rate:isWknd?r.weekend:r.weekday,items:list.filter(m=>m<720&&m<evMin)},
      {key:'day',label:'День',rate:isWknd?r.weekend:r.weekday,items:list.filter(m=>m>=720&&m<evMin)},
      {key:'evening',label:'Вечер',rate:isWknd?r.weekend:r.eveningRate,evening:!isWknd&&r.eveningRate>r.weekday,items:list.filter(m=>m>=evMin)}
    ].filter(g=>g.items.length)
    if(groups.length<=1){
      const g=groups[0]
      return g?`<div class="slotGroups"><div class="slotGroup"><div class="slotGroupHead"><span>${g.label}</span><small class="${g.evening?'evRate':''}">${rub(g.rate)}/ч${isWknd?' · выходной':''}</small></div><div class="slots">${g.items.map(renderBtn).join('')}</div></div></div>`:''
    }
    return `<div class="slotGroups">${groups.map(g=>`<div class="slotGroup"><div class="slotGroupHead"><span>${g.label}</span><small class="${g.evening?'evRate':''}">${rub(g.rate)}/ч${isWknd?' · выходной':''}</small></div><div class="slots">${g.items.map(renderBtn).join('')}</div></div>`).join('')}</div>`
  }
  async function start(room,options={},source='card'){
    const {config:c}=await ctx.refresh()
    const r=roomOf(c,room)
    if(!r?.enabled){close();throw new Error('Владелец закрыл запись на эту баню')}
    origin=source
    fromChat=source==='assistant'
    draft=initial();key=crypto.randomUUID()
    previousSearch=source==='search'?{...q}:null
    q={...ctx.defaults(),extras:{},...options,room}
    let message=''
    if(q.date<dateOf(ctx.data().now)||q.date>plusDay(dateOf(ctx.data().now),c.horizon)){
      q.date=dateOf(ctx.data().now)
      delete q.start
      message='Данные изменились. Проверьте дату и выберите время заново.'
    }
    if(q.extras.hot&&!r.allowsHot){delete q.extras.hot;delete q.start;message='Чан больше не доступен для этой бани. Уточните условия.'}
    if(q.promo&&!activePromo(c,q.promo)){delete q.promo}
    if(q.duration>c.close-c.open){q.duration=c.close-c.open;delete q.start;message='Изменились часы работы. Проверьте длительность.'}
    if(q.total!==undefined&&q.start!=null&&q.total!==quote(c,q).total){
      delete q.start;message='Цена изменилась. Выберите время по новому тарифу.'
    }
    if(q.people>r.capacity){
      const requested=q.people
      return show(titleBar('Вместимость бани')+`<div class="pad flow"><p>Баня «${esc(r.name)}» вмещает до ${r.capacity} чел. Для компании из ${requested} чел. можно подобрать другую баню.</p>${b('suitable','Найти баню на '+requested+' чел.','solid')}${b('smaller','Изменить число гостей','outline')}</div>`)
    }
    if(q.duration<minimum(c,r,q.date)){
      delete q.start
      q.duration=minimum(c,r,q.date)
      message='На этот день минимальная длительность '+hours(q.duration)+'.'
    }
    drawForm(message)
  }
  function drawForm(msg='',preserve=false){
    view='form'
    const scroll=preserve?dlg.scrollTop:0
    const focused=preserve?document.activeElement?.dataset:null
    const restore=focused?Object.fromEntries(Object.entries(focused)):null
    const {config:c,now}=ctx.data()
    const r=roomOf(c,q.room)
    const min=minimum(c,r,q.date)
    q.duration=Math.max(min,q.duration)
    const list=free(q)
    if(q.start!=null&&!list.includes(q.start)){delete q.start;msg='Это время уже недоступно. Проверьте дату и выберите другой сеанс.'}
    const next=list.length?'':nextUseful(q,r)
    const bill=q.start!=null?quote(c,q):null
    const low=list.length?Math.min(...list.map(start=>quote(c,{...q,start}).total)):0
    const ex=c.extras.filter(e=>e.id!=='hot'||r.allowsHot).map(e=>{
      const cnt=q.extras[e.id]||0
      return `<div class="addon">
        ${i(e.id,23)}<div><strong>${esc(e.title)}</strong><small>${rub(e.price)}${e.id==='hot'?' · за сеанс':''}</small></div>
        ${e.max===1?`<button role="switch" aria-label="${esc(e.title)}" aria-checked="${!!cnt}" data-act="extra" data-id="${e.id}" class="toggle"><span></span></button>`:stepper(e.id,cnt,0,e.max,esc(e.title))}
      </div>`
    }).join('')
    const canGoBack=previousSearch||origin==='details'||fromChat
    show(titleBar(r.name,canGoBack?'formBack':'')+`<div class="pad flow">
      ${params(q)}${strip(q)}
      <div class="row sectionText"><strong>Начало сеанса</strong><span>${dateLabel(q.date)}</span></div>
      ${msg?`<div class="note warning" role="alert">${esc(msg)}</div>`:''}
      ${list.length?timeRow(list,r.id,q):`<div class="note">На ${dateLabel(q.date)} такого времени нет. ${next?b('selectDate','Выбрать '+dateLabel(next)+' '+i('arrow',16),'textLink',`data-value="${next}"`):'Измените дату или длительность.'}</div>`}
      <p class="sub">От ${min} ч · До ${r.capacity} чел.${r.included<r.capacity&&r.extraGuest?' · Сверх '+r.included+' гостей по '+rub(r.extraGuest)+' за визит':''}</p>
      <div><h4 class="sectionText">Дополнительно</h4>${ex}</div>
      ${q.extras.hot?`<p class="sub">На прогрев чана нужно ${Math.max(c.lead,c.hotLead)} мин. Расписание это учитывает.</p>`:''}
      ${c.promo?.enabled&&c.promo.code?`<div class="promoBox">${q.promo&&activePromo(c,q.promo)
        ?`<div class="promoApplied"><span>${i('spark',16)} Промокод <b>${esc(q.promo)}</b> (−${c.promo.percent}%) применён</span>${b('clearPromo','Убрать','textLink')}</div>`
        :`<div class="promoRow"><input id="promoInput" type="text" maxlength="24" placeholder="Промокод" value="${esc(q.promoInput||'')}"><button type="button" class="outline" data-act="applyPromo">Применить</button></div>
          <div class="promoHint"><span>${esc(c.promo.label||'Скидка '+c.promo.percent+'%')}</span>${b('quickPromo','Применить '+esc(c.promo.code)+' (−'+c.promo.percent+'%)','textLink',`data-value="${esc(c.promo.code)}"`)}</div>`
      }</div>`:''}
      ${bill?lineItems(bill.lines,bill.total):summary(c,r)}
      <p class="dim">До подтверждения время остаётся доступным другим гостям.</p>
    </div><div class="footbar">
      <div><span class="dim">${bill?hhmm(q.start)+'–'+hhmm(q.start+60*q.duration):hours(q.duration)}${bill&&q.people>=2?' · ≈ '+rub(Math.round(bill.total/q.people))+'/чел.':''}</span>
      <b class="perPerson">${bill?rub(bill.total):low?'от '+rub(low):'Нет мест'}</b></div>
      ${b('checkout','Продолжить '+i('arrow',18),'solid',bill?'':'disabled')}
    </div>`,'booking')
    if(preserve){
      dlg.scrollTop=scroll
      if(restore?.act)$$('button:not(:disabled)',dlg).find(btn=>Object.entries(restore).every(([k,v])=>btn.dataset[k]===v))?.focus({preventScroll:true})
      if(msg)$('[role=alert]',dlg)?.scrollIntoView({block:'nearest'})
    }
    syncMainButton({
      text:bill?'Продолжить · '+rub(bill.total):'Выберите время начала',
      enabled:Boolean(bill),
      visible:true,
      onClick:()=>{if(bill)checkout()}
    })
  }
  let cachedMyEntries=null
  async function loadMyEntries(){
    const keys=stored()
    if(!keys.length){cachedMyEntries=[];return []}
    try{const {entries}=await api('my',{keys});cachedMyEntries=entries||[];return cachedMyEntries}
    catch{return cachedMyEntries||[]}
  }
  function statusMeta(x,now,demo){
    if(x.cancelled)return {cls:'cancel',lbl:'Отменена'}
    if(x.end<=now)return {cls:'past',lbl:'Прошла'}
    if(x.status==='pending')return {cls:'pending',lbl:'Ожидает звонка'}
    return {cls:'confirmed',lbl:demo?'Подтверждена (демо)':'Подтверждена'}
  }
  async function openAuth(defaultMode){
    hideMainButton()
    const prof=loadProfile(), tg=tmaUser(), {config:c,now,demo}=ctx.data()
    let mode=defaultMode||prof.mode||(tg.id?'telegram':'phone')
    let codeSent=false
    const myList=(await loadMyEntries()).slice().sort((a,b)=>b.from-a.from)
    const loy=calcLoyaltyBalance(c,myList,prof.verified)
    const draw=()=>{
      const hasTgSession=Boolean(tg.id||tg.username)
      const tgVal=prof.telegram||(tg.username?'@'+tg.username:tg.id?'tg:'+tg.id:'')
      const r=loy.rules
      const rulesParts=[
        `${r.percent}% с визита`,
        `списание до ${r.maxRedeemPercent}%`,
        r.earnOnExtras?'с допами':'только за баню',
        r.earnOnPromo?'с промокодом':'без промокода',
        r.earnOnWeekend?'вкл. выходные':'только будни'
      ]
      if(r.minOrder>0)rulesParts.push(`от ${rub(r.minOrder)}`)
      const loyHtml=loy.enabled?`<section class="loyaltyCard" aria-label="Бонусные баллы">
        <div class="loyTop">
          <div><span class="dim">Ваши баллы · 1 балл = 1 ₽</span><strong class="loyBal">${loy.balance.toLocaleString('ru-RU')} ${plural(loy.balance,'балл','балла','баллов')}</strong></div>
          ${loy.pendingEarn?`<span class="loyPend">+${loy.pendingEarn} после подтверждения</span>`:''}
        </div>
        <div class="loyaltyRules">${rulesParts.map(t=>`<span>${esc(t)}</span>`).join('')}</div>
      </section>`:''
      const histHtml=myList.length?`<section class="profHistory">
        <div class="row"><strong>История записей (${myList.length})</strong>${b('mine','Все детали','textLink')}</div>
        <div class="profHistList">${myList.slice(0,5).map(x=>{
          const st=statusMeta(x,now,demo)
          const ptsAdd=x.cancelled?0:(x.status==='pending'?calcEarnedPoints(c,x,{ignoreStatus:true}):(Number.isFinite(x.pointsEarned)?x.pointsEarned:calcEarnedPoints(c,x)))
          const ptsTag=x.cancelled?'':(x.pointsUsed?`−${x.pointsUsed} б.`:ptsAdd?`+${ptsAdd} б.${x.status==='pending'?'*':''}`:'')
          return `<div class="profHistRow">
            <div><b>${esc(x.roomName)}</b><small>${shortDate(x.date)} · ${hhmm(x.from-dayOf(x.date))}–${hhmm(x.end-dayOf(x.date))}</small></div>
            <div class="profHistRight"><span class="statusTag sm ${st.cls}">${st.lbl}</span><small>${rub(x.total)}${ptsTag?' · <em>'+ptsTag+'</em>':''}</small></div>
          </div>`
        }).join('')}</div>
      </section>`:`<p class="dim">После первой записи здесь появятся ваши прошлые брони и начисленные баллы.</p>`
      show(titleBar('Профиль')+`<div class="pad flow">
        ${loyHtml}
        ${histHtml}
        <form id="authForm" class="flow profAuthBox" novalidate>
          <div class="authTabs" role="tablist" aria-label="Способ входа">
            <button type="button" data-authmode="telegram" class="${mode==='telegram'?'on':''}" role="tab" aria-selected="${mode==='telegram'}">Через Telegram</button>
            <button type="button" data-authmode="phone" class="${mode==='phone'?'on':''}" role="tab" aria-selected="${mode==='phone'}">По телефону</button>
          </div>
          ${mode==='telegram'?`
            <div class="tgAuthCard">
              ${prof.verified&&prof.mode==='telegram'
                ?`<div class="tgAuthBadge"><strong>Профиль Telegram запомнен</strong><span>${esc(prof.name)}${prof.telegram?' · '+esc(prof.telegram):''}</span></div>`
                :`<p class="sub">${hasTgSession?'Нажмите кнопку ниже · профиль из Telegram сохранится и запомнится в 1 касание.':'Нажмите кнопку ниже: откроется бот <b>@'+esc(ctx.data()?.tgBot||'hvoya_banya_bot')+'</b>, нажмите <b>Старт</b> · и вы сразу войдёте в профиль.'}</p>
                  <button type="button" id="tgBotAuthBtn" class="solid wide tgAuthBtn">${i('send',17)}<span>${hasTgSession?'Войти через Telegram в 1 касание':'Зарегистрироваться через Telegram'}</span></button>
                  <div id="tgAuthWait" class="tgWaitBox" hidden></div>`}
            </div>
            <details class="tgManualFold" ${prof.verified?'open':''}>
              <summary>${prof.verified?'Редактировать данные профиля':'Или ввести имя и @username вручную'}</summary>
              <div class="flow" style="margin-top:10px">
                <label class="field">Как вас зовут<input name="name" placeholder="Имя" maxlength="64" required value="${esc(prof.name||tg.name||'')}"></label>
                <label class="field">Telegram @username<input name="telegram" placeholder="@username" maxlength="40" required value="${esc(tgVal)}"></label>
                <label class="field">Телефон <em>По желанию</em><input name="phone" type="tel" inputmode="tel" placeholder="+7 (___) ___-__-__" maxlength="30" value="${esc(prof.phone)}">${canRequestPhone()?b('tgPhoneAuth',i('phone',15)+'Подставить номер из Telegram','textLink tgPhoneBtn'):''}</label>
                <p class="error" role="alert"></p>
                <button type="submit" class="outline wide">Сохранить профиль Telegram</button>
              </div>
            </details>
          `:`
            <p class="sub">Сохраните имя и номер телефона, чтобы записываться в 1 касание и копить баллы.</p>
            <label class="field">Как вас зовут<input name="name" placeholder="Имя" maxlength="64" required value="${esc(prof.name||'')}"></label>
            <label class="field">Номер телефона<input name="phone" type="tel" inputmode="tel" placeholder="+7 (___) ___-__-__" maxlength="30" required value="${esc(prof.phone)}"></label>
            ${codeSent?`<label class="field">Код подтверждения <em>${demo?'Демо-код: 4821':'Из SMS'}</em><input name="smsCode" inputmode="numeric" maxlength="6" placeholder="4821" value="${demo?'4821':''}"></label>`:''}
            <p class="error" role="alert"></p>
            <button type="submit" class="solid wide">${codeSent?'Подтвердить и сохранить':'Получить код и войти'}</button>
          `}
          ${prof.verified?`<button type="button" id="logoutProfile" class="textLink">Выйти из профиля</button>`:''}
        </form>
      </div>`,'smallDialog')
      const f=$('#authForm',dlg)
      for(const tb of $$('[data-authmode]',f))tb.onclick=()=>{haptic('light');mode=tb.dataset.authmode;codeSent=false;draw()}
      const ph=f.elements.namedItem('phone')
      if(ph)ph.addEventListener('input',ev=>{if(ev.inputType?.startsWith('delete'))return;const fm=formatPhoneLive(ph.value);if(fm&&fm!==ph.value)ph.value=fm})
      const tgBtn=$('[data-act="tgPhoneAuth"]',f)
      if(tgBtn)tgBtn.onclick=async()=>{
        const got=await requestTelegramPhone()
        if(got&&ph){ph.value=formatPhoneLive(got)||got;toast('Номер получен из Telegram')}
      }
      let tgPollTimer=null
      const stopTgPoll=()=>{if(tgPollTimer){clearInterval(tgPollTimer);tgPollTimer=null}}
      dlg.addEventListener('close',stopTgPoll,{once:true})
      const tgBotBtn=$('#tgBotAuthBtn',f)
      if(tgBotBtn)tgBotBtn.onclick=async()=>{
        haptic('light')
        if(hasTgSession){
          const saved=saveProfile({
            mode:'telegram',
            name:tg.name||tg.username||'Гость',
            telegram:tg.username?'@'+tg.username:'tg:'+tg.id,
            tgId:tg.id||null,
            phone:prof.phone||'',
            verified:true
          })
          haptic('success');close();ctx.refresh?.();toast('Профиль Telegram запомнен: '+saved.name)
          return
        }
        changeLabel(tgBotBtn,'Открываем Telegram…')
        try{
          const st=await api('auth/tg/start',{})
          const botUrl=st.botUrl||('https://t.me/'+(ctx.data()?.tgBot||'hvoya_banya_bot')+'?start=auth_'+st.token)
          openExternalUrl(botUrl)
          const waitBox=$('#tgAuthWait',f)
          if(waitBox){
            waitBox.hidden=false
            waitBox.innerHTML=`<strong>Ожидаем нажатия «Старт» в @${esc(st.botUsername||'hvoya_banya_bot')}…</strong><span>После нажатия «Старт» в боте вы вернётесь сюда уже в своём профиле, и он запомнится автоматически.</span><a class="outline wide" href="${esc(botUrl)}" target="_blank" rel="noopener noreferrer">${i('ext',15)} Открыть бота ещё раз</a>`
          }
          if(st.mode==='poll'&&st.token){
            stopTgPoll()
            let tries=0
            tgPollTimer=setInterval(async()=>{
              if(!dlg.open||++tries>200){stopTgPoll();return}
              try{
                const res=await api('auth/tg/status?token='+encodeURIComponent(st.token))
                if(res.status==='ready'&&res.profile){
                  stopTgPoll()
                  const saved=saveProfile({...res.profile,phone:prof.phone||res.profile.phone||'',verified:true})
                  haptic('success');close();ctx.refresh?.();toast('Вы вошли через Telegram: '+saved.name)
                }else if(res.status==='expired'){
                  stopTgPoll()
                }
              }catch{}
            },1500)
          }
        }catch(err){
          formError(f,err.message)
        }finally{if(tgBotBtn.isConnected)changeLabel(tgBotBtn)}
      }
      const lo=$('#logoutProfile',f)
      if(lo)lo.onclick=()=>{stopTgPoll();logoutProfile();close();ctx.refresh?.();toast('Вы вышли из профиля')}
      if(codeSent){
        const sc=f.elements.namedItem('smsCode')
        if(sc){sc.focus({preventScroll:true});sc.select?.()}
      }
      let submitting=false
      f.onsubmit=ev=>{
        ev.preventDefault()
        if(submitting)return
        const fd=new FormData(f), name=String(fd.get('name')||'').trim()
        if(!name)return formError(f,'Укажите имя')
        if(mode==='telegram'){
          let tgh=String(fd.get('telegram')||'').trim()
          if(!tgh)return formError(f,'Укажите @username в Telegram')
          if(!/^tg:\d{5,15}$/i.test(tgh)&&!tgh.startsWith('@'))tgh='@'+tgh.replace(/^https?:\/\/t\.me\//i,'')
          if(!/^tg:\d{5,15}$/i.test(tgh)&&!/^@[a-zA-Z0-9_]{3,32}$/.test(tgh))return formError(f,'Проверьте @username (латиница, от 3 знаков)')
          submitting=true
          saveProfile({mode:'telegram',name,telegram:tgh,phone:String(fd.get('phone')||'').trim(),verified:true})
          haptic('success');close();ctx.refresh?.();toast('Вход через Telegram выполнен')
          return
        }
        const phone=String(fd.get('phone')||'').trim()
        if(!/^(?:7|8)?\d{10}$/.test(phone.replace(/[()\s+-]/g,'')))return formError(f,'Проверьте номер: +7 (000) 000-00-00')
        if(!codeSent){codeSent=true;prof.name=name;prof.phone=phone;haptic('light');draw();toast(demo?'Тестовый код: 4821':'Код отправлен');return}
        const code=String(fd.get('smsCode')||'').trim()
        if(code.length<4)return formError(f,'Введите 4-значный код подтверждения')
        submitting=true
        saveProfile({mode:'phone',name,phone,telegram:prof.telegram,verified:true})
        haptic('success');close();ctx.refresh?.();toast('Телефон подтверждён')
      }
    }
    draw()
  }

  function checkout(){
    const {config:c,demo}=ctx.data(),r=roomOf(c,q.room)
    const prof=loadProfile()
    const loyState=calcLoyaltyBalance(c,cachedMyEntries||[],prof.verified)
    const rawList=Array.isArray(q.blocks)&&q.blocks.length?q.blocks:[{date:q.date,start:q.start,duration:q.duration}]
    const blockList=rawList.map(blk=>({...blk,date:blk.date||q.date})).sort((a,b)=>(dayOf(a.date)+a.start)-(dayOf(b.date)+b.start))
    const multi=blockList.length>1
    const uniqueDays=new Set(blockList.map(b=>b.date)).size
    const firstBaseBill=quote(c,{...q,date:blockList[0].date,start:blockList[0].start,duration:blockList[0].duration,pointsUsed:0})
    const maxPts=maxRedeemablePoints(c,firstBaseBill.total,loyState.balance)
    const appliedPts=q.usePoints&&maxPts>0?maxPts:0
    const subBills=blockList.map((blk,idx)=>{
      const bDay=dayOf(blk.date)
      const bq={...q,date:blk.date,start:blk.start,duration:blk.duration,extras:idx===0?q.extras:{},pointsUsed:idx===0?appliedPts:0}
      const b=quote(c,bq)
      return {...blk,from:bDay+blk.start,end:bDay+blk.start+blk.duration*60,bq,bill:b}
    })
    const estEarn=subBills.reduce((s,sb)=>s+calcEarnedPoints(c,{date:sb.date,total:sb.bill.total,extras:sb.bq.extras,promo:q.promo||'',status:'confirmed'},{ignoreStatus:true}),0)
    const hasStitch=subBills.some((sb,idx)=>subBills[idx+1]&&sb.end===subBills[idx+1].from)
    const bill=multi?{
      lines:subBills.flatMap((sb,idx)=>[{name:`${uniqueDays>1?shortDate(sb.date)+' · ':'Сеанс '+(idx+1)+' · '}${hhmm(sb.start)}–${hhmm(sb.start+sb.duration*60)}`,amount:sb.bill.total,isHead:true}]),
      total:subBills.reduce((s,sb)=>s+sb.bill.total,0)
    }:subBills[0].bill
    const totalHours=blockList.reduce((s,b)=>s+b.duration,0)
    const from=subBills[0].from
    ticket={...q,date:subBills[0].date,from,end:subBills[0].end,roomName:r.name,blocks:subBills,totalHours,...bill}
    const receiptHtml=multi
      ?`<div class="receipt"><h3>${esc(r.name)}${uniqueDays>1?` · ${uniqueDays} ${plural(uniqueDays,'день','дня','дней')}`:''}</h3>${subBills.map((sb,idx)=>`<div>${i('calendar',18)} ${uniqueDays>1?'':`Сеанс ${idx+1}: `}${stamp(sb.date,sb.from,sb.end)} (${hours(sb.duration)})</div>`).join('')}<div>${i('guests',18)} ${guests(q.people)} · всего ${hours(totalHours)}${hasStitch?' · стыковка без перерыва':''}</div></div>`
      :receipt(ticket)
    view='checkout'
    const tg=tmaUser()
    const cm=draft.contactMode||'phone'
    const tgDisplay=draft.telegram||(tg.username?'@'+tg.username:tg.id?'tg:'+tg.id:'')
    show(titleBar('Подтвердите бронь','toForm')+`<form id="userForm" autocomplete="on" novalidate>
      <div class="pad flow">
        ${receiptHtml}
        ${demo?`<div class="note"><strong>Демо-заявка</strong><br>Появится в тестовом расписании со статусом «Ожидает звонка». ${b('fake','Заполнить тест','textLink')}</div>`:''}
        <div class="authTabs" role="tablist" aria-label="Способ связи для записи">
          <button type="button" data-act="contactMode" data-value="telegram" class="${cm==='telegram'?'on':''}" role="tab" aria-selected="${cm==='telegram'}">Через Telegram</button>
          <button type="button" data-act="contactMode" data-value="phone" class="${cm==='phone'?'on':''}" role="tab" aria-selected="${cm==='phone'}">По телефону</button>
        </div>
        <label class="field">Как вас зовут<input name="name" autocomplete="given-name" placeholder="Имя" maxlength="64" required value="${esc(draft.name)}"></label>
        ${cm==='telegram'
          ?`${!prof.verified?`<div class="tgCkBanner"><span>Быстрый вход без ручного ввода</span>${b('openTgAuthFromCheckout',i('send',14)+'Войти через Telegram','light')}</div>`:''}<label class="field">Telegram @username<input name="telegram" placeholder="@username" maxlength="40" required value="${esc(tgDisplay)}">${tg.id?`<span class="dim">Привязано к вашему Telegram${tg.username?' (@'+esc(tg.username)+')':''}</span>`:''}</label>
            <label class="field">Телефон <em>По желанию</em><input name="phone" type="tel" inputmode="tel" placeholder="+7 (___) ___-__-__" autocomplete="tel" maxlength="30" value="${esc(draft.phone)}">${canRequestPhone()?b('tgPhone',i('phone',16)+'Подставить номер из Telegram','textLink tgPhoneBtn'):''}</label>`
          :`<label class="field">Телефон<input name="phone" type="tel" inputmode="tel" placeholder="+7 (___) ___-__-__" autocomplete="tel" maxlength="30" required value="${esc(draft.phone)}">${canRequestPhone()?b('tgPhone',i('phone',16)+'Подставить номер из Telegram','textLink tgPhoneBtn'):''}</label>`
        }
        <label class="field">Пожелания <em>По желанию</em><textarea maxlength="300" name="note" rows="2" placeholder="Что подготовить к вашему приезду?">${esc(draft.note)}</textarea>
          <div class="noteChips" role="group" aria-label="Быстрые пожелания">${NOTE_CHIPS.map(t=>b('noteChip',esc(t),draft.note.includes(t)?'on':'',`data-value="${esc(t)}" aria-pressed="${draft.note.includes(t)}"`)).join('')}</div>
        </label>
        ${c.promo?.enabled&&c.promo.code?`<div class="promoBox">${q.promo&&activePromo(c,q.promo)
          ?`<div class="promoApplied"><span>${i('spark',15)} Промокод <b>${esc(q.promo)}</b> (−${c.promo.percent}%)</span>${b('clearPromo','Убрать','textLink')}</div>`
          :`<div class="promoRow"><input id="promoInput" type="text" maxlength="24" placeholder="Промокод" value="${esc(q.promoInput||'')}"><button type="button" class="outline" data-act="applyPromo">OK</button></div>
            <div class="promoHint"><span>${esc(c.promo.label||'Скидка '+c.promo.percent+'%')}</span>${b('quickPromo','Применить '+esc(c.promo.code),'textLink',`data-value="${esc(c.promo.code)}"`)}</div>`
        }</div>`:''}
        ${loyState.enabled&&maxPts>0?`<label class="loyRedeemBox"><input type="checkbox" data-act="togglePoints" ${q.usePoints?'checked':''}><span><strong>Списать ${maxPts} ${plural(maxPts,'балл','балла','баллов')} (−${rub(maxPts)})</strong><small>Доступно: ${loyState.balance} · до ${loyState.rules.maxRedeemPercent}% от чека</small></span></label>`:''}
        ${lineItems(bill.lines,bill.total)}${q.people>=2?`<p class="sub perHeadNote">На ${q.people} чел. выходит примерно <b>${rub(Math.round(bill.total/q.people))} с человека</b>.</p>`:''}
        ${loyState.enabled&&estEarn>0?`<p class="sub loyEarnHint">После подтверждения менеджером начислим <b>+${estEarn} ${plural(estEarn,'балл','балла','баллов')}</b>.</p>`:''}
        <label class="ck"><input name="consent" type="checkbox" required ${draft.consent?'checked':''}><span>Соглашаюсь на обработку контакта для записи. ${b('formTerms','Условия записи','textLink')}</span></label>
        <p class="error" role="alert"></p>
      </div>
      <div class="footbar"><button class="solid wide" type="submit">Оставить заявку · ${rub(bill.total)}</button></div>
    </form>`,'booking')
    const form=$('#userForm')
    const submitLabel='Оставить заявку · '+rub(bill.total)
    syncMainButton({text:submitLabel,enabled:true,visible:true,onClick:()=>form.requestSubmit()})
    function save(){
      const fd=new FormData(form)
      draft={
        ...draft,
        name:fd.get('name')??draft.name,
        phone:fd.has('phone')?fd.get('phone'):draft.phone,
        telegram:fd.has('telegram')?fd.get('telegram'):draft.telegram,
        note:fd.get('note')??draft.note,
        consent:fd.has('consent')
      }
    }
    const phoneEl=form.elements.namedItem('phone')
    if(phoneEl){
      phoneEl.addEventListener('input',ev=>{
        if(ev.inputType&&ev.inputType.startsWith('delete'))return
        const formatted=formatPhoneLive(phoneEl.value)
        if(formatted&&formatted!==phoneEl.value)phoneEl.value=formatted
      })
    }
    form.oninput=save
    form.onsubmit=async ev=>{
      ev.preventDefault();save()
      if(requestInProgress)return
      if(!String(draft.name||'').trim()){form.elements.namedItem('name')?.focus();return formError(form,'Укажите имя')}
      let cleanPh=String(draft.phone||'').trim(), cleanTg=String(draft.telegram||'').trim()
      if(draft.contactMode==='telegram'){
        if(!cleanTg){form.elements.namedItem('telegram')?.focus();return formError(form,'Укажите @username в Telegram')}
        if(!/^tg:\d{5,15}$/i.test(cleanTg)&&!cleanTg.startsWith('@'))cleanTg='@'+cleanTg.replace(/^https?:\/\/t\.me\//i,'')
        if(!/^tg:\d{5,15}$/i.test(cleanTg)&&!/^@[a-zA-Z0-9_]{3,32}$/.test(cleanTg)){form.elements.namedItem('telegram')?.focus();return formError(form,'Проверьте @username в Telegram')}
        if(cleanPh&&!/^(?:7|8)?\d{10}$/.test(cleanPh.replace(/[()\s+-]/g,''))){form.elements.namedItem('phone')?.focus();return formError(form,'Проверьте номер телефона или оставьте поле пустым')}
      }else{
        if(!/^(?:7|8)?\d{10}$/.test(cleanPh.replace(/[()\s+-]/g,''))){form.elements.namedItem('phone')?.focus();return formError(form,'Проверьте номер. Пример +7 (000) 000-00-00')}
      }
      if(!draft.consent){form.elements.namedItem('consent')?.focus();return formError(form,'Подтвердите согласие с условиями записи')}
      const sb=$('[type=submit]',form)
      const fetchKey=key
      requestInProgress=true;changeLabel(sb,'Проверяем время…');syncMainButton({text:'Проверяем время…',enabled:false,visible:true,progress:true})
      const createdList=[]
      try{
        const baseContact={name:draft.name,phone:draft.contactMode==='telegram'&&!cleanPh?'':cleanPh,telegram:draft.contactMode==='telegram'?cleanTg:'',note:draft.note,consent:draft.consent,source:fromChat?'assistant':'site',version:ctx.data().version}
        if(subBills.length===1){
          const sbItem=subBills[0]
          const sent={room:q.room,date:sbItem.date,people:q.people,promo:q.promo||'',pointsUsed:sbItem.bq.pointsUsed||0,start:sbItem.start,duration:sbItem.duration,extras:sbItem.bq.extras,total:sbItem.bill.total,...baseContact,key:fetchKey}
          const created=await api('book',sent)
          keep(fetchKey)
          createdList.push(created)
        }else{
          const batchItems=subBills.map((sbItem,idx)=>({
            room:q.room,date:sbItem.date,people:q.people,promo:q.promo||'',pointsUsed:sbItem.bq.pointsUsed||0,
            start:sbItem.start,duration:sbItem.duration,extras:sbItem.bq.extras,
            total:sbItem.bill.total,key:idx===0?fetchKey:crypto.randomUUID()
          }))
          const resBatch=await api('book',{...baseContact,items:batchItems})
          for(const it of batchItems)keep(it.key)
          createdList.push(...(resBatch.entries||[]))
        }
        lastBooking=createdList[0]
        lastBookings=createdList
        cachedMyEntries=[...createdList,...(cachedMyEntries||[])]
        saveProfile({mode:draft.contactMode,name:draft.name,phone:cleanPh,telegram:cleanTg,verified:true})
        haptic('success')
        if(form.isConnected)success(lastBooking,true,createdList)
        else toast('Бронь сохранена. Откройте «Мои брони».')
        ctx.onBooked?.()
        ctx.refresh().catch(()=>{})
      }catch(e){
        haptic('error')
        if(!e.status)keep(fetchKey)
        if(!form.isConnected)return
        if(e.status===409){
          try{
            const clash=await ctx.refresh()
            const rm=roomOf(clash.config,q.room)
            if(!rm?.enabled){close();toast('Баня недоступна');return}
            let notice=createdList.length?`Сохранено сеансов: ${createdList.length} (№ ${createdList.map(x=>x.id).join(', ')}). Следующий интервал занят. Выберите другое время.`:e.message
            if(q.people>rm.capacity){
              q.people=rm.capacity
              notice=`Вместимость бани изменилась (до ${rm.capacity} чел.). Проверьте время и подтвердите запись.`
            }
            q.duration=Math.min(q.duration,clash.config.close-clash.config.open)
            if(!rm.allowsHot)delete q.extras.hot
            if(q.promo&&!activePromo(clash.config,q.promo))delete q.promo
            const nowD=dateOf(clash.now), maxD=plusDay(nowD,clash.config.horizon)
            if(q.date<nowD||q.date>maxD||clash.config.closedDays.includes(weekDay(q.date))){
              q.date=nowD
              for(let k=0;k<14;k++){
                const cand=plusDay(nowD,k)
                if(cand<=maxD&&!clash.config.closedDays.includes(weekDay(cand))){q.date=cand;break}
              }
            }
            delete q.start; delete q.blocks
            key=crypto.randomUUID()
            if(form.isConnected)drawForm(notice)
          }catch{formError(form,'Обновите расписание и повторите попытку.')}
        }else{
          formError(form,e.message+(!e.status?' Проверьте раздел «Мои брони» перед повторной записью.':''))
        }
      }finally{changeLabel(sb);requestInProgress=false;if(form.isConnected)syncMainButton({text:submitLabel,enabled:true,visible:true,onClick:()=>form.requestSubmit()})}
    }
  }

  function success(x,saved,all=[x]){
    hideMainButton()
    const c=ctx.data().config, multi=all.length>1
    const allTotal=all.reduce((s,a)=>s+a.total,0)
    const idBar=all.map(a=>b('copyId','№ '+esc(a.id),'idCopyBtn',`data-value="${esc(a.id)}" title="Нажмите, чтобы скопировать номер"`)).join(' ')
    const recList=multi?all.map(a=>receipt(a)).join(''):receipt(x)
    const uDays=new Set(all.map(a=>a.date)).size
    const billHtml=multi?lineItems(all.map((a,k)=>({name:`${uDays>1?shortDate(a.date)+' · ':'Сеанс '+(k+1)+' · '}${hhmm(a.from-dayOf(a.date))}–${hhmm(a.end-dayOf(a.date))}`,amount:a.total})),allTotal):lineItems(x.lines,x.total)
    const isPending=!x.cancelled&&x.status==='pending'
    const estPts=all.reduce((s,a)=>s+calcEarnedPoints(c,a,{ignoreStatus:true}),0)
    const headTxt=x.cancelled?'Бронь отменена'
      :isPending
        ?(ctx.data().demo?(multi?`Отправлено ${all.length} тестовых заявок`:'Тестовая заявка отправлена'):(multi?`Отправлено ${all.length} ${plural(all.length,'заявка','заявки','заявок')}`:'Заявка отправлена'))
        :(ctx.data().demo?(multi?`Создано ${all.length} ${plural(all.length,'тестовая бронь','тестовые брони','тестовых броней')}`:'Тестовая бронь создана'):(multi?`Подтверждено ${all.length} ${plural(all.length,'бронь','брони','броней')}`:'Бронь подтверждена'))
    show(`<div class="success pad flow">
        <div class="verified ${isPending?'isPending':''}">${i(isPending?'phone':'check',34)}</div>
        <h2 id="modal-title">${headTxt}</h2>
        ${isPending?`<div class="pendingBanner"><strong>Ожидает звонка менеджера</strong><span>Время уже закреплено за вами. Менеджер скоро позвонит, чтобы подтвердить бронь.</span></div>`:''}
        <p class="sub idRow">${idBar}</p>
        <div class="note stack">${recList}<div class="row"><span>${esc(c.address)}</span>${c.address?b('copyAddr','Скопировать','textLink'):''}</div></div>
        ${billHtml}
        ${isPending&&estPts>0?`<p class="sub loyEarnHint">После подтверждения начислим <b>+${estPts} ${plural(estPts,'балл','балла','баллов')}</b> в профиль.</p>`:''}
        <p class="sub">${saved?'Статус брони всегда виден в разделе «Мои брони» и в «Профиле».':'Сохраните номер брони. Этот браузер не разрешает запоминать записи.'}</p>
        ${!x.cancelled?`<div class="pair">${b('ics',i('calendar',18)+'В календарь','outline')}${b('shareTicket',i('send',18)+'Поделиться','light')}</div>`:''}
        ${!x.cancelled&&yandexMapLinks(c).routeUrl?b('openRoute',i('pin',17)+'Построить маршрут в Яндекс Картах','outline wide'):''}
        ${!x.cancelled?b('cancelSuccess',i('phone',16)+'Отменить бронь','outline wide danger'):''}
        ${isPending&&ctx.data().demo?b('sendBotLead',i('send',16)+'Отправить уведомление в бот','light wide'):''}
        ${b('close','Готово','solid wide')}
      </div>`,'booking')
  }
  function downloadCal(listOverride=null){
    const c=ctx.data().config, demo=Boolean(ctx.data().demo)
    const items=Array.isArray(listOverride)&&listOverride.length?listOverride:(lastBookings.length?lastBookings:(lastBooking?[lastBooking]:[]))
    if(!items.length)return
    const ua=navigator.userAgent||''
    const isIos=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
    const isAndroid=/Android/i.test(ua)
    const token=encodeCalPayload(c,items,demo)
    haptic('light')

    // 1. Inside Telegram Mini App: NEVER open blob: in WebView (renders raw VCALENDAR text).
    if(isTma()){
      if(isIos&&!globalThis.__HVOYA_API__){
        openExternalUrl(urlOf('api/cal.ics')+'?d='+encodeURIComponent(token))
      }else{
        openExternalUrl(urlOf('cal.html')+'#'+token)
      }
      toast('Открываем календарь телефона…')
      return
    }

    // 2. iOS Safari outside Telegram -> native Apple Calendar sheet
    if(isIos){
      if(!globalThis.__HVOYA_API__){
        location.href=urlOf('api/cal.ics')+'?d='+encodeURIComponent(token)
      }else{
        const content=buildIcsMulti(c,items,demo)
        location.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(content)
      }
      return
    }

    // 3. Android (Xiaomi / Samsung / Google) browser -> native Android INSERT calendar intent
    if(isAndroid){
      if(items.length===1){
        location.href=androidCalendarIntent(c,items[0],demo)
      }else{
        openExternalUrl(urlOf('cal.html')+'#'+token)
      }
      return
    }

    // 4. Desktop browser -> direct .ics download
    const content=buildIcsMulti(c,items,demo)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([content],{type:'text/calendar;charset=utf-8'}))
    a.download='hvoya-'+items[0].id+'.ics'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  function openCancelModal(items,backFn){
    hideMainButton()
    const list=(Array.isArray(items)?items:[items]).filter(Boolean)
    if(!list.length)return
    const {config:c,demo}=ctx.data()
    const ids=list.map(x=>x.id).join(', ')
    const dialPhone=c.phone||(demo?'+79001234567':'')
    show(titleBar('Отмена брони',backFn?'cancelBack':'')+`<div class="pad flow">
      ${list.map(x=>receipt(x)).join('')}
      <div class="note stack">
        <strong>Чтобы отменить бронь, позвоните администратору</strong>
        <span class="dim">Назовите номер брони при звонке, и администратор сразу снимет запись и освободит время.</span>
        <div>${b('copyId','№ '+esc(ids),'idCopyBtn',`data-value="${esc(ids)}" title="Скопировать номер брони"`)}</div>
      </div>
      ${dialPhone?`<a class="solid wide" href="tel:${esc(dialPhone)}">${i('phone',18)} Позвонить · ${prettyPhone(dialPhone)}</a>`:''}
      ${!c.phone&&demo?`<p class="dim">В демо указан тестовый номер. Владелец задаёт свой телефон клуба в разделе «Настройки».</p>`:''}
      ${b('copyId',i('send',16)+' Скопировать номер брони','outline wide',`data-value="${esc(ids)}"`)}
    </div>`,'smallDialog')
    const backBtn=$('[data-act="cancelBack"]',dlg)
    if(backBtn&&backFn)backBtn.onclick=()=>backFn()
  }
  function terms(back=false){
    hideMainButton()
    const {config:c,demo}=ctx.data()
    show(titleBar('Условия записи',back?'backToCheckout':'')+`<div class="pad flow">
      ${demo?'<div class="note">Это демонстрация. Реальную баню здесь забронировать нельзя. Пожалуйста, используйте тестовые данные.</div>':''}
      <p>Перед подтверждением вы видите итоговую цену. Оплаты на сайте нет. Бронь появляется в календаре после проверки свободного времени.</p>
      <p>Для записи сохраняются имя, телефон, состав визита и пожелания. Они нужны администратору ${esc(c.name)} для подготовки бани и связи с вами.</p>
      <p>В браузере хранится только ключ для просмотра ваших броней. При очистке данных сайта список может исчезнуть, сама запись останется в календаре.</p>
      <p>Изменения и отмена через администратора. ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}</p>
      ${b(back?'backToCheckout':'close','Понятно','solid')}
    </div>`)
  }
  function shareBooking(input){
    const items=(Array.isArray(input)?input:[input]).filter(Boolean)
    if(!items.length)return
    const c=ctx.data().config, x=items[0]
    let text=''
    if(items.length===1){
      text=`🪵 Бронь № ${x.id} · ${c.name}\nБаня: ${x.roomName}\nВремя: ${stamp(x.date,x.from,x.end)}\nГости: ${guests(x.people)} · ${hours(x.duration)}\nИтого: ${rub(x.total)}${c.address?'\nАдрес: '+c.address:''}`
    }else{
      const allSum=items.reduce((s,a)=>s+a.total,0)
      const rows=items.map((a,k)=>`• Сеанс ${k+1}: ${stamp(a.date,a.from,a.end)} (${hours(a.duration)}) · № ${a.id}`).join('\n')
      text=`🪵 Брони (${items.length}) · ${c.name}\nБаня: ${x.roomName}\n${rows}\nГости: ${guests(x.people)}\nИтого: ${rub(allSum)}${c.address?'\nАдрес: '+c.address:''}`
    }
    haptic('light')
    if(navigator.share)return navigator.share({title:`Бронь ${c.name}`,text}).catch(()=>{})
    return copyText(text,'Карточка брони скопирована','Номер брони: '+items.map(a=>a.id).join(', '))
  }
  async function mine(){
    hideMainButton()
    const keys=stored(),{config:c,now,demo}=ctx.data()
    const {entries}=keys.length?await api('my',{keys}):{entries:[]}
    const list=entries.sort((a,b)=>b.from-a.from)
    show(titleBar('Мои брони')+`<div class="pad flow">
        ${!list.length?`<div class="empty">${i('book',40)}<h3>Здесь появятся брони</h3><p class="sub">После записи вы сможете проверить время, скопировать номер и добавить визит в календарь.</p>${b('toBaths','Выбрать баню','solid')}</div>`:`<p class="sub">Записи из этого браузера${demo?' · демо':''}</p>
          ${list.map((x,j)=>{
            const st=statusMeta(x,now,demo)
            const ptsAdd=x.cancelled?0:(x.status==='pending'?calcEarnedPoints(c,x,{ignoreStatus:true}):(Number.isFinite(x.pointsEarned)?x.pointsEarned:calcEarnedPoints(c,x)))
            return `<div class="ticket stack">
            <div class="row"><strong class="statusTag ${st.cls}">${st.lbl}</strong>${b('copyId','№ '+esc(x.id),'idCopyBtn',`data-value="${esc(x.id)}" title="Скопировать номер брони"`)}</div>
            ${x.status==='pending'&&!x.cancelled&&x.end>now?'<p class="dim">Менеджер скоро позвонит для подтверждения записи.</p>':''}
            ${receipt(x)}${lineItems(x.lines,x.total)}
            ${ptsAdd&&!x.cancelled?`<p class="dim">${x.status==='pending'?`Начислится +${ptsAdd} ${plural(ptsAdd,'балл','балла','баллов')} после подтверждения`:`Начислено +${ptsAdd} ${plural(ptsAdd,'балл','балла','баллов')}`}</p>`:''}
            <div class="ticketActs">
              ${b('rebook',i('refresh',15)+'Записаться снова','light',`data-index="${j}"`)}
              ${!x.cancelled?b('shareMine',i('send',15)+'Поделиться','outline',`data-index="${j}"`):''}
              ${!x.cancelled&&x.end>now?b('calendarFile',i('calendar',15)+'В календарь','outline',`data-index="${j}"`):''}
              ${!x.cancelled&&x.end>now&&yandexMapLinks(c).routeUrl?b('openRoute',i('pin',15)+'Маршрут','outline'):''}
              ${!x.cancelled&&x.end>now?b('cancelMine',i('phone',15)+'Отменить','outline danger',`data-index="${j}"`):''}
            </div>
          </div>`}).join('')}
          <p class="sub">Чтобы перенести или отменить бронь, свяжитесь с администратором. ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}</p>`}
      </div>`,'booking')
    $$('button[data-act=calendarFile]',dlg).forEach(btn=>{btn.onclick=()=>{const it=list[+btn.dataset.index];if(it)downloadCal([it])}})
    $$('button[data-act=shareMine]',dlg).forEach(btn=>{btn.onclick=()=>{shareBooking(list[+btn.dataset.index])}})
    $$('button[data-act=cancelMine]',dlg).forEach(btn=>{btn.onclick=()=>{const it=list[+btn.dataset.index];if(it)openCancelModal([it],()=>mine())}})
    $$('button[data-act=rebook]',dlg).forEach(btn=>{btn.onclick=()=>{
      const x=list[+btn.dataset.index]
      if(!x)return
      haptic('light')
      if(ctx.applyRepeat)return ctx.applyRepeat(x)
      start(x.room,{people:x.people,duration:x.duration,extras:{...(x.extras||{})},promo:x.promo||''},'card').catch(e=>toast(e.message))
    }})
  }
  function click(act,btn){
    const {id,key:keyName,value,room,step}=btn.dataset
    if(act==='unfilter'){searchFilter='all';return drawSearch()}
    if(act==='suitable')return search({date:q.date,people:q.people,duration:q.duration})
    if(act==='smaller'){
      const limit=roomOf(ctx.data().config,q.room).capacity
      return ctx.pick('people',{...q,people:limit},(copy)=>{q=copy;delete q.start;drawForm()},null,{max:limit})
    }
    if(act==='selectDate'){q.date=value;delete q.start;return view==='search'?drawSearch():drawForm()}
    if(act==='param'){
      const searchView=view==='search', c=ctx.data().config,r=roomOf(c,q.room)
      return ctx.pick(keyName,q,(copy)=>{q=copy;delete q.start;return searchView?drawSearch():drawForm()},()=>searchView?drawSearch():drawForm(),r?{max:r.capacity,min:minimum(c,r,q.date)}:{})
    }
    if(act==='time'){
      haptic('light')
      if(view==='search')return start(room,{...q,duration:Math.max(q.duration,minimum(ctx.data().config,roomOf(ctx.data().config,room),q.date)),start:+value},'search')
      q.start=+value;delete q.blocks;drawForm('',true);return
    }
    if(act==='formBack'){
      if(previousSearch){q=previousSearch;return drawSearch()}
      if(fromChat){document.querySelector('[data-act="chat"]')?.click();return}
      return details(q.room)
    }
    if(act==='detailPhoto')return details(room,+(btn.dataset.idx||0))
    if(act==='inDetail')return ctx.focusSchedule?ctx.focusSchedule(room):start(room,{},'details')
    if(act==='extra'||act==='step'){
      const old=q.extras[id]||0
      q.extras[id]=act==='extra'?1-old:old+Number(step)
      if(!q.extras[id])delete q.extras[id]
      return view==='checkout'?checkout():drawForm('',true)
    }
    if(act==='checkout')return checkout()
    if(act==='toForm'){delete q.blocks;return drawForm()}
    if(act==='formTerms')return terms(true)
    if(act==='backToCheckout')return checkout()
    if(act==='openTgAuthFromCheckout'){haptic('light');return openAuth('telegram')}
    if(act==='contactMode'&&value){
      haptic('light')
      draft.contactMode=value
      return checkout()
    }
    if(act==='fake'){
      const el=$('#userForm')
      if(!el)return
      el.elements.namedItem('name').value='Тестовый гость'
      if(el.elements.namedItem('telegram'))el.elements.namedItem('telegram').value='@test_guest'
      if(el.elements.namedItem('phone'))el.elements.namedItem('phone').value='+7 (000) 000-00-00'
      if(el.elements.namedItem('note')&&!el.elements.namedItem('note').value)el.elements.namedItem('note').value='Берёзовые дрова'
      if(el.elements.namedItem('consent'))el.elements.namedItem('consent').checked=true
      el.dispatchEvent(new Event('input',{bubbles:true}))
      el.elements.namedItem('consent')?.focus()
      return
    }
    if(act==='ics')return downloadCal()
    if(act==='cancelSuccess'&&(lastBookings.length||lastBooking))return openCancelModal(lastBookings.length?lastBookings:[lastBooking],()=>success(lastBooking,true,lastBookings.length?lastBookings:[lastBooking]))
    if(act==='tgPhone'){
      return requestTelegramPhone().then(ph=>{
        const el=$('#userForm')
        if(ph&&el){
          el.elements.namedItem('phone').value=ph.startsWith('+')?ph:'+'+ph
          el.dispatchEvent(new Event('input',{bubbles:true}))
          toast('Номер подставлен из Telegram')
        }else toast('Введите номер вручную')
      })
    }
    if(act==='shareTicket'&&(lastBookings.length||lastBooking))return shareBooking(lastBookings.length?lastBookings:lastBooking)
    if(act==='sendBotLead'){
      const it=lastBooking
      if(!it)return
      haptic('light')
      const bot=ctx.data()?.tgBot||'hvoya_banya_bot'
      const dS=dayOf(it.date), prof=loadProfile()
      const obj={id:it.id,r:it.roomName,d:dateLabel(it.date),tm:`${hhmm(it.from-dS)}–${hhmm(it.end-dS)}`,p:it.people,t:it.total,n:prof.name||draft.name||'',c:prof.phone||prof.telegram||draft.phone||draft.telegram||''}
      const bytes=new TextEncoder().encode(JSON.stringify(obj))
      let bin='';for(const bt of bytes)bin+=String.fromCharCode(bt)
      const tok=btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
      return openExternalUrl('https://t.me/'+bot+'?start=lead_'+tok)
    }
    if(act==='copyId'&&value){
      haptic('light')
      return copyText(value,'Номер брони скопирован: '+value,'Номер брони: '+value)
    }
    if(act==='applyPromo'||act==='quickPromo'){
      const code=act==='quickPromo'?value:($('#promoInput')?.value||'')
      const matched=activePromo(ctx.data().config,code)
      if(!matched){q.promoInput=code;toast('Промокод не найден');return}
      q.promo=matched.code;delete q.promoInput
      haptic('success')
      toast('Скидка '+matched.percent+'% применена')
      return view==='checkout'?checkout():drawForm('',true)
    }
    if(act==='clearPromo'){delete q.promo;haptic('light');return view==='checkout'?checkout():drawForm('',true)}
    if(act==='togglePoints'){q.usePoints=Boolean(btn.checked);haptic('light');return checkout()}
    if(act==='zoomPhoto'&&value){
      if(Date.now()<detailSwipeLock)return
      const overlay=document.createElement('div')
      overlay.className='photoLightbox'
      overlay.innerHTML=`<img src="${esc(value)}" alt="Фотография бани"><button type="button" class="round lbClose" aria-label="Закрыть фото">${i('close',20)}</button>`
      overlay.onclick=()=>overlay.remove()
      dlg.appendChild(overlay)
      return
    }
    if(act==='noteChip'&&value){
      const el=$('#userForm')?.elements.namedItem('note')
      if(!el)return
      haptic('light')
      const parts=el.value.split(/,\s*/).map(s=>s.trim()).filter(Boolean)
      const idx=parts.indexOf(value)
      if(idx>=0)parts.splice(idx,1)
      else parts.push(value)
      el.value=parts.join(', ').slice(0,300)
      el.dispatchEvent(new Event('input',{bubbles:true}))
      btn.classList.toggle('on',idx<0)
      btn.setAttribute('aria-pressed',String(idx<0))
      return
    }
    if(act==='openRoute'){haptic('light');const ym=yandexMapLinks(ctx.data().config);if(ym.routeUrl)return openExternalUrl(ym.routeUrl);return}
    if(act==='copyAddr'){
      const addr=ctx.data().config.address
      return copyText(addr,'Адрес скопирован',addr)
    }
    if(act==='toBaths')return ctx.goTo('baths')
  }
  async function directCheckout(room,options={}){
    const {config:c}=await ctx.refresh()
    const r=roomOf(c,room)
    if(!r?.enabled){close();throw new Error('Владелец закрыл запись на эту баню')}
    origin='card';fromChat=false;draft=initial();key=crypto.randomUUID();previousSearch=null
    q={...ctx.defaults(),extras:{},...options,room}
    if(q.extras.hot&&!r.allowsHot)delete q.extras.hot
    if(q.promo&&!activePromo(c,q.promo))delete q.promo
    const rawBlocks=(Array.isArray(options.blocks)&&options.blocks.length?options.blocks:[{date:q.date,start:q.start,duration:q.duration}])
      .map(blk=>({...blk,date:blk.date||q.date}))
      .sort((a,b)=>(dayOf(a.date)+a.start)-(dayOf(b.date)+b.start))
    const {busy:baseBusy,now:curNow}=ctx.data()
    const validBlocks=[], extraBusy=[]
    for(let idx=0;idx<rawBlocks.length;idx++){
      const blk=rawBlocks[idx], nxt=rawBlocks[idx+1]
      const bMin=minimum(c,r,blk.date), dur=Math.max(bMin,blk.duration)
      const bDay=dayOf(blk.date)
      const stitched=Boolean(nxt&&Number.isFinite(dayOf(nxt.date))&&(bDay+blk.start+dur*60)===(dayOf(nxt.date)+nxt.start))
      let list=[]
      try{list=slots(c,[...baseBusy,...extraBusy],{...q,date:blk.date,duration:dur,extras:idx===0?q.extras:{}},curNow,{noCleanAfter:stitched})}catch{}
      if(blk.start!=null&&list.includes(blk.start)){
        validBlocks.push({date:blk.date,start:blk.start,duration:dur})
        extraBusy.push({room:r.id,from:bDay+blk.start,to:bDay+blk.start+dur*60+(stitched?0:c.clean)})
      }
    }
    if(!validBlocks.length){
      delete q.start; delete q.blocks
      return drawForm('Выбранное время уже занято. Уточните начало сеанса.')
    }
    q.blocks=validBlocks
    q.date=validBlocks[0].date
    q.start=validBlocks[0].start
    q.duration=validBlocks[0].duration
    await loadMyEntries()
    return checkout()
  }
  return {search,start,directCheckout,openAuth,mine,detail:details,terms,click}
}

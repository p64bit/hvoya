import {$,$$,esc,button as b,iconBtn,brand,api,show,titleBar,dlg,toast,close,setDialogHook,calendar,addMonth,when,shortDate,errorPage,onAction,prettyPhone,urlOf,rootPath,mediaUrl,pageHref} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateOf,plusDay,dateLabel,weekDay,guests,hours,hhmm,rub,least,maxParty,roomOf,minimum,slots,quote,weekend} from './domain.mjs'
import {createBooking} from './booking.mjs'
import {openTour} from './tour.mjs'
import {createChat} from './chat.mjs'
import {initTma,syncBackButton,hideMainButton,isTma,currentTheme,toggleTheme,haptic} from './tma.mjs'

const app=$('#app')
let data, version, today, pick=null, install=null
let sel={room:'',date:'',people:2,duration:3,start:null,extras:{}}
const ctx={
  data:()=>data,
  defaults:()=>({date:sel.date,people:sel.people,duration:sel.duration}),
  refresh:()=>load(false),
  pick:openPicker,
  goTo,
  tour:()=>openTour(ctx,book)
}
const book=createBooking(ctx)
const chat=createChat(ctx,book)
const img=id=>mediaUrl(id,data?.version)
const labels={date:'Выберите дату',people:'Количество гостей',duration:'Длительность'}

function savedBookingCount(){
  try{const a=JSON.parse(localStorage.getItem('hvoya-receipts:v1')||'[]');return Array.isArray(a)?a.length:0}
  catch{return 0}
}
function syncTabBadge(){
  const n=savedBookingCount(), el=$('#tabMineCount')
  if(!el)return
  el.textContent=n>9?'9+':String(n)
  el.hidden=n===0
}

initTma({onBack:()=>{
  if(!dlg.open)return
  const backBtn=$('.bar [data-act]:not([data-act="close"])',dlg)
  if(backBtn)backBtn.click()
  else close()
}})
setDialogHook(open=>{
  syncBackButton(open)
  document.documentElement.classList.toggle('modalOpen',open)
  if(!open){hideMainButton();syncTabBadge()}
})

function activeRoom(){
  const rooms=data.config.rooms.filter(r=>r.enabled)
  return rooms.find(r=>r.id===sel.room)||rooms[0]
}

function clampSelection(autoPickSlot=true){
  const c=data.config, r=activeRoom()
  if(!r)return []
  sel.room=r.id
  if(!sel.date||sel.date<today||sel.date>plusDay(today,c.horizon)){
    sel.date=today
    for(let k=0;k<10;k++){
      const d=plusDay(today,k)
      if(!c.closedDays.includes(weekDay(d))){sel.date=d;break}
    }
  }
  sel.people=Math.max(1,Math.min(sel.people,r.capacity))
  const minD=minimum(c,r,sel.date), maxD=Math.min(8,c.close-c.open)
  sel.duration=Math.max(minD,Math.min(sel.duration,maxD))
  if(!r.allowsHot)delete sel.extras.hot

  let avail=[]
  try{avail=slots(c,data.busy,{room:r.id,date:sel.date,people:sel.people,duration:sel.duration,extras:sel.extras},data.now)}catch{}

  if(!avail.length&&autoPickSlot&&sel.date===today){
    for(let k=1;k<=7;k++){
      const nd=plusDay(today,k)
      if(nd>plusDay(today,c.horizon))break
      const ndur=Math.max(minimum(c,r,nd),sel.duration)
      let nxt=[]
      try{nxt=slots(c,data.busy,{room:r.id,date:nd,people:sel.people,duration:ndur,extras:sel.extras},data.now)}catch{}
      if(nxt.length){
        sel.date=nd; sel.duration=ndur; avail=nxt; break
      }
    }
  }

  if(sel.start===null||!avail.includes(sel.start)){
    sel.start=autoPickSlot&&avail.length?avail[0]:null
  }
  return avail
}

function dayStatusForRoom(d,r){
  const c=data.config
  if(c.closedDays.includes(weekDay(d)))return 'closed'
  const dur=Math.max(minimum(c,r,d),sel.duration)
  try{
    const n=slots(c,data.busy,{room:r.id,date:d,people:Math.min(sel.people,r.capacity),duration:dur,extras:sel.extras},data.now).length
    return n===0?'busy':n<=4?'few':'free'
  }catch{return 'busy'}
}

function renderDateStrip(r){
  const c=data.config, maxD=plusDay(today,c.horizon)
  let first=sel.date===today?today:plusDay(sel.date,-1)
  if(first<today)first=today
  if(plusDay(first,5)>maxD)first=plusDay(maxD,-5)
  if(first<today)first=today
  return `<div class="dateStrip">${Array.from({length:Math.min(6,c.horizon+1)},(_,k)=>{
    const d=plusDay(first,k)
    const st=dayStatusForRoom(d,r)
    const closed=st==='closed'
    const lbl=d===today?'Сег':dateLabel(d,{weekday:'short'})
    return b('pickDay',`<span>${lbl}</span><b>${Number(d.slice(-2))}</b>${!closed?`<i class="stripDot ${st}" aria-hidden="true"></i>`:''}`,(sel.date===d?'on ':'')+'st-'+st,`data-value="${d}" aria-label="${dateLabel(d)}" aria-pressed="${sel.date===d}" ${closed?'disabled':''}`)
  }).join('')}${iconBtn('openCal','calendar','Выбрать другую дату')}</div>`
}

function renderScheduleGrid(r,avail){
  const c=data.config
  const isWknd=weekend(c,sel.date), evMin=c.evening*60
  const maxStart=c.close*60-sel.duration*60
  const hoursList=[]
  for(let m=c.open*60;m<=maxStart;m+=60)hoursList.push(m)
  const halfOnly=avail.filter(m=>m%60===30&&!hoursList.includes(m-30))
  const gridTimes=[...new Set([...hoursList,...halfOnly])].sort((a,b)=>a-b)

  const rateNote=isWknd
    ?`Выходной · ${rub(r.weekend)}/ч`
    :r.weekday===r.eveningRate
      ?`${rub(r.weekday)}/ч`
      :`${rub(r.weekday)}/ч · с ${hhmm(evMin)} ${rub(r.eveningRate)}/ч`

  const cells=gridTimes.map(m=>{
    const isFree=avail.includes(m)
    const isStart=sel.start===m
    const inRange=sel.start!==null&&m>sel.start&&m<sel.start+sel.duration*60
    const cls=['slotCell',isStart?'isStart':inRange?'isRange':isFree?'isFree':'isBusy'].join(' ')
    const costTitle=isFree?rub(quote(c,{room:r.id,date:sel.date,start:m,people:sel.people,duration:sel.duration,extras:sel.extras}).total):'Занято или недоступно'
    return `<button type="button" class="${cls}" data-act="pickTime" data-value="${m}" ${isFree?'':'disabled'} aria-pressed="${isStart}" title="${esc(costTitle)}"><b>${hhmm(m)}</b>${isStart?`<em>до ${hhmm(m+sel.duration*60)}</em>`:''}</button>`
  }).join('')

  const emptyHint=!avail.length?`<div class="emptySlots">На ${dateLabel(sel.date)} свободных окон на ${hours(sel.duration)} нет. Выберите другой день или уменьшите длительность.</div>`:''
  return `<div class="schedHead">
    <div><strong>Расписание · ${shortDate(sel.date)}</strong><span class="schedRate">${rateNote}</span></div>
    <div class="schedLegend"><span><i class="lgFree"></i>Свободно</span><span><i class="lgBusy"></i>Занято</span></div>
  </div>
  ${emptyHint}
  <div class="schedGrid" role="group" aria-label="Свободные и занятые часы">${cells}</div>`
}

function renderExtrasRow(r){
  const c=data.config
  const items=c.extras.filter(e=>e.id!=='hot'||r.allowsHot)
  if(!items.length)return ''
  return `<div class="extraStrip" role="group" aria-label="Дополнения к визиту">${items.map(e=>{
    const on=Boolean(sel.extras[e.id])
    return b('toggleExtra',`<span>${esc(e.title)}</span><em>+${rub(e.price)}</em>`,on?'exPill on':'exPill',`data-id="${e.id}" aria-pressed="${on}"`)
  }).join('')}</div>`
}

function render(autoPickSlot=false){
  const c=data.config, rooms=c.rooms.filter(r=>r.enabled), r=activeRoom()
  if(!r)return
  const avail=clampSelection(autoPickSlot)
  const minD=minimum(c,r,sel.date), maxD=Math.min(6,c.close-c.open)
  const durOpts=[]
  for(let h=minD;h<=Math.min(maxD,minD+3);h++)durOpts.push(h)
  if(!durOpts.includes(sel.duration))durOpts.push(sel.duration)
  durOpts.sort((a,b)=>a-b)

  const bill=sel.start!==null?quote(c,{room:r.id,date:sel.date,start:sel.start,people:sel.people,duration:sel.duration,extras:sel.extras}):null
  const mineCount=savedBookingCount()
  document.title=c.name+' · Онлайн-запись'

  app.innerHTML=`<header class="appBar">
    <div class="wrap appBarIn">
      <div class="brandStack">${brand(c)}<span class="brandMeta">${hhmm(c.open*60)}–${hhmm(c.close*60)} · ${esc(c.address.split(',')[0])}</span></div>
      <div class="inline topBtns">
        ${b('chat',i('chat',18)+'<span>Помощник</span>','deskOnlyBtn')}
        ${b('mine',i('book',18)+'<span>Мои брони</span>','deskOnlyBtn')}
        ${iconBtn('toggleTheme',currentTheme()==='dark'?'sun':'moon',currentTheme()==='dark'?'Светлая тема':'Тёмная тема','themeBtn')}
        ${iconBtn('menu','menu','Меню и контакты')}
      </div>
    </div>
  </header>

  <main class="wrap bookShell" id="baths">
    <section class="roomPane">
      <div class="roomTabs" role="tablist" aria-label="Выбор бани">${rooms.map(rm=>b('pickRoom',`<strong>${esc(rm.name)}</strong><span>до ${rm.capacity} · от ${rub(least(rm))}</span>`,rm.id===r.id?'rTab on':'rTab',`role="tab" aria-selected="${rm.id===r.id}" data-room="${rm.id}"`)).join('')}</div>

      <figure class="roomVisual">
        <button type="button" class="roomPhotoBtn" data-act="details" data-room="${r.id}" aria-label="Подробнее · ${esc(r.name)}">
          <img src="${img(r.photo)}" width="1350" height="900" fetchpriority="high" alt="${esc(r.name)}">
          <span class="roomCap">${i('guests',14)} до ${r.capacity} чел. · от ${minD} ч</span>
          <div class="roomOverlay">
            <div><h1>${esc(r.name)}</h1><p>${esc(r.feature)}</p></div>
            <span class="roomRate">от ${rub(least(r))}<small>/ч</small></span>
          </div>
        </button>
        <div class="roomMediaActs">
          ${r.tour?b('tour',i('cube',15)+'3D','mediaPill accent'):''}
          ${b('details','О бане','mediaPill',`data-room="${r.id}"`)}
        </div>
      </figure>

      <div class="deskDetails">
        <p class="sub">${esc(r.description)}</p>
        <div class="specTags">${r.features.map(f=>`<span>${esc(f)}</span>`).join('')}</div>
        <div class="clubCard">
          <img src="${img('services')}" width="1350" height="900" loading="lazy" alt="К вашему визиту">
          <div>
            <strong>К вашему визиту</strong>
            <p class="dim">${esc(c.about)}</p>
            <div class="clubLinks">
              ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}
              ${c.map?`<a href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">На карте ${i('ext',13)}</a>`:''}
              <a href="${pageHref('owner')}">Кабинет владельца</a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="schedPane" aria-label="Календарь и расписание записи">
      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">1</span>
          <h2>Дата и параметры</h2>
          <span class="monthLbl">${dateLabel(sel.date,{month:'long'})}</span>
        </div>
        ${renderDateStrip(r)}
        <div class="ctrlRow">
          <div class="ctrlBox">
            <span class="ctrlLbl">Гости</span>
            <div class="miniStep">
              ${iconBtn('guestsStep','minus','Меньше гостей','miniRnd',`data-delta="-1" ${sel.people<=1?'disabled':''}`)}
              <b>${sel.people}</b>
              ${iconBtn('guestsStep','plus','Больше гостей','miniRnd',`data-delta="1" ${sel.people>=r.capacity?'disabled':''}`)}
            </div>
          </div>
          <div class="ctrlBox durBox">
            <span class="ctrlLbl">Длительность</span>
            <div class="durPills">${durOpts.map(h=>b('pickDur',h+' ч',sel.duration===h?'durBtn on':'durBtn',`data-value="${h}" aria-pressed="${sel.duration===h}"`)).join('')}</div>
          </div>
        </div>
      </div>

      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">2</span>
          <h2>Время посещения</h2>
          ${sel.start!==null?`<span class="pickedTag">${hhmm(sel.start)}–${hhmm(sel.start+sel.duration*60)}</span>`:''}
        </div>
        ${renderScheduleGrid(r,avail)}
      </div>

      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">3</span>
          <h2>Дополнения</h2>
          <span class="dim">По желанию</span>
        </div>
        ${renderExtrasRow(r)}
      </div>

      <div class="deskBookBar">
        <div>
          <span class="dim">${bill?`${esc(r.name)} · ${shortDate(sel.date)}, ${hhmm(sel.start)}–${hhmm(sel.start+sel.duration*60)}`:'Выберите свободный час'}</span>
          <strong>${bill?rub(bill.total):'Нет выбранного времени'}${bill&&sel.people>=2?` <small>≈ ${rub(Math.round(bill.total/sel.people))}/чел.</small>`:''}</strong>
        </div>
        ${b('bookNow','Записаться '+i('arrow',17),'solid',bill?'':'disabled')}
      </div>
    </section>
  </main>

  <div class="stickyCheckout">
    <div class="scMeta">
      <span>${bill?`${shortDate(sel.date)} · ${hhmm(sel.start)}–${hhmm(sel.start+sel.duration*60)}`:'Выберите время выше'}</span>
      <b>${bill?rub(bill.total):'0 ₽'}</b>
    </div>
    ${b('bookNow','Записаться '+i('arrow',16),'solid scBtn',bill?'':'disabled')}
  </div>

  <nav class="tabBar" aria-label="Навигация приложения">
    ${b('tabBook',`${i('calendar',20)}<span>Запись</span>`,'tabBtn on')}
    ${b('chat',`${i('chat',20)}<span>Помощник</span>`,'tabBtn')}
    ${b('mine',`${i('book',20)}<span>Брони</span><em id="tabMineCount" class="tabBadge" ${mineCount?'':'hidden'}>${mineCount>9?'9+':mineCount}</em>`,'tabBtn')}
  </nav>`
}

function goTo(id){close();document.getElementById(id)?.scrollIntoView({behavior:'smooth'})}

function openPicker(key,values,done,back,limits={}){
  pick={key,copy:{...values},month:values.date,done,back,limits}
  drawPicker()
}

function drawPicker(){
  const {key,copy,back,limits,month}=pick, c=data.config
  const head=titleBar(labels[key],back?'pickBack':'')
  let body=''
  if(key==='date'){
    const r=roomOf(c,copy.room)||activeRoom()
    body=calendar(month,copy.date,today,plusDay(today,c.horizon),c.closedDays,d=>dayStatusForRoom(d,r))
  }
  if(key==='people')body=`<div class="flow"><div class="row"><strong>Сколько вас будет?</strong><div class="stepper">${iconBtn('step','minus','Меньше','',`data-delta="-1" ${copy.people<=1?'disabled':''}`)}<b>${copy.people}</b>${iconBtn('step','plus','Больше','',`data-delta="1" ${copy.people>=(limits.max||maxParty(c))?'disabled':''}`)}</div></div>${b('pickDone','Готово','solid wide')}</div>`
  if(key==='duration'){
    const lo=limits.min||Math.min(...c.rooms.filter(r=>r.enabled).map(r=>minimum(c,r,copy.date))), hi=Math.min(12,c.close-c.open)
    const list=Array.from({length:hi-lo+1},(_,k)=>lo+k)
    body=`<div class="flow"><div class="chips">${list.map(h=>b('setHours',hours(h),copy.duration===h?'on':'',`data-value="${h}" aria-pressed="${copy.duration===h}"`)).join('')}</div></div>`
  }
  show(head+`<div class="pad">${body}</div>`,'smallDialog')
}

function showMenu(){
  const c=data.config
  show(titleBar(c.name)+`<div class="pad flow menuList">
    <div class="note stack">
      <strong>${esc(c.address)}</strong>
      <span class="dim">Открыто ${hhmm(c.open*60)}–${hhmm(c.close*60)}</span>
      ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}
      ${c.map?`<a href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">Открыть на карте ${i('ext',14)}</a>`:''}
    </div>
    ${b('chat','Помощник по расписанию '+i('chat',18))}
    ${b('mine','Мои брони '+i('book',18))}
    ${b('toggleTheme',(currentTheme()==='dark'?'Светлая тема ':'Тёмная тема ')+i(currentTheme()==='dark'?'sun':'moon',17))}
    ${b('terms','Условия записи')}
    ${b('install','На главный экран '+i('download',16),'onlyWeb')}
    <a href="${pageHref('owner')}">Кабинет владельца ${i('lock',16)}</a>
  </div>`,'smallDialog')
}

async function installApp(){
  if(isTma())return toast('Приложение уже открыто в Telegram')
  if(install){install.prompt();await install.userChoice;install=null;return}
  show(titleBar('На главный экран')+`<div class="pad flow">
    <p>Добавьте «${esc(data.config.name)}» на экран телефона, чтобы открывать бронирование как отдельное приложение.</p>
    <div class="note"><strong>iPhone (Safari):</strong> «Поделиться» -> «На экран Домой».<br><br><strong>Android (Chrome):</strong> меню браузера -> «Установить приложение».</div>
    ${b('close','Понятно','solid wide')}</div>`,'smallDialog')
}

async function load(paint=true){
  const next=await api('state')
  const first=!data, changed=version!==next.version
  data=next;version=next.version;today=dateOf(data.now)
  if(first||changed||paint){
    render(first)
    if(!first&&changed)toast('Расписание обновлено')
  }else if($('#baths')){
    render(false)
  }
  return data
}

onAction(async(act,btn,event)=>{
  const {value,room,step,delta,id}=btn.dataset
  if(act==='pickRoom'){haptic('light');sel.room=room;sel.start=null;return render(true)}
  if(act==='pickDay'){haptic('light');sel.date=value;sel.start=null;return render(true)}
  if(act==='pickDur'){haptic('light');sel.duration=+value;return render(true)}
  if(act==='pickTime'){haptic('light');sel.start=+value;return render(false)}
  if(act==='guestsStep'){
    haptic('light')
    const r=activeRoom()
    sel.people=Math.max(1,Math.min(r.capacity,sel.people+Number(delta)))
    return render(false)
  }
  if(act==='toggleExtra'){
    haptic('light')
    if(sel.extras[id])delete sel.extras[id]
    else sel.extras[id]=1
    return render(true)
  }
  if(act==='openCal'){
    return openPicker('date',{room:sel.room,date:sel.date,people:sel.people,duration:sel.duration,extras:sel.extras},v=>{sel.date=v.date;sel.start=null;render(true)})
  }
  if(act==='bookNow'){
    haptic('light')
    const r=activeRoom()
    return book.directCheckout(r.id,{date:sel.date,people:sel.people,duration:sel.duration,start:sel.start,extras:{...sel.extras}})
  }
  if(act==='toggleTheme'){
    const next=toggleTheme()
    const tb=$('.themeBtn')
    if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',20);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
    if(dlg.open&&$('.menuList',dlg))showMenu()
    toast(next==='dark'?'Тёмная тема':'Светлая тема')
    return
  }
  if(act==='menu')return showMenu()
  if(act==='tabBook'){haptic('light');window.scrollTo({top:0,behavior:'smooth'});return}
  if(act==='install')return installApp()
  if(act==='tour'){haptic('light');return openTour(ctx,book)}
  if(act==='chat'){haptic('light');return chat.open()}
  if(act==='month'&&pick){pick.month=addMonth(pick.month,+step);return drawPicker()}
  if(act==='day'&&pick){pick.copy.date=value;const p=pick;pick=null;close();return p.done(p.copy)}
  if(act==='step'&&pick){
    const max=pick.limits.max||maxParty(data.config)
    pick.copy.people=Math.max(1,Math.min(max,pick.copy.people+Number(delta)))
    return drawPicker()
  }
  if(act==='setHours'&&pick){pick.copy.duration=+value;const p=pick;pick=null;close();return p.done(p.copy)}
  if(act==='pickDone'&&pick){const p=pick;pick=null;close();return p.done(p.copy)}
  if(act==='pickBack'&&pick){const fn=pick.back;pick=null;return fn()}
  if(act==='details')return book.details(room)
  if(act==='choose'){
    const opts={}
    if(value)opts.date=value
    return book.start(room,opts)
  }
  if(act==='mine'){haptic('light');return book.mine()}
  if(act==='terms')return book.terms()
  if(act.startsWith('chat'))return chat.click(act,btn)
  return book.click(act,btn,event)
})

window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
setInterval(()=>{if(!document.hidden&&!dlg.open&&data)load(false).catch(()=>{})},25000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dlg.open&&data)load(false).catch(()=>{})})
load(true).catch(errorPage)

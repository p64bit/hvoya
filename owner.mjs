import {$,$$,iconBtn,button as b,brand,api,esc,show,titleBar,dlg,toast,copyText,close,setDialogHook,formError,calendar,addMonth,changeLabel,shortDate,prettyPhone,stamp,receipt,lineItems,errorPage,onAction,urlOf,rootPath,mediaUrl,pageHref} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {localNow,dayOf,dateOf,plusDay,dateLabel,weekDay,DAY,STEP,guests,hours,hhmm,rub,quote,slots,minimum,roomOf,zones,activePromo,normalizeLoyalty,normalizeAssistant,calcEarnedPoints,parseCoords} from './domain.mjs'
import {initTma,syncBackButton,currentTheme,toggleTheme,onThemeChange,openExternalUrl,setClosingConfirmation} from './tma.mjs'
import {encodePreset} from './preset.mjs'
import {qrSvg} from './qr.mjs'
onThemeChange(next=>{
  const tb=$('.themeBtn')
  if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',21);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
})
initTma({onBack:()=>{
  if(!dlg.open)return
  const backBtn=$('.bar [data-act]:not([data-act="close"])',dlg)
  if(backBtn)backBtn.click()
  else close()
}})
setDialogHook(open=>syncBackButton(open))

const app=$('#app')
let data
let current='calendar', selected, today, view='calendar', dayDetailMode='hours', dayDetailRoom='all', month, scope='all', channelScope='all', searchQuery='', active=true, requests=0
const nav=[['calendar','Расписание'],['prices','Бани и цены'],['assistant','Помощник'],['options','Настройки'],['photos','Фотографии']]
const weekdays=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
const tabs=(items,value,action)=>items.map(([id,text])=>b(action,esc(text),value===id?'on':'',`data-value="${esc(id)}" aria-pressed="${id===value}"`)).join('')
const option=(v,text,check=false,disabled=false)=>`<option value="${esc(v)}" ${check?'selected':''} ${disabled?'disabled':''}>${esc(text)}</option>`
const range=(start,end,step=1)=>Array.from({length:Math.max(0,Math.floor((end-start)/step)+1)},(_,k)=>start+k*step)
const field=(label,name,val,kind='text',extra='')=>`<label class="field">${esc(label)}<input name="${name}" type="${kind}" value="${esc(val)}" ${extra}></label>`
const area=(label,name,val,len)=>`<label class="field">${esc(label)}<textarea name="${name}" maxlength="${len}">${esc(val)}</textarea></label>`
const select=(label,name,options)=>`<label class="field">${esc(label)}<select name="${name}" required>${options}</select></label>`
const ck=(label,name,value)=>`<label class="ck"><input type="checkbox" name="${name}" ${value?'checked':''}><span>${esc(label)}</span></label>`
const num=(label,name,val,min=0,max=1000000,step=1)=>field(label,name,val,'number',`required min="${min}" max="${max}" step="${step}" inputmode="numeric"`)
const accessCheck=async()=>{if((await api('session')).staff)await refresh();else await login()}
const currentTime=()=>new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:data.config.timezone})
function login(message=''){
  requests++;active=false;data=null;selected=null;scope='all';channelScope='all';searchQuery='';current='calendar';close()
  app.innerHTML=`<div class="loginScreen"><form id="loginForm" class="flow">
    <img alt="" src="${urlOf('mark.svg')}" width="58" height="58"><h1>Кабинет владельца</h1>
    <p class="sub">Управляйте расписанием, ценами и услугами банного клуба.</p>
    <label class="field">Пароль<input type="password" name="password" autocomplete="current-password" maxlength="256" placeholder="Введите пароль" required></label>
    <p class="error" role="alert">${esc(message)}</p>
    <button class="solid wide" type="submit">Войти ${i('arrow',18)}</button>
    ${globalThis.__HVOYA_API__?`<button class="light wide" type="button" id="demoQuickLogin">Войти в демо-кабинет в 1 клик</button>`:''}
    <a class="textLink onlyWeb" href="${pageHref()}">Вернуться к гостевой странице</a></form></div>`
  let loginBusy=false
  const quick=$('#demoQuickLogin')
  if(quick)quick.onclick=async()=>{
    if(loginBusy)return
    loginBusy=true;changeLabel(quick,'Входим…')
    try{await api('login',{password:'hvoya2026'});await refresh()}
    catch(err){formError($('#loginForm'),err.message)}
    finally{loginBusy=false;if(quick.isConnected)changeLabel(quick)}
  }
  $('#loginForm').onsubmit=async e=>{
    e.preventDefault()
    if(loginBusy)return
    const f=e.target,btn=$('[type=submit]',f)
    loginBusy=true;changeLabel(btn,'Проверяем…')
    try{await api('login',{password:f.elements.namedItem('password').value});await refresh()}
    catch(err){formError(f,err.message)}
    finally{loginBusy=false;if(btn?.isConnected)changeLabel(btn)}
  }
}
function pendingBookings(applyScope=false){
  if(!data?.entries)return []
  return data.entries
    .filter(x=>!x.cancelled&&x.kind==='booking'&&x.status==='pending'&&x.end>data.now&&(!applyScope||(scope==='all'||scope===x.room)))
    .sort((a,b)=>a.from-b.from)
}
function openPendingModal(){
  const list=pendingBookings(false)
  if(!list.length){
    show(titleBar('Новые заявки')+`<div class="pad flow"><div class="emptyDay"><strong>Все заявки подтверждены</strong><p>Новых заявок, ожидающих звонка, сейчас нет.</p>${data.demo?b('demoLead',i('plus',16)+'Создать тестовую заявку','solid'):''}</div></div>`,'smallDialog')
    return
  }
  const rows=list.map(x=>{
    const dS=dayOf(x.date), col=roomColor(data.config,x.room)
    const isTg=x.phone&&(String(x.phone).startsWith('@')||String(x.phone).startsWith('tg:'))
    return `<article class="mDayCard isPending" style="--rc:${col}">
      <button type="button" class="mDayCardMain" data-act="openEntry" data-id="${x.id}">
        <div class="mDayCardHead">
          <i class="gameDot sm" aria-hidden="true"></i>
          <b>${shortDate(x.date)} · ${hhmm(x.from-dS)}–${hhmm(x.end-dS)}</b>
          <span class="mDayRoom">${esc(x.roomName)}</span>
        </div>
        <div class="mDayCardBody">
          <strong>${esc(x.name)}</strong>
          <small>${guests(x.people)} · ${isTg?esc(x.phone):prettyPhone(x.phone)||'без телефона'} · ${rub(x.total)}</small>
        </div>
      </button>
      <div class="mDayCardActs">
        ${b('quickConfirm',i('check',14)+'Подтвердить','solid mActBtn',`data-id="${x.id}"`)}
        ${!isTg&&x.phone?`<a class="outline mActBtn" href="tel:${esc(x.phone)}">${i('phone',14)}Позвонить</a>`:''}
        ${b('openEntry','Детали','light mActBtn',`data-id="${x.id}"`)}
      </div>
    </article>`
  }).join('')
  show(titleBar(`Нужно позвонить · ${list.length}`)+`<div class="pad flow">
    <p class="sub">Позвоните гостю и нажмите «Подтвердить» · статус сразу сменится на «Подтверждена», а красный индикатор исчезнет.</p>
    <div class="flow">${rows}</div>
  </div>`,'smallDialog')
}
function header(){
  const c=data.config, pCnt=pendingBookings(false).length
  const navHtml=nav.map(([id,text])=>b('tab',esc(text)+(id==='calendar'&&pCnt?`<em class="navBadge" aria-label="Новых заявок: ${pCnt}">${pCnt>9?'9+':pCnt}</em>`:''),current===id?'on':'',`data-value="${esc(id)}" aria-pressed="${id===current}"`)).join('')
  const bellBtn=`<button type="button" class="round bellBtn ${pCnt?'hasAlert':''}" data-act="openPending" aria-label="${pCnt?`Новых заявок: ${pCnt} · нужно позвонить`:'Входящие заявки'}" title="${pCnt?`Новых заявок: ${pCnt}`:'Входящие заявки'}">${i('bell',19)}${pCnt?`<em class="bellBadge">${pCnt>9?'9+':pCnt}</em>`:''}</button>`
  return `<header class="ownerHead"><div class="wrap">${brand(c,{act:'ownerHome',label:c.name+' · Кабинет владельца'})}
    <nav>${navHtml}</nav>
    <div class="inline">${bellBtn}${data.demo?'<span class="demo">Демо</span>':''}${iconBtn('toggleTheme',currentTheme()==='dark'?'sun':'moon',currentTheme()==='dark'?'Светлая тема':'Тёмная тема','themeBtn')}${iconBtn('logout','lock','Выйти')}</div>
  </div></header>
  <div class="ownerQuickBar"><div class="wrap ownerQuickIn">
    ${b('copyGuestLink',i('send',15)+'<span>Скопировать ссылку для гостей</span>','quickLinkBtn')}
    ${b('openFullSite',`<span>Открыть полную компьютерную версию</span>${i('ext',15)}`,'quickLinkBtn primarySite')}
  </div></div>`
}
function page(){
  document.title=data.config.name+' · Кабинет'
  app.innerHTML=header()+'<section class="wrap board" id="board"></section>'
  if(current==='calendar')calendarPage()
  else if(current==='assistant')assistantBuilder()
  else if(current==='photos')photos()
  else settings()
}
async function refresh(silent=false){
  const n=++requests
  try{
    const next=await api('owner/state')
    if(n!==requests)return
    if(silent&&(current!=='calendar'||dlg.open))return
    const prev=data, prevToday=today
    active=true
    data=next;today=dateOf(data.now)
    if(!selected||(prev&&prev.config.timezone!==data.config.timezone&&selected===prevToday))selected=today
    if(selected>plusDay(today,data.config.horizon))selected=today
    if(!prev||prev.version!==data.version||!silent)page()
    else if(JSON.stringify(data.entries)!==JSON.stringify(prev.entries)||data.now!==prev.now){
      const prevPend=prev.entries.filter(x=>!x.cancelled&&x.kind==='booking'&&x.status==='pending'&&x.end>prev.now).length
      const nextPend=pendingBookings(false).length
      page()
      if(nextPend>prevPend)toast('Новая заявка! Нужно позвонить и подтвердить')
    }else if($('#sync'))$('#sync').textContent='Обновлено в '+currentTime()
  }catch(e){
    if(e.status===401)return login('Войдите ещё раз')
    if(silent&&$('#sync')){$('#sync').textContent='Нет связи. Данные могут устареть';return}
    throw e
  }
}
const plural=(n,one,few,many)=>{
  const k=Math.abs(n)%100, d=k%10
  return n+' '+(k>10&&k<20?many:d===1?one:d>1&&d<5?few:many)
}
const matchChannel=x=>{
  if(channelScope==='all')return true
  if(x.kind==='block')return true
  if(channelScope==='online')return x.source==='site'||x.source==='assistant'
  return x.source===channelScope
}
function entriesOn(d){
  return data.entries.filter(x=>x.date===d&&(scope==='all'||scope===x.room)&&matchChannel(x))
}
function summary(d){
  const list=entriesOn(d), bookings=list.filter(x=>!x.cancelled&&x.kind==='booking'), blocks=list.filter(x=>!x.cancelled&&x.kind==='block')
  return {bookings,blocks,total:bookings.reduce((n,x)=>n+x.total,0)}
}
function kpiStrip(c,d,sc){
  const rooms=c.rooms.filter(r=>r.enabled&&(scope==='all'||scope===r.id))
  const availMins=Math.max(60,rooms.length*(c.close-c.open)*60)
  const bookedMins=sc.bookings.reduce((n,x)=>n+(x.end-x.from),0)
  const loadPct=Math.min(100,Math.round(bookedMins*100/availMins))
  const wkStart=plusDay(d,-weekDay(d)), wkEnd=plusDay(wkStart,6)
  const wkBookings=data.entries.filter(x=>!x.cancelled&&x.kind==='booking'&&x.date>=wkStart&&x.date<=wkEnd&&(scope==='all'||scope===x.room)&&matchChannel(x))
  const wkTotal=wkBookings.reduce((n,x)=>n+x.total,0)
  const bySrc={site:0,assistant:0,phone:0}
  for(const x of wkBookings)bySrc[x.source]=(bySrc[x.source]||0)+1
  return `<div class="kpiGrid">
    <div class="kpiCard"><span class="dim">За день · ${shortDate(d)}</span><strong>${rub(sc.total)}</strong><small>${plural(sc.bookings.length,'бронь','брони','броней')} · загрузка ${loadPct}%</small><div class="kpiBar"><i style="width:${loadPct}%"></i></div></div>
    <div class="kpiCard"><span class="dim">За неделю (${shortDate(wkStart)}–${shortDate(wkEnd)})</span><strong>${rub(wkTotal)}</strong><small>${plural(wkBookings.length,'запись','записи','записей')} в календаре</small></div>
    <div class="kpiCard"><span class="dim">Каналы за неделю</span><strong>Онлайн ${bySrc.site+bySrc.assistant} / Тел. ${bySrc.phone}</strong><small>Сайт: ${bySrc.site} · ИИ-помощник: ${bySrc.assistant}</small></div>
  </div>`
}
function exportCsv(){
  const rows=data.entries.filter(x=>x.kind==='booking'&&(scope==='all'||scope===x.room)&&matchChannel(x))
  const escCsv=v=>'"'+String(v??'').replaceAll('"','""')+'"'
  const header=['Номер','Дата','Время','Баня','Гости','Часы','Сумма ₽','Канал','Статус','Имя','Телефон','Комментарий']
  const lines=[header.map(escCsv).join(';')]
  for(const x of rows){
    const day=dayOf(x.date)
    lines.push([x.id,x.date,hhmm(x.from-day)+'–'+hhmm(x.end-day),x.roomName,x.people,x.duration,x.total,origin(x),x.cancelled?'Отменена':'Активна',x.name,x.phone,x.note||''].map(escCsv).join(';'))
  }
  const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='hvoya-schedule-'+selected+'.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  toast('Таблица выгружена в CSV ('+rows.length+' записей)')
}
function switcher(){
  const lbl=view==='calendar'
    ?dateLabel(selected.slice(0,7)+'-01',{month:'long',year:'numeric'}).replace(' г.','')
    :dateLabel(selected,{day:'numeric',month:'long',year:'numeric'}).replace(' г.','')
  return `<div class="ownerNav"><div class="inline">
    ${b('today','Сегодня','outline')}${iconBtn('prevDay','left',view==='calendar'?'Предыдущий месяц':'Назад по датам','',selected<=plusDay(today,-90)?'disabled':'')}
    ${iconBtn('nextDay','right',view==='calendar'?'Следующий месяц':'Вперёд по датам','',selected>=plusDay(today,data.config.horizon)?'disabled':'')}
    ${b('calendar',i('calendar',21)+lbl+i('down',16),'ownerDate')}
    </div><div class="modeTabs">${tabs([['calendar','Календарь'],['day','День'],['week','Неделя'],['list','Список']],view,'view')}</div>
  </div>`
}
const entryButton=(x,inner,cl='',attrs='')=>b('openEntry',inner,'entry '+x.kind+(x.cancelled?' cancelled':'')+(x.status==='pending'&&!x.cancelled?' isPending':'')+' '+cl,`data-id="${x.id}" ${attrs}`)
const title=x=>x.kind==='block'?x.note:x.name
const origin=x=>({site:'С сайта',assistant:'Помощник',phone:'По телефону',owner:'Перерыв'}[x.source]||'')
function dayGrid(c,events){
  const d=dayOf(selected)
  const min=0, max=DAY
  const nHours=Math.ceil(max/60)-Math.floor(min/60), first=Math.floor(min/60)*60
  const rooms=c.rooms.filter(r=>(r.enabled||events.some(x=>x.room===r.id))&&(scope==='all'||scope===r.id))
  const columns=rooms.map(r=>{
    const col=events.filter(x=>x.room===r.id)
    let available=[]
    try{available=slots(c,data.busy,{date:selected,room:r.id,people:1,duration:minimum(c,r,selected)},data.now,{staff:true})}catch{}
    const buttons=range(first,first+60*nHours-30,30).map(t=>{
      if(!available.includes(t))return '<div class="blank lockedTime"></div>'
      return b('instant','<span>+ '+hhmm(t)+'</span>','blank',`aria-label="Добавить в ${esc(r.name)} ${hhmm(t)}" data-room="${r.id}" data-minute="${t}"`)
    }).join('')
    const boxes=col.map(x=>{
      const top=(x.start-first)/60, h=(x.end-x.from)/60
      const inner=`<strong>${hhmm(x.start)}–${hhmm(x.end-d)} · ${esc(title(x))}</strong>${x.kind==='booking'?`<span>${guests(x.people)} · ${rub(x.total)}</span><small>${x.status==='pending'?'Позвонить · ':''}${origin(x)}${x.extras.hot?' · чан':''}</small>`:''}`
      return entryButton(x,inner,'scheduleEvent',`style="--from:${top};--hours:${h}"`)+(x.to>x.end&&x.end-d<DAY?`<div class="cleanBar" style="--from:${top+h};--hours:${(Math.min(x.to,d+DAY)-x.end)/60}">Уборка</div>`:'')
    }).join('')
    const nowLine=selected===today&&data.now-d>=first&&data.now-d<max?`<div aria-hidden="true" class="nowLine" style="--from:${(data.now-d-first)/60}"></div>`:''
    return `<div class="gridCol"><h3>${esc(r.name)}</h3><div class="hourCells">${buttons}${boxes}${nowLine}</div></div>`
  }).join('')
  return `<div class="gridScroll"><div class="agenda" style="--col:${rooms.length}"><div class="gridCol timeCol"><h3>${i('clock',18)}</h3>${range(0,nHours-1).map(h=>`<div class="hour">${hhmm(first+h*60)}</div>`).join('')}</div>${columns}</div></div>`
}
function listDay(d,all=false){
  const items=entriesOn(d).filter(x=>all||!x.cancelled)
  if(!items.length)return `<div class="emptyDay"><strong>На эту дату записей нет</strong><p>Брони гостей и записи по телефону появятся здесь.</p>${globalThis.__HVOYA_API__?`<div style="margin-top:14px">${b('seedDemo',i('spark',16)+'Заполнить пример дня и недели','solid')}</div>`:''}</div>`
  return `<div class="entryList">${items.map(x=>entryButton(x,`<div><b>${hhmm(x.start)}–${hhmm(x.end-dayOf(x.date))}</b><small>${esc(x.roomName)}</small></div>
    <div><b>${esc(title(x))}</b><small>${x.cancelled?'Отменена':x.status==='pending'?'Ждёт звонка · '+origin(x):origin(x)}${x.people?' · '+guests(x.people):''}</small></div>
    <strong>${x.kind==='booking'?rub(x.total):''}</strong>${i('right',17)}`)).join('')}</div>`
}
function weekGrid(c){
  const first=plusDay(selected,-weekDay(selected))
  return `<div class="weekGrid">${range(0,6).map(k=>{
    const d=plusDay(first,k)
    const list=entriesOn(d).filter(x=>!x.cancelled)
    const disabled=d<plusDay(today,-90)||d>plusDay(today,c.horizon)
    return `<div class="weekDay ${d===today?'isToday':''}">${b('openDay',`<strong>${weekdays[k]}</strong> <span>${shortDate(d)}</span>`,'weekDate',`data-value="${d}" ${disabled?'disabled':''}`)}
      <div class="dayEvents">${list.map(x=>entryButton(x,`<b>${hhmm(x.start)}</b><span>${esc(x.roomName)}</span><small>${esc(title(x))}</small>`)).join('')||`<p class="dim">${disabled?'Вне периода':c.closedDays.includes(k)?'Выходной':'Нет записей'}</p>`}</div></div>`
  }).join('')}</div>`
}
const ROOM_PALETTE=['#C9A97E','#7FA3C9','#C88A65','#9E8EC9','#8FA394','#D194A4']
function roomColor(c,roomId){
  const idx=Math.max(0,(c.rooms||[]).findIndex(r=>r.id===roomId))
  return ROOM_PALETTE[idx%ROOM_PALETTE.length]
}
function ownerHourState(c,roomEntries,dStart,m){
  const hFrom=dStart+m, hEnd=hFrom+60
  const hit=roomEntries.find(x=>x.from<hEnd&&x.end>hFrom)
  if(hit){
    const isStart=hit.from>=hFrom&&hit.from<hEnd
    const isEnd=hit.end>hFrom&&hit.end<=hEnd
    return {kind:hit.kind==='block'?'block':'booking',entry:hit,isStart,isEnd}
  }
  const cln=roomEntries.find(x=>x.kind==='booking'&&x.to>x.end&&x.end<hEnd&&x.to>hFrom)
  if(cln){
    const cFrom=Math.max(cln.end,hFrom)-dStart, cTo=Math.min(cln.to,hEnd)-dStart
    return {kind:'clean',entry:cln,cleanMins:cTo-cFrom,cleanSpan:`${hhmm(cFrom)}–${hhmm(cTo)}`}
  }
  const h=m/60
  if(h<c.open||h>=c.close)return {kind:'closed'}
  return {kind:'free'}
}

function renderDayHourlyBoard(c,d,selItems,activeRoomFilter){
  const dStart=dayOf(d)
  const allRooms=c.rooms.filter(r=>(r.enabled||selItems.some(x=>x.room===r.id))&&(scope==='all'||scope===r.id))
  const isClosedDay=c.closedDays.includes(weekDay(d))
  const activeRooms=activeRoomFilter==='all'?allRooms:allRooms.filter(r=>r.id===activeRoomFilter)
  const roomsToShow=activeRooms.length?activeRooms:allRooms
  const nowMin=d===today?(data.now-dStart):-1

  const hoursDesc=range(0,23).reverse()
  // Single-bath cinema grid (24 cells descending 23:00 -> 00:00 so inactive 02/01/00 sit at the bottom!)
  if(roomsToShow.length===1){
    const rm=roomsToShow[0], col=roomColor(c,rm.id)
    const rEntries=selItems.filter(x=>x.room===rm.id)
    const cells=hoursDesc.map(h=>{
      const m=h*60
      const st=ownerHourState(c,rEntries,dStart,m)
      const isNow=nowMin>=m&&nowMin<m+60
      if(st.kind==='booking'){
        const x=st.entry, isP=x.status==='pending'
        const who=String(x.name||'Гость').split(/\s+/)[0]
        const span=`${hhmm(x.from-dStart)}–${hhmm(x.end-dStart)}`
        return `<button type="button" class="ohCell isBooked ${isP?'isPending':''} ${isNow?'isNow':''}" style="--rc:${col}" data-act="openEntry" data-id="${x.id}" title="${esc(x.name)} · ${span} · ${rub(x.total)}">
          <div class="ohCellTop"><b>${hhmm(m)}</b>${isP?'<i class="ohPendDot" title="Ждёт звонка"></i>':''}</div>
          <span class="ohWho">${esc(who)}</span>
          <em class="ohSub">${st.isEnd?span:isP?'звонок':'бронь'}</em>
        </button>`
      }
      if(st.kind==='block'){
        const x=st.entry
        return `<button type="button" class="ohCell isBlock ${isNow?'isNow':''}" data-act="openEntry" data-id="${x.id}" title="Перерыв: ${esc(x.note||'Закрыто')}">
          <div class="ohCellTop"><b>${hhmm(m)}</b></div>
          <span class="ohWho">перерыв</span>
          <em class="ohSub">${esc((x.note||'закрыто').slice(0,12))}</em>
        </button>`
      }
      if(st.kind==='clean'){
        return `<button type="button" class="ohCell isClean ${isNow?'isNow':''}" data-act="openEntry" data-id="${st.entry.id}" title="Уборка ${st.cleanSpan} после ${esc(st.entry.name)}">
          <div class="ohCellTop"><b>${hhmm(m)}</b></div>
          <span class="ohWho">уборка</span>
          <em class="ohSub">${st.cleanMins<60?st.cleanMins+' мин':'после брони'}</em>
        </button>`
      }
      if(st.kind==='closed'||isClosedDay){
        return `<div class="ohCell isOff ${isNow?'isNow':''}" title="${isClosedDay?'Выходной день клуба':'Нерабочие часы клуба'}">
          <div class="ohCellTop"><b>${hhmm(m)}</b></div>
          <em class="ohSub">${isClosedDay?'выходной':'закрыто'}</em>
        </div>`
      }
      return `<button type="button" class="ohCell isFree ${isNow?'isNow':''}" data-act="instant" data-room="${rm.id}" data-minute="${m}" title="Свободно · нажмите, чтобы записать в ${hhmm(m)}">
        <div class="ohCellTop"><b>${hhmm(m)}</b></div>
        <em class="ohSub">+ свободно</em>
      </button>`
    }).join('')
    return `<div class="ohLegend">
      <span><i class="ohDot isBook"></i>Бронь</span>
      <span><i class="ohDot isPend"></i>Ждёт звонка</span>
      <span><i class="ohDot isClean"></i>Уборка</span>
      <span><i class="ohDot isFree"></i>Свободно</span>
      <span><i class="ohDot isOff"></i>Закрыто</span>
    </div>
    <div class="ohSingleGrid" role="group" aria-label="Почасовая сетка 24:00–00:00 · ${esc(rm.name)}">${cells}</div>`
  }

  // Multi-bath 24:00–00:00 matrix (23:00, 22:00... at top; inactive 02:00, 01:00, 00:00 at bottom!)
  const headCols=roomsToShow.map(r=>`<div class="ohMatHeadCell"><i style="background:${roomColor(c,r.id)}"></i><span>${esc(r.name)}</span></div>`).join('')
  const rows=hoursDesc.map(h=>{
    const m=h*60
    const isOffHour=h<c.open||h>=c.close||isClosedDay
    const isNow=nowMin>=m&&nowMin<m+60
    const rowCells=roomsToShow.map(rm=>{
      const col=roomColor(c,rm.id)
      const st=ownerHourState(c,selItems.filter(x=>x.room===rm.id),dStart,m)
      if(st.kind==='booking'){
        const x=st.entry, isP=x.status==='pending'
        const who=String(x.name||'Гость').split(/\s+/)[0]
        const span=`${hhmm(x.from-dStart)}–${hhmm(x.end-dStart)}`
        return `<button type="button" class="ohMatSlot isBooked ${isP?'isPending':''} ${st.isStart?'isStart':''} ${st.isEnd?'isEnd':''}" style="--rc:${col}" data-act="openEntry" data-id="${x.id}" title="${esc(rm.name)} · ${esc(x.name)} (${span})">
          <span class="ohMatName">${isP?'<i></i>':''}${esc(who)}</span>
          <small>${st.isEnd?span:(isP?'звонок':'·')}</small>
        </button>`
      }
      if(st.kind==='block'){
        const x=st.entry
        return `<button type="button" class="ohMatSlot isBlock" data-act="openEntry" data-id="${x.id}" title="${esc(rm.name)} · Перерыв: ${esc(x.note||'Закрыто')}">
          <span class="ohMatName">перерыв</span>
          <small>${esc((x.note||'').slice(0,10))}</small>
        </button>`
      }
      if(st.kind==='clean'){
        return `<button type="button" class="ohMatSlot isClean" data-act="openEntry" data-id="${st.entry.id}" title="${esc(rm.name)} · Уборка ${st.cleanSpan}">
          <span class="ohMatName">уборка</span>
          <small>${st.cleanSpan}</small>
        </button>`
      }
      if(st.kind==='closed'||isClosedDay){
        return `<div class="ohMatSlot isOff"><span>·</span></div>`
      }
      return `<button type="button" class="ohMatSlot isFree" data-act="instant" data-room="${rm.id}" data-minute="${m}" aria-label="Записать в ${esc(rm.name)} на ${hhmm(m)}" title="Свободно · записать в ${esc(rm.name)} на ${hhmm(m)}"><span>+</span></button>`
    }).join('')
    const hasAnyEvent=roomsToShow.some(rm=>{
      const s=ownerHourState(c,selItems.filter(x=>x.room===rm.id),dStart,m)
      return s.kind==='booking'||s.kind==='block'||s.kind==='clean'
    })
    return `<div class="ohMatRow ${isOffHour&&!hasAnyEvent?'isOffRow':''} ${isNow?'isNowRow':''} ${c.open>0&&h===c.open-1?'isNightStart':''}" data-hour="${h}">
      <div class="ohMatTime">${hhmm(m)}</div>
      ${rowCells}
    </div>`
  }).join('')

  return `<div class="ohLegend">
    <span><i class="ohDot isBook"></i>Бронь</span>
    <span><i class="ohDot isPend"></i>Ждёт звонка</span>
    <span><i class="ohDot isClean"></i>Уборка</span>
    <span><i class="ohDot isFree"></i>Свободно (+)</span>
    <span><i class="ohDot isOff"></i>Закрыто</span>
  </div>
  <div class="ohMatWrap">
    <div class="ohMat" style="--cols:${roomsToShow.length}">
      <div class="ohMatHead"><div class="ohMatTime">24–00</div>${headCols}</div>
      ${rows}
    </div>
  </div>`
}

function monthBoard(c){
  const ym=selected.slice(0,7), first=ym+'-01', nextM=addMonth(first,1)
  const low=plusDay(today,-90), high=plusDay(today,c.horizon)
  const nDays=Math.round((dayOf(nextM)-dayOf(first))/DAY)
  const pad=weekDay(first)
  const byDate=new Map()
  let monthBookings=0, monthTotal=0, monthPending=0
  for(const x of data.entries){
    if(x.cancelled||!x.date||!x.date.startsWith(ym))continue
    if(scope!=='all'&&x.room!==scope)continue
    if(!matchChannel(x))continue
    let arr=byDate.get(x.date)
    if(!arr){arr=[];byDate.set(x.date,arr)}
    arr.push(x)
    if(x.kind==='booking'){
      monthBookings++
      monthTotal+=x.total||0
      if(x.status==='pending')monthPending++
    }
  }
  for(const arr of byDate.values())arr.sort((a,b)=>a.start-b.start)

  const blanks=Array.from({length:pad},()=>'<div class="mCell isBlank" aria-hidden="true"></div>').join('')
  const cells=Array.from({length:nDays},(_,k)=>{
    const d=ym+'-'+String(k+1).padStart(2,'0')
    const out=d<low||d>high
    const isClosed=c.closedDays.includes(weekDay(d))
    const list=byDate.get(d)||[]
    const books=list.filter(x=>x.kind==='booking')
    const blocks=list.filter(x=>x.kind==='block')
    const pend=books.filter(x=>x.status==='pending').length
    const isSel=d===selected, isTod=d===today
    const cls=['mCell',isSel?'isSelected':'',isTod?'isToday':'',out?'isOut':'',isClosed?'isClosed':'',books.length?'hasBookings':'',pend?'hasPending':''].filter(Boolean).join(' ')
    const previewPills=list.slice(0,3).map(x=>{
      const col=roomColor(c,x.room)
      const shortWho=x.kind==='block'?(x.note||'Закрыто'):(String(x.name||'Гость').split(/\s+/)[0])
      return `<span class="mPill ${x.kind==='block'?'isBlock':''} ${x.status==='pending'?'isPending':''}" style="--rc:${col}"><i></i><b>${hhmm(x.start)}</b><u>${esc(shortWho)}</u></span>`
    }).join('')
    const moreTag=list.length>3?`<span class="mMore">+ ещё ${list.length-3}</span>`:''
    const dotsHtml=[...new Set(books.map(x=>x.room))].slice(0,4).map(rid=>`<i class="mRoomDot" style="background:${roomColor(c,rid)}"></i>`).join('')
    return `<button type="button" class="${cls}" data-act="pickCalDay" data-value="${d}" aria-pressed="${isSel}" aria-label="${dateLabel(d)}${books.length?`, ${plural(books.length,'бронь','брони','броней')}`:''}">
      <div class="mCellTop"><span class="mDayNum">${k+1}</span>${pend?`<span class="mPendTag" title="Ждут звонка">${pend}</span>`:books.length?`<span class="mCntTag">${books.length}</span>`:blocks.length?'<span class="mBlkTag">×</span>':''}</div>
      <div class="mCellPills">${previewPills}${moreTag}</div>
      <div class="mCellDots">${dotsHtml}${blocks.length&&!books.length?'<i class="mRoomDot isBlk"></i>':''}</div>
    </button>`
  }).join('')

  const selItems=(byDate.get(selected)||[])
  const selBooks=selItems.filter(x=>x.kind==='booking')
  const selPending=selBooks.filter(x=>x.status==='pending')
  const selTotal=selBooks.reduce((s,x)=>s+(x.total||0),0)
  const roomLegend=c.rooms.filter(r=>r.enabled||scope===r.id).map(r=>`<span><i style="background:${roomColor(c,r.id)}"></i>${esc(r.name)}</span>`).join('')

  const allRooms=c.rooms.filter(r=>(r.enabled||selItems.some(x=>x.room===r.id))&&(scope==='all'||scope===r.id))
  const effRoom=(scope!=='all')?scope:(dayDetailRoom!=='all'&&allRooms.some(r=>r.id===dayDetailRoom)?dayDetailRoom:'all')

  const roomStrip=allRooms.length>1?`<div class="mRoomStrip" role="tablist" aria-label="Бани на выбранный день">
    <button type="button" class="${effRoom==='all'?'on':''}" data-act="pickDetailRoom" data-value="all" role="tab" aria-selected="${effRoom==='all'}">Все бани<em>${selBooks.length}</em></button>
    ${allRooms.map(r=>{
      const cnt=selBooks.filter(x=>x.room===r.id).length
      return `<button type="button" class="${effRoom===r.id?'on':''}" data-act="pickDetailRoom" data-value="${esc(r.id)}" role="tab" aria-selected="${effRoom===r.id}"><i style="background:${roomColor(c,r.id)}"></i>${esc(r.name)}${cnt?`<em>${cnt}</em>`:''}</button>`
    }).join('')}
  </div>`:''

  const pendingQuickHtml=selPending.length?`<div class="mPendStrip">${selPending.map(x=>{
    const dS=dayOf(x.date), isTg=x.phone&&(String(x.phone).startsWith('@')||String(x.phone).startsWith('tg:'))
    return `<div class="mPendRow">
      <button type="button" class="mPendInfo" data-act="openEntry" data-id="${x.id}"><b>${hhmm(x.from-dS)}–${hhmm(x.end-dS)} · ${esc(x.roomName)}</b><small>${esc(x.name)} · ждёт звонка</small></button>
      <div class="mPendBtns">
        ${b('quickConfirm',i('check',14)+'Подтвердить','solid mActBtn',`data-id="${x.id}"`)}
        ${!isTg&&x.phone?`<a class="outline mActBtn" href="tel:${esc(x.phone)}">${i('phone',14)}</a>`:''}
      </div>
    </div>`
  }).join('')}</div>`:''

  const detailCards=selItems.length?selItems.map(x=>{
    const isB=x.kind==='booking', isP=isB&&x.status==='pending'
    const col=roomColor(c,x.room)
    const isTgOnly=x.phone&&(String(x.phone).startsWith('@')||String(x.phone).startsWith('tg:'))
    const dayStart=dayOf(x.date)
    const timeSpan=`${hhmm(x.from-dayStart)}–${hhmm(x.end-dayStart)}`
    return `<article class="mDayCard ${isP?'isPending':''} ${!isB?'isBlock':''}" style="--rc:${col}">
      <button type="button" class="mDayCardMain" data-act="openEntry" data-id="${x.id}">
        <div class="mDayCardHead">
          <b>${timeSpan}</b>
          <span class="mDayRoom"><i style="background:${col}"></i>${esc(x.roomName)}</span>
          ${isB?`<span class="mDayStatus ${isP?'isPending':'isConfirmed'}">${isP?'Ждёт звонка':'Подтверждена'}</span>`:'<span class="mDayStatus isBlock">Перерыв</span>'}
        </div>
        <div class="mDayCardBody">
          <strong>${esc(title(x))}</strong>
          <small>${isB?`${guests(x.people)} · ${isTgOnly?esc(x.phone):prettyPhone(x.phone)||'без телефона'}${x.extras?.hot?' · чан':''}`:esc(x.note||'Время закрыто')}</small>
        </div>
        ${isB?`<div class="mDayCardFoot"><span>${origin(x)}${x.promo?' · '+esc(x.promo):''}</span><strong>${rub(x.total)}</strong></div>`:''}
      </button>
      ${isB?`<div class="mDayCardActs">
        ${isP?b('quickConfirm',i('check',14)+'Подтвердить','solid mActBtn',`data-id="${x.id}"`):''}
        ${!isTgOnly&&x.phone?`<a class="outline mActBtn" href="tel:${esc(x.phone)}">${i('phone',14)}Позвонить</a>`:''}
        ${b('openEntry','Детали','light mActBtn',`data-id="${x.id}"`)}
      </div>`:''}
    </article>`
  }).join(''):`<div class="mDayEmpty">
    <strong>На ${shortDate(selected)} записей нет</strong>
    <p class="dim">Нажмите «+ Запись», чтобы внести бронь по телефону, или откройте другой день в календаре.</p>
    ${globalThis.__HVOYA_API__&&monthBookings===0?b('seedDemo',i('spark',15)+'Заполнить пример месяца','light'):''}
  </div>`

  const detailBody=dayDetailMode==='cards'
    ?`<div class="mDetailList">${detailCards}</div>`
    :`<div class="mDetailHourly">${pendingQuickHtml}${renderDayHourlyBoard(c,selected,selItems,effRoom)}</div>`

  return `<div class="monthBoard">
    <div class="monthCalCard">
      <div class="monthCalHead">
        <div class="monthCalMeta">
          <strong>${dateLabel(first,{month:'long',year:'numeric'}).replace(' г.','')}</strong>
          <span>${plural(monthBookings,'бронь','брони','броней')} · ${rub(monthTotal)}${monthPending?` · <em>${monthPending} ждут звонка</em>`:''}</span>
        </div>
        <div class="monthLegend">${roomLegend}</div>
      </div>
      <div class="mWeekdays">${weekdays.map(w=>`<span>${w}</span>`).join('')}</div>
      <div class="mGrid">${blanks}${cells}</div>
    </div>
    <section class="monthDetail" aria-label="Почасовое расписание на выбранный день">
      <div class="mDetailHead">
        <div>
          <h3>${dateLabel(selected,{day:'numeric',month:'long'})} · ${weekdays[weekDay(selected)]}</h3>
          <span class="dim">${plural(selBooks.length,'бронь','брони','броней')}${selTotal?' · '+rub(selTotal):''} · сутки 24:00–00:00</span>
        </div>
        <div class="mDetailActs">
          <div class="mSubToggle" role="tablist">
            <button type="button" class="${dayDetailMode==='hours'?'on':''}" data-act="dayDetailMode" data-value="hours" role="tab" aria-selected="${dayDetailMode==='hours'}">24–00</button>
            <button type="button" class="${dayDetailMode==='cards'?'on':''}" data-act="dayDetailMode" data-value="cards" role="tab" aria-selected="${dayDetailMode==='cards'}">Список</button>
          </div>
          ${b('new',i('plus',15)+'Запись','solid mHeadBtn')}
        </div>
      </div>
      ${roomStrip}
      ${detailBody}
    </section>
  </div>`
}
function calendarPage(){
  const previousGrid=$('.gridScroll')
  const sameView=previousGrid?.dataset.day===selected
  const y=previousGrid?.scrollTop
  const c=data.config,d=selected
  const sc=summary(d),evts=[...sc.bookings,...sc.blocks]
  const mobile=matchMedia('(max-width:740px)').matches
  const pendingList=pendingBookings(true)
  const pFirst=pendingList[0]
  const pendingBar=pendingList.length?`<div class="pendingBannerOwner" role="status" aria-live="polite">
    <button type="button" class="pboMain" data-act="openEntry" data-id="${pFirst.id}">
      <span class="gameDot" aria-hidden="true"></span>
      <span class="pboText">
        <b>Нужно позвонить · ${plural(pendingList.length,'новая заявка','новые заявки','новых заявок')}</b>
        <small>${esc(pFirst.name)} · ${esc(pFirst.roomName)}, ${shortDate(pFirst.date)} в ${hhmm(pFirst.start)} (${rub(pFirst.total)})</small>
      </span>
    </button>
    <div class="pboActs">
      ${b('quickConfirm',i('check',14)+'Подтвердить','solid pboBtn',`data-id="${pFirst.id}"`)}
      ${pendingList.length>1?b('openPending',`Все (${pendingList.length})`,'outline pboBtn'):''}
    </div>
  </div>`:''
  const next=data.entries.find(x=>!x.cancelled&&x.kind==='booking'&&x.end>data.now&&(scope==='all'||scope===x.room))
  const marker=pendingBar+(next?b('openEntry',`<span>Ближайшая запись</span><strong>${esc(next.roomName)} · ${shortDate(next.date)} в ${hhmm(next.start)}</strong> ${i('right',17)}`,'nextGuest',`data-id="${next.id}"`):'')
  const qStr=searchQuery.trim().toLowerCase(), qDigits=qStr.replace(/\D/g,'')
  const searchMatches=qStr?data.entries.filter(x=>{
    if(scope!=='all'&&x.room!==scope)return false
    if(!matchChannel(x))return false
    const hay=[x.id,x.name,x.phone,x.telegram,x.roomName,x.note,x.date,x.promo].filter(Boolean).join(' ').toLowerCase()
    const phDigits=String(x.phone||'').replace(/\D/g,'')
    return hay.includes(qStr)||(qDigits.length>=3&&phDigits.includes(qDigits))
  }).sort((a,b)=>b.from-a.from):[]
  const searchBody=qStr?(searchMatches.length
    ?`<div class="searchInfo"><span>Найдено: <b>${plural(searchMatches.length,'запись','записи','записей')}</b> по запросу «${esc(searchQuery.trim())}»</span>${b('clearSearch','Очистить','textLink')}</div>
      <div class="entryList">${searchMatches.map(x=>entryButton(x,`<div><b>${shortDate(x.date)} · ${hhmm(x.start)}</b><small>${esc(x.roomName)}</small></div>
      <div><b>${esc(title(x))}</b><small>${x.cancelled?'Отменена':origin(x)}${x.phone?' · '+prettyPhone(x.phone):''} · № ${esc(x.id)}</small></div>
      <strong>${x.kind==='booking'?rub(x.total):''}</strong>${i('right',17)}`)).join('')}</div>`
    :`<div class="emptyDay"><strong>Ничего не найдено</strong><p>По запросу «${esc(searchQuery.trim())}» записей нет.</p>${b('clearSearch','Сбросить поиск','outline')}</div>`
  ):''
  $('#board').innerHTML=`<div class="ownerTitle"><h1>Расписание</h1><div>${data.demo?b('demoLead','<i class="gameDot sm" aria-hidden="true"></i>Тестовая заявка','outline demoLeadBtn'):''}${globalThis.__HVOYA_API__?b('seedDemo',i('spark',16)+'Пример','light')+b('resetDemo',i('refresh',16)+'Сброс','outline'):''}${b('exportCsv',i('download',17)+'CSV','outline')}${b('newBlock','Закрыть время','outline')}${b('new',i('plus',18)+'Запись','solid')}</div></div>
  ${kpiStrip(c,d,sc)}
  ${switcher()}
  <div class="filterOwner">${select('Баня','scope',option('all','Все бани',scope==='all')+c.rooms.map(r=>option(r.id,r.name,scope===r.id)).join(''))}
    ${select('Канал','channel',[['all','Все каналы'],['online','Все онлайн'],['site','С сайта'],['assistant','ИИ-помощник'],['phone','По телефону']].map(([k,lbl])=>option(k,lbl,channelScope===k)).join(''))}
    <span>${shortDate(d)} · ${plural(sc.bookings.length,'бронь','брони','броней')} на <b>${rub(sc.total)}</b>${sc.blocks.length?' · '+plural(sc.blocks.length,'перерыв','перерыва','перерывов'):''}</span>
    <div class="ownerSearch">${i('search',16)}<input type="search" id="ownerSearch" placeholder="Имя, телефон, @tg или № брони" value="${esc(searchQuery)}" aria-label="Поиск записей"></div>
    <span class="syncTag"><span id="sync">Обновлено в ${currentTime()}</span>${iconBtn('sync','refresh','Обновить расписание')}</span>
  </div>
  ${qStr?searchBody:`${marker}${view==='calendar'?monthBoard(c):view==='week'?weekGrid(c):view==='list'?listDay(d,true):dayGrid(c,evts)}`}
  <p class="tableNote">Суммы отражают стоимость броней. Оплаты приложение не принимает. ${view==='list'?'В списке также видны отменённые записи.':'Отменённые записи доступны в списке.'}</p>`
  const grid=$('.gridScroll')
  if(grid){
    grid.dataset.day=d
    const first=Math.min(c.open*60,...evts.map(e=>e.start))
    const relevant=evts.filter(e=>e.end>data.now).sort((a,b)=>a.start-b.start)[0]||evts[0]
    const minute=relevant?.start??(today===d?data.now-dayOf(d):first)
    const cell=$('.hour',grid)
    const cellH=cell?.getBoundingClientRect().height||67
    grid.scrollTop=sameView?y:Math.max(0,(minute/60-Math.floor(first/60)-.4)*cellH)
  }
  $('select[name=scope]').onchange=e=>{scope=e.target.value;calendarPage()}
  $('select[name=channel]').onchange=e=>{channelScope=e.target.value;calendarPage()}
  const sEl=$('#ownerSearch')
  if(sEl){
    sEl.oninput=e=>{
      searchQuery=e.target.value
      const pos=e.target.selectionStart||searchQuery.length
      calendarPage()
      const nextEl=$('#ownerSearch')
      if(nextEl){nextEl.focus({preventScroll:true});nextEl.setSelectionRange?.(pos,pos)}
    }
  }
}
function openCalendar(){
  const counts=new Map()
  for(const x of data.entries){
    if(x.cancelled||x.kind!=='booking')continue
    if(scope!=='all'&&x.room!==scope)continue
    if(!matchChannel(x))continue
    counts.set(x.date,(counts.get(x.date)||0)+1)
  }
  show(titleBar('Дата расписания')+'<div class="pad">'+calendar(month,selected,plusDay(today,-90),plusDay(today,data.config.horizon),data.config.closedDays,null,d=>counts.get(d)||0)+'</div>','ownerCal')
}
function submitForm(f,buttonText,fn){
  let busy=false
  f.onsubmit=async ev=>{
    ev.preventDefault()
    const btn=$('[type=submit]',f)
    if(busy||btn?.disabled)return
    busy=true
    const values=Object.fromEntries(new FormData(f))
    if(btn)changeLabel(btn,buttonText)
    try{
      await fn(values)
    }catch(error){
      if(error.status===401)login('Время входа истекло')
      else if(f.isConnected)formError(f,error.message)
      else toast(error.message)
    }finally{busy=false;if(btn?.isConnected)changeLabel(btn)}
  }
}
function writePanel(title,content,submit,back='',attr=''){
  return titleBar(title,back)+`<form id="actionForm" ${attr}><div class="pad flow">${content}<p role="alert" class="error"></p></div><div class="footbar"><button class="solid wide" type="submit">${submit}</button></div></form>`
}
const roomOptions=(id,all=false)=>data.config.rooms.filter(r=>r.enabled||all).map(r=>option(r.id,r.name,id===r.id)).join('')
const dateField=(d=selected)=>field('Дата','date',d<today?today:d,'date',`min="${today}" max="${plusDay(today,data.config.horizon)}" required`)
async function updateDone(text,date){
  if(date)selected=date
  close()
  await refresh()
  toast(text)
}
function newBlock(){
  const c=data.config
  show(writePanel('Закрыть время',select('Баня','room',roomOptions(scope,true))+dateField()+`<div class="pair">
    ${select('Начало','start',range(0,1410,30).map(t=>option(t,hhmm(t),t===c.open*60)).join(''))}
    ${select('Конец','until',range(30,1440,30).map(t=>option(t,hhmm(t),t===c.close*60)).join(''))}</div>
    ${field('Причина','note','','text','placeholder="Например, ремонт печи" maxlength="150"')}
    <p class="sub">Сеансы, пересекающие это время, станут недоступны. Существующие записи сохраняются.</p>`,'Закрыть время'))
  submitForm($('#actionForm'),'Проверяем…',async x=>{
    await api('owner/block',{...x,start:+x.start,until:+x.until})
    await updateDone('Время закрыто',x.date)
  })
}
let focusEntry
function viewEntry(id){
  const x=data.entries.find(r=>r.id===id)
  if(!x){close();toast('Запись уже обновлена');return}
  focusEntry=id
  const isBooking=x.kind==='booking'
  const isTgOnly=x.phone&&(String(x.phone).startsWith('@')||String(x.phone).startsWith('tg:'));const tgPhoneLink=x.phone?(String(x.phone).startsWith('@')?`https://t.me/${encodeURIComponent(x.phone.slice(1))}`:String(x.phone).startsWith('tg:')?'':`https://t.me/${encodeURIComponent(x.phone)}`):''
  const isPending=isBooking&&!x.cancelled&&x.status==='pending'
  const estPts=isBooking&&!x.cancelled?(isPending?calcEarnedPoints(data.config,x,{ignoreStatus:true}):(Number.isFinite(x.pointsEarned)?x.pointsEarned:calcEarnedPoints(data.config,x))):0
  const details=isBooking?`${isPending?'<div class="note warning"><strong>Ожидает звонка менеджера</strong><br>Позвоните гостю и нажмите «Подтвердить бронь», чтобы статус сменился на «Подтверждена».</div>':''}${receipt(x)}<div class="note stack"><div><strong>${esc(x.name)}</strong><br>${isTgOnly?`<span>Telegram: ${esc(x.phone)}</span>`:`<a href="tel:${esc(x.phone)}">${prettyPhone(x.phone)}</a>`}</div><div class="contactBtns">${!isTgOnly?`<a class="light" href="tel:${esc(x.phone)}">${i('phone',16)} Позвонить</a>`:""}${tgPhoneLink?`<a class="light" href="${tgPhoneLink}" target="_blank" rel="noopener noreferrer">${i('chat',16)} Telegram</a>`:''}</div></div>
    ${x.note?`<p>${esc(x.note)}</p>`:''}${lineItems(x.lines,x.total)}<p class="sub">${isPending?'Ожидает подтверждения · ':x.cancelled?'Отменена · ':'Подтверждена · '}${origin(x)}${x.promo?' · Промокод '+esc(x.promo):''}${x.pointsUsed?` · Списано ${x.pointsUsed} б.`:''}${estPts?` · +${estPts} б.`:''} · № ${esc(x.id)}</p>`:
    `<h3>${esc(x.roomName)}</h3><p>${stamp(x.date,x.from,x.end)}</p><p>${esc(x.note)}</p>`
  show(titleBar(x.cancelled?'Отменено':isPending?'Заявка · ждёт звонка':isBooking?'Детали брони':'Закрыто для записи')+`<div class="pad flow">
    ${details}
    ${!x.cancelled?`${isPending?b('confirmEntry',i('check',18)+'Подтвердить бронь','solid'):''}${isPending&&globalThis.__HVOYA_API__?b('notifyBotEntry',i('send',16)+'Послать уведомление в бота','light',`data-id="${x.id}"`):''}${isBooking?b('move','Перенести запись',isPending?'outline':'solid'):''}${b('cancel',isBooking?'Отменить бронь':'Снова открыть время','outline danger')}`:''}
  </div>`)
}
function cancel(){
  const x=data.entries.find(z=>z.id===focusEntry),booking=x.kind==='booking'
  const action=booking?'Отменить бронь':'Открыть время'
  show(writePanel(action+'?',`<strong>${esc(x.roomName)} · ${esc(title(x))}</strong><p>${stamp(x.date,x.from,x.end)}</p>
    <p class="sub">Запись останется в истории. ${booking?'Свяжитесь с гостем отдельно. Уведомления автоматически не отправляются.':''}</p>`,action,'entryBack'))
  submitForm($('#actionForm'),'Сохраняем…',async()=>{
    await api('owner/change',{id:x.id,action:'cancel',revision:x.revision})
    await updateDone(booking?'Бронь отменена':'Время открыто',x.date)
  })
}
function addVisit(id=scope,start,change=null){
  const c=data.config
  const room=change?.room||c.rooms.find(r=>r.id===id&&r.enabled)?.id||c.rooms.find(r=>r.enabled).id
  const names=change?'':`<div class="pair">${field('Имя','name','','text','required maxlength="64"')}${field('Телефон или Telegram','phone','','text','required placeholder="+7 или @username" maxlength="40"')}</div>
    ${area('Пожелания гостя','note','',300)}`
  const extras=change?'':`<div id="visitExtras">${c.extras.map(e=>e.max===1?ck(e.title,'extra-'+e.id,false):num(e.title+' · шт.','extra-'+e.id,0,0,e.max)).join('')}</div>`
  show(writePanel(change?'Перенести запись':'Запись по телефону',`${change?`<strong>${esc(change.name)} · ${esc(change.roomName)}</strong><p class="sub">${guests(change.people)}, ${hours(change.duration)}. При переносе пересчитаем сумму по текущему прайсу.</p>`:select('Баня','room',roomOptions(room))}
    ${dateField(change?.date||selected)}
    ${!change?`<div class="pair">${select('Гости','people','')}${select('Часы','duration','')}</div>`:''}
    ${extras}${select('Начало сеанса','start','')}
    <div id="estimate" aria-live="polite"></div>${names}`,change?'Подтвердить перенос':'Сохранить бронь',change?'entryBack':''))
  const f=$('#actionForm'),inp=name=>f.elements.namedItem(name)
  const key=crypto.randomUUID()
  let rec
  const busy=data.entries.filter(z=>!z.cancelled&&z.id!==change?.id)
  function calc(ev){
    const r=roomOf(c,change?.room||inp('room').value)
    const date=inp('date').value
    if(!date){inp('start').innerHTML='';return}
    const min=minimum(c,r,date)
    if(!change){
      const dur=+inp('duration').value||min,ppl=+inp('people').value||2
      inp('duration').innerHTML=range(min,c.close-c.open).map(h=>option(h,hours(h)+(h===24?' (сутки)':''),h===Math.max(min,dur))).join('')
      inp('people').innerHTML=range(1,r.capacity).map(k=>option(k,guests(k),k===Math.min(r.capacity,ppl))).join('')
      const hotEl=inp('extra-hot')
      if(hotEl){hotEl.disabled=!r.allowsHot;if(!r.allowsHot)hotEl.checked=false}
    }
    const ex=change?.extras||Object.fromEntries(c.extras.map(e=>{const el=inp('extra-'+e.id);return [e.id,!el?0:e.max===1?Number(el.checked):Math.max(0,Math.min(e.max,Math.round(+el.value||0)))]}))
    rec={room:r.id,date,people:change?.people||+inp('people').value,duration:change?.duration||+inp('duration').value,extras:ex,promo:change?.promo&&activePromo(c,change.promo)?change.promo:''}
    let list=[],warning=''
    try{list=slots(c,busy,rec,data.now,{staff:true})}catch(e){warning=e.message}
    const time=inp('start').value===''?(start??change?.start):+inp('start').value
    inp('start').innerHTML=option('',list.length?'Выберите время':'Нет свободного времени',!list.includes(time),true)+list.map(t=>option(t,hhmm(t)+'–'+hhmm(t+rec.duration*60),t===time)).join('')
    const canSubmit=inp('start').value!==''
    $('[type=submit]',f).disabled=!canSubmit
    if(canSubmit){
      rec.start=+inp('start').value
      const bill=quote(c,rec)
      rec.total=bill.total
      $('#estimate').innerHTML=lineItems(bill.lines,bill.total)
    }else $('#estimate').innerHTML=`<p class="sub">${esc(warning||(list.length?'Уточните начало сеанса с гостем.':'Проверьте выбранные параметры или другую дату.'))}</p>`
  }
  f.addEventListener('change',ev=>{if(!['name','phone','note'].includes(ev.target.name))calc(ev)})
  calc()
  if(!change&&start===undefined&&inp('start').options.length<=1&&inp('date').value===today){
    const nxt=plusDay(today,1)
    if(nxt<=plusDay(today,c.horizon)){inp('date').value=nxt;calc()}
  }
  submitForm(f,'Сохраняем…',async v=>{
    if(change)await api('owner/change',{id:change.id,action:'move',revision:change.revision,version:data.version,date:rec.date,start:rec.start,total:rec.total})
    else{const cVal=String(v.phone||'').trim();const isTg=/^(@|tg:|https?:\/\/t\.me\/)/i.test(cVal);await api('owner/book',{...rec,name:v.name,phone:isTg?'':cVal,telegram:isTg?cVal:'',note:v.note,version:data.version,key})}
    await updateDone(change?'Бронь перенесена':'Бронь сохранена',rec.date)
  })
}
let dirty=false
function setDirty(v){dirty=Boolean(v);setClosingConfirmation(dirty)}
function settings(){
  const c=data.config,editPrice=current==='prices'
  const photoChoices=[['steam','Парная у озера'],['forest','Сруб в лесу'],['large','Большая с чаном'],['steam-2','Уютная парная'],['hero','Вид на озеро'],['services','Комната отдыха']]
  const card=(r,openDesc=false)=>`<fieldset class="roomEdit roomCardEdit ${r.enabled?'':'isRoomPaused'}" data-roomid="${esc(r.id)}">
    <div class="roomHead"><img alt="" src="${mediaUrl((Array.isArray(r.gallery)&&r.gallery[0])||r.photo,data.version)}"><div class="roomHeadTitle"><h2>${esc(r.name||'Новая баня')}</h2><span class="roomPausedTag" ${r.enabled?'hidden':''}>Приём броней выключен</span></div><div class="roomHeadActs">${ck('Принимать брони',r.id+'-enabled',r.enabled)}<button type="button" class="textLink danger" data-remove-room="${esc(r.id)}">Удалить</button></div></div>
    <div class="priceFields">
      ${num('Будни, ₽/ч',r.id+'-weekday',r.weekday,1)}
      ${num('Вечер, ₽/ч',r.id+'-eveningRate',r.eveningRate,1)}
      ${num('Выходные, ₽/ч',r.id+'-weekend',r.weekend,1)}
      ${num('Включено гостей',r.id+'-included',r.included,1,50)}
      ${num('Вместимость',r.id+'-capacity',r.capacity,1,50)}
      ${num('Доп. гость, ₽ за визит',r.id+'-extraGuest',r.extraGuest)}
      ${num('Мин. часов в будни',r.id+'-min',r.min,1,24)}
      ${num('Мин. в выходные, ч',r.id+'-weekMin',r.weekMin,1,24)}
      ${ck('Можно добавить чан',r.id+'-allowsHot',r.allowsHot)}
    </div>
    <details class="describe" ${openDesc?'open':''}><summary>Название, фото и описание</summary><div class="flow">
      <div class="pair">${field('Название',r.id+'-name',r.name,'text','required maxlength="35" placeholder="Например, Кедровая"')}${field('Главная особенность',r.id+'-feature',r.feature,'text','required maxlength="40" placeholder="Например, Русская парная и купель"')}</div>
      ${select('Базовая обложка (своё фото можно загрузить во вкладке «Фотографии»)',r.id+'-photo',photoChoices.map(([sl,lbl])=>option(sl,lbl,r.photo===sl)).join('')+(photoChoices.some(([sl])=>sl===r.photo)?'':option(r.photo,'Загруженная обложка',true)))}
      ${area('Что ждёт гостей',r.id+'-description',r.description,400)}
      ${area('Особенности, по одной на строку',r.id+'-features',(r.features||[]).join('\n'),450)}
      ${r.id==='lake'?ck('Включить живые видео-обложки залов','lake-tour',r.tour):''}
    </div></details>
  </fieldset>`
  const extraRowHtml=(e,idx)=>{
    const isMulti=(e.max||1)>1
    return `<div class="extraPriceRow" data-exid="${esc(e.id)}">
      <div class="extraRowTop"><strong>${e.id==='hot'?'Горячий чан (основная услуга)':'Доп. услуга #'+(idx+1)}</strong>${e.id==='hot'?'':`<button type="button" class="textLink danger" data-remove-extra="${esc(e.id)}">Удалить</button>`}</div>
      <div class="extraPrice">
        ${field('Название','ex_title_'+e.id,e.title,'text','required maxlength="40" placeholder="Например, Травяной чай"')}
        ${num('Цена, ₽','ex_price_'+e.id,e.price)}
        ${field('Пояснение','ex_detail_'+e.id,e.detail||'','text','maxlength="180" placeholder="Короткое описание для гостя"')}
      </div>
      ${e.id==='hot'?`<input type="hidden" name="ex_max_hot" value="1">`:`<div class="extraQtyCfg">
        ${ck('Можно выбирать несколько штук (1, 2, 3…)','ex_multi_'+e.id,isMulti)}
        <label class="field extraMaxFld ${isMulti?'':'isOff'}">Максимум штук<input name="ex_max_${esc(e.id)}" type="number" min="2" max="20" step="1" inputmode="numeric" value="${isMulti?e.max:5}" ${isMulti?'required':'disabled'}></label>
      </div>`}
    </div>`
  }
  const extraCard=`<fieldset class="roomEdit" id="extrasEditor">
    <div class="row"><h2>Дополнения</h2>${b('addExtra',i('plus',16)+'Добавить доп','outline addExtraBtn')}</div>
    <p class="sub">Добавляйте любые доп. услуги (веники, чай, пармейстер, купель) · они сразу появятся у гостей при записи.</p>
    <div id="extrasList" class="flow">${c.extras.map((e,idx)=>extraRowHtml(e,idx)).join('')}</div>
  </fieldset>`
  const mainSettings=`<fieldset class="roomEdit">
    <h2>Гостевая страница</h2>
    <div class="pair">${field('Название','name',c.name,'text','required maxlength="40"')}${field('Заголовок','headline',c.headline,'text','required maxlength="65"')}</div>
    ${field('Где находится баня','address',c.address,'text','required maxlength="150"')}
    <div class="pair">${field('Телефон','phone',c.phone,'tel','placeholder="+7" maxlength="32"')}${field('Ссылка на карту','map',c.map,'url','placeholder="https://yandex.ru/maps/…" maxlength="550"')}</div>
    ${field('Координаты для Яндекс Карт (широта, долгота)','coords',Array.isArray(c.coords)?c.coords.join(', '):'','text','placeholder="56.291982, 44.100672" maxlength="64"')}
    ${area('Как добраться и другие сведения','locationNote',c.locationNote,420)}
    ${area('Что включено в стоимость','about',c.about,450)}
    </fieldset>
    <fieldset class="roomEdit"><h2>Рабочее время</h2>
      <div class="priceFields">${select('Часовой пояс','timezone',zones.map(z=>option(z,z,z===c.timezone)).join(''))}
      ${select('Открытие','open',range(0,23).map(h=>option(h,hhmm(h*60),h===c.open)).join(''))}
      ${select('Закрытие','close',range(1,24).map(h=>option(h,hhmm(h*60),h===c.close)).join(''))}
      ${select('Вечерний тариф с','evening',range(0,24).map(h=>option(h,hhmm(h*60),h===c.evening)).join(''))}
      ${num('Уборка, мин','clean',c.clean,0,240,30)}
      ${num('Доступно дней вперёд','horizon',c.horizon,1,180)}
      ${num('До начала, мин','lead',c.lead,0,1440,30)}
      ${num('Прогрев чана, мин','hotLead',c.hotLead,0,1440,30)}</div>
      <p class="sub">Срок подготовки применяется к онлайн-записи. Время уборки уже созданных броней остаётся прежним.</p>
      <div class="closedRow"><strong>Не принимаем гостей по дням</strong><div class="inline">${weekdays.map((w,k)=>ck(w,'day'+k,c.closedDays.includes(k))).join('')}</div></div>
      ${field('Дополнительные даты с тарифом выходного дня','specialDays',c.specialDays.join(', '),'text','placeholder="2026-12-31, 2027-01-01"')}
      <p class="sub">Суббота и воскресенье учитываются автоматически. Для будней укажите даты в формате ГГГГ-ММ-ДД через запятую.</p>
    </fieldset>
    <fieldset class="roomEdit"><h2>Промокод для гостей</h2>
      ${ck('Включить скидку по промокоду','promo-enabled',Boolean(c.promo?.enabled))}
      <div class="pair">${field('Код промокода','promo-code',c.promo?.code||'PERVY','text','maxlength="24" placeholder="PERVY"')}${num('Скидка, %','promo-percent',c.promo?.percent||10,1,50)}</div>
      ${field('Подпись для гостя','promo-label',c.promo?.label||'Скидка 10% на первый визит','text','maxlength="80"')}
      <p class="sub">Скидка применяется только к новым записям и проверяется при расчёте на сервере.</p>
    </fieldset>
    <fieldset class="roomEdit"><h2>Бонусные баллы (лояльность)</h2>
      ${(()=>{const l=normalizeLoyalty(c.loyalty);return `
      ${ck('Включить начисление и списание баллов (1 балл = 1 ₽)','loyalty-enabled',l.enabled)}
      <div class="priceFields">
        ${num('Начисление, %','loyalty-percent',l.percent,1,30)}
        ${num('Макс. оплата баллами, %','loyalty-maxRedeemPercent',l.maxRedeemPercent,5,100)}
        ${num('Приветственный бонус','loyalty-welcomeBonus',l.welcomeBonus,0,10000,50)}
        ${num('Мин. сумма заказа, ₽','loyalty-minOrder',l.minOrder,0,100000,100)}
      </div>
      <div class="loyRulesGrid">
        ${ck('Начислять за доп. услуги (чан, веники, халаты)','loyalty-earnOnExtras',l.earnOnExtras)}
        ${ck('Начислять при применении промокода','loyalty-earnOnPromo',l.earnOnPromo)}
        ${ck('Начислять в выходные и праздники','loyalty-earnOnWeekend',l.earnOnWeekend)}
      </div>
      <p class="sub">Баллы начисляются гостю в «Профиль» после подтверждения брони менеджером и списываются при следующей записи.</p>`})()}
    </fieldset>
    <fieldset class="roomEdit"><h2>Отзывы и рейтинг на главной</h2>
      ${ck('Показывать блок отзывов гостям','reviews-enabled',Boolean(c.reviews?.enabled))}
      <div class="priceFields">
        ${field('Рейтинг (1.0–5.0)','reviews-rating',c.reviews?.rating??4.9,'number','min="1" max="5" step="0.1"')}
        ${num('Кол-во оценок','reviews-count',c.reviews?.count??84,0,100000)}
        ${field('Источник','reviews-source',c.reviews?.source||'Яндекс Карты и 2ГИС','text','maxlength="60"')}
      </div>
      <p class="sub">Отключите галочку, если хотите скрыть демонстрационные отзывы до переноса реальных оценок вашего клуба.</p>
    </fieldset>
    <fieldset class="roomEdit"><h2>Экспорт и перенос клуба</h2>
      <p class="sub">Скачайте готовый файл настроек для установки на сервер заказчика или скопируйте персональную ссылку со всеми текущими ценами и промокодом.</p>
      <div class="exportRow">
        ${b('exportVenueJson',i('download',17)+'Скачать venue.json','outline')}
        ${b('copyClubTg',i('send',17)+'TG-ссылка клуба','light')}
        ${b('copyClubWeb',i('ext',17)+'Веб-ссылка клуба','outline')}
        ${b('showQr',i('expand',17)+'QR-код для ресепшен','solid')}
      </div>
    </fieldset>`
  $('#board').innerHTML=`<div class="ownerTitle"><h1>${editPrice?'Бани и цены':'Настройки'}</h1>${editPrice?`<div>${b('addRoom',i('plus',17)+'Добавить баню','solid')}</div>`:''}</div>
    <form class="settingsForm"><div class="roomEdits">${editPrice?`<div id="roomsList" class="flow">${c.rooms.map(r=>card(r,false)).join('')}</div>`+extraCard:mainSettings}</div>
    <div class="savePanel"><div><h3>${editPrice?'Изменение цен':'Настройки клуба'}</h3>
      <p class="sub">${editPrice?'Новые тарифы применяются только к новым и переносимым записям. Цена сохранённых броней не изменится.':'После сохранения изменения появятся на гостевой странице. Чтобы их увидеть, обновите её.'}</p>
      <p class="error" role="alert"></p><button class="solid wide" type="submit">Сохранить</button>
    </div></div></form>`
  const form=$('.settingsForm')
  setDirty(false)
  form.oninput=()=>setDirty(true)
  if(editPrice){
    const roomsList=$('#roomsList',form)
    const addRoomBtn=$('[data-act="addRoom"]')
    if(addRoomBtn&&roomsList)addRoomBtn.onclick=()=>{
      const cur=$$('.roomCardEdit',roomsList)
      if(cur.length>=12)return toast('Максимум 12 бань')
      const id='room_'+Math.random().toString(36).slice(2,7)
      const fresh={id,name:'Новая баня '+(cur.length+1),enabled:true,photo:'steam',tour:false,description:'Уютная парная на дровах с комнатой отдыха и террасой.',feature:'Русская парная',features:['Русская парная','Комната отдыха','Терраса'],capacity:6,included:4,extraGuest:500,min:2,weekMin:2,weekday:2500,eveningRate:3000,weekend:3500,allowsHot:true,gallery:['steam','services']}
      roomsList.insertAdjacentHTML('beforeend',card(fresh,true))
      setDirty(true)
      const el=roomsList.lastElementChild
      el?.scrollIntoView({behavior:'smooth',block:'start'})
      el?.querySelector(`input[name="${id}-name"]`)?.focus({preventScroll:true})
    }
    if(roomsList)roomsList.addEventListener('change',e=>{
      const cb=e.target
      if(cb?.type==='checkbox'&&cb.name?.endsWith('-enabled')){
        const fs=cb.closest('.roomCardEdit')
        if(fs){
          fs.classList.toggle('isRoomPaused',!cb.checked)
          const tag=$('.roomPausedTag',fs)
          if(tag)tag.hidden=cb.checked
        }
      }
    })
    if(roomsList)roomsList.addEventListener('click',e=>{
      const rm=e.target.closest('[data-remove-room]')
      if(!rm)return
      if($$('.roomCardEdit',roomsList).length<=1)return toast('Оставьте хотя бы одну баню')
      rm.closest('.roomCardEdit')?.remove()
      setDirty(true)
    })
    const exList=$('#extrasList',form)
    const addBtn=$('[data-act="addExtra"]',form)
    if(addBtn&&exList)addBtn.onclick=()=>{
      const cur=$$('.extraPriceRow',exList)
      if(cur.length>=15)return toast('Максимум 15 доп. услуг')
      const id='ex_'+Math.random().toString(36).slice(2,8)
      exList.insertAdjacentHTML('beforeend',extraRowHtml({id,title:'',price:500,max:1,detail:''},cur.length))
      setDirty(true)
      exList.lastElementChild?.querySelector('input[type="text"]')?.focus()
    }
    if(exList)exList.addEventListener('change',e=>{
      const cb=e.target
      if(cb?.type==='checkbox'&&cb.name?.startsWith('ex_multi_')){
        const id=cb.name.slice('ex_multi_'.length)
        const maxInp=exList.querySelector(`input[name="ex_max_${id}"]`)
        if(maxInp){
          maxInp.disabled=!cb.checked
          maxInp.required=cb.checked
          if(cb.checked&&(!+maxInp.value||+maxInp.value<2))maxInp.value='5'
          maxInp.closest('.extraMaxFld')?.classList.toggle('isOff',!cb.checked)
        }
      }
    })
    if(exList)exList.addEventListener('click',e=>{
      const rm=e.target.closest('[data-remove-extra]')
      if(!rm)return
      rm.closest('.extraPriceRow')?.remove()
      setDirty(true)
    })
  }
  form.oninvalid=e=>{const el=e.target.closest('details');if(el)el.open=true}
  form.addEventListener('invalid',form.oninvalid,true)
  submitForm(form,'Сохраняем…',async v=>{
    const draft=structuredClone(c)
    if(editPrice){
      const roomEls=$$('#roomsList .roomCardEdit',form)
      const prevById=new Map(c.rooms.map(r=>[r.id,r]))
      draft.rooms=roomEls.map(el=>{
        const id=el.dataset.roomid
        const prev=prevById.get(id)
        const photo=String(v[id+'-photo']||prev?.photo||'steam').trim()
        const prevGal=Array.isArray(prev?.gallery)&&prev.gallery.length?[...prev.gallery]:[photo]
        const gallery=prev&&prev.photo===photo?prevGal:[photo,...prevGal.filter(s=>s!==photo)].slice(0,8)
        return {
          id,
          name:String(v[id+'-name']||'').trim(),
          feature:String(v[id+'-feature']||'').trim(),
          description:String(v[id+'-description']||'').trim(),
          features:String(v[id+'-features']||'').split('\n').map(s=>s.trim()).filter(Boolean),
          photo,
          gallery,
          min:+v[id+'-min'],
          weekMin:+v[id+'-weekMin'],
          weekday:+v[id+'-weekday'],
          eveningRate:+v[id+'-eveningRate'],
          weekend:+v[id+'-weekend'],
          capacity:+v[id+'-capacity'],
          included:+v[id+'-included'],
          extraGuest:+v[id+'-extraGuest'],
          enabled:!!v[id+'-enabled'],
          allowsHot:!!v[id+'-allowsHot'],
          tour:id==='lake'?!!v['lake-tour']:Boolean(prev?.tour)
        }
      })
      const rows=$$('#extrasList .extraPriceRow',form)
      draft.extras=rows.map(row=>{
        const id=row.dataset.exid
        return {
          id,
          title:String(v['ex_title_'+id]||'').trim(),
          price:+v['ex_price_'+id],
          max:id==='hot'?1:(v['ex_multi_'+id]?Math.max(2,Math.min(20,+(v['ex_max_'+id]||5))):1),
          detail:String(v['ex_detail_'+id]||'').trim()
        }
      })
    }else{
      for(const k of ['name','headline','address','map','phone','about','locationNote','timezone'])draft[k]=v[k]
      const pc=parseCoords(v.coords)||parseCoords(v.map);if(pc)draft.coords=pc;else delete draft.coords
      for(const k of ['open','close','evening','lead','clean','hotLead','horizon'])draft[k]=+v[k]
      draft.specialDays=v.specialDays.split(/[,\s;]+/g).filter(Boolean)
      draft.closedDays=weekdays.map((_,k)=>k).filter(k=>!!v['day'+k])
      draft.promo={
        enabled:!!v['promo-enabled'],
        code:String(v['promo-code']||'').trim().toUpperCase(),
        percent:Math.max(1,Math.min(50,+(v['promo-percent']||10))),
        label:String(v['promo-label']||'').trim()
      }
      draft.reviews={
        ...(draft.reviews||{items:[]}),
        enabled:!!v['reviews-enabled'],
        rating:Math.max(1,Math.min(5,Math.round(Number(v['reviews-rating']||4.9)*10)/10)),
        count:Math.max(0,Math.round(Number(v['reviews-count']||0))),
        source:String(v['reviews-source']||'').trim()
      }
      draft.loyalty=normalizeLoyalty({
        enabled:!!v['loyalty-enabled'],
        percent:+v['loyalty-percent'],
        maxRedeemPercent:+v['loyalty-maxRedeemPercent'],
        welcomeBonus:+v['loyalty-welcomeBonus'],
        minOrder:+v['loyalty-minOrder'],
        earnOnExtras:!!v['loyalty-earnOnExtras'],
        earnOnPromo:!!v['loyalty-earnOnPromo'],
        earnOnWeekend:!!v['loyalty-earnOnWeekend']
      })
    }
    await api('owner/settings',{version:data.version,config:draft})
    setDirty(false);scope='all'
    await refresh()
    toast(editPrice?'Изменения сохранены. Старые брони сохранили свои цены.':'Настройки сохранены')
  })
}

const KB_TEMPLATES={
  kids:{category:'Дети и семья',triggers:'дети, ребенок, малыш, с детьми, детский, коляска',reply:'С детьми к нам можно и удобно. В каждой бане тёплая комната отдыха, а температуру парной подстроим под семью. Дети до 7 лет посещают баню бесплатно.',action:'slots'},
  food:{category:'Еда и напитки',triggers:'еда, напитки, собой, алкоголь, шашлык, мангал, поесть',reply:'Свою еду и безалкогольные напитки можно принести с собой без пробкового сбора. Травяной чай и посуда уже входят в стоимость, рядом есть мангальная зона.',action:'none'},
  parking:{category:'Парковка и заезд',triggers:'парковка, машина, стоянка, авто, шлагбаум',reply:'На территории есть бесплатная закрытая парковка прямо у входа. После подтверждения брони менеджер пришлёт точку заезда.',action:'contacts'},
  pets:{category:'С животными',triggers:'собака, питомец, животн, кот, кошка, с собакой',reply:'Посещение с небольшими питомцами возможно по предварительному согласованию с менеджером.',action:'manager'},
  payment:{category:'Предоплата и оплата',triggers:'предоплата, оплата, картой, наличные, перевод, сбп, чек',reply:'Онлайн-оплаты в приложении нет · расчёт проходит на месте картой, по СБП или наличными. Итоговую сумму вы видите заранее.',action:'none'},
  custom:{category:'Своя тема',triggers:'ключевое слово 1, ключевое слово 2',reply:'',action:'none'}
}
function kbBlockHtml(blk,idx){
  const id=esc(blk.id)
  const tr=Array.isArray(blk.triggers)?blk.triggers.join(', '):String(blk.triggers||'')
  const act=blk.action||'none'
  return `<div class="kbCard" data-kbid="${id}">
    <div class="kbCardTop">
      <span class="kbIndex">Блок ${idx+1}</span>
      <label class="ck kbToggle"><input type="checkbox" name="kb_on_${id}" ${blk.enabled!==false?'checked':''}><span>Включён</span></label>
      <button type="button" class="outline danger kbDelBtn" data-remove-kb="${id}" aria-label="Удалить блок">${i('close',14)} Убрать</button>
    </div>
    <div class="pair">
      ${field('Тема / категория','kb_cat_'+id,blk.category||'','text','required maxlength="48" placeholder="Например, С детьми"')}
      ${select('Кнопка под ответом','kb_act_'+id,
        option('none','Без кнопки',act==='none')+
        option('slots','Подобрать свободное время',act==='slots')+
        option('manager','Написать / позвонить менеджеру',act==='manager')+
        option('contacts','Контакты и карта',act==='contacts')+
        option('mine','Мои брони',act==='mine'))}
    </div>
    <label class="field">Если гость пишет слова <em>через запятую · падежи и окончания понимает сам</em>
      <input name="kb_trig_${id}" type="text" required maxlength="320" placeholder="дети, ребенок, малыш, коляска" value="${esc(tr)}">
    </label>
    <label class="field">Что отвечает помощник
      <textarea name="kb_reply_${id}" required maxlength="600" rows="2" placeholder="Короткий и понятный ответ для гостя">${esc(blk.reply||'')}</textarea>
    </label>
  </div>`
}
function assistantBuilder(){
  const c=data.config
  const a=normalizeAssistant(c.assistant)
  const loy=normalizeLoyalty(c.loyalty)
  const activeRooms=c.rooms.filter(r=>r.enabled)
  const dbLinks=`<fieldset class="roomEdit kbDbBox">
    <h2>Что помощник уже знает из вашей базы</h2>
    <p class="sub">Эти разделы подключены автоматически. Помощник сам сверяется с реальным расписанием, тарифами и настройками клуба.</p>
    <div class="kbDbGrid">
      <button type="button" class="kbDbTile" data-act="tab" data-value="prices">
        <b>Бани и вместимость</b>
        <span>${activeRooms.length} ${activeRooms.length===1?'баня':activeRooms.length<5?'бани':'бань'} · до ${Math.max(...activeRooms.map(r=>r.capacity),1)} чел.</span>
      </button>
      <button type="button" class="kbDbTile" data-act="tab" data-value="calendar">
        <b>Живое расписание</b>
        <span>${hhmm(c.open*60)}–${hhmm(c.close*60)} · уборка ${c.clean} мин</span>
      </button>
      <button type="button" class="kbDbTile" data-act="tab" data-value="prices">
        <b>Тарифы и допы</b>
        <span>${c.extras.length} ${c.extras.length===1?'доп. услуга':c.extras.length<5?'доп. услуги':'доп. услуг'}</span>
      </button>
      <button type="button" class="kbDbTile" data-act="tab" data-value="options">
        <b>Баллы, промо и контакты</b>
        <span>${loy.enabled?`кэшбэк ${loy.percent}%`:'баллы выкл.'}${c.promo?.enabled&&c.promo.code?` · ${esc(c.promo.code)}`:''}</span>
      </button>
    </div>
  </fieldset>`

  const managerBox=`<fieldset class="roomEdit">
    <h2>Связь с живым менеджером</h2>
    <p class="sub">Кнопки «Написать в Telegram» и «Позвонить» закреплены вверху чата помощника и появляются в ответе, если гость задал нестандартный вопрос.</p>
    <div class="pair">
      ${field('Telegram менеджера','asst-managerTg',a.managerTelegram,'text','maxlength="64" placeholder="@username или ссылка t.me"')}
      ${field('Телефон менеджера (если пусто · телефон клуба)','asst-managerPhone',a.managerPhone,'tel','maxlength="30" placeholder="+7 (999) 000-00-00"')}
    </div>
  </fieldset>`

  const introBox=`<fieldset class="roomEdit">
    <h2>Приветствие и быстрые подсказки</h2>
    <p class="sub">Первое сообщение бота при открытии чата и кнопки-подсказки, по которым гость может нажать без набора текста.</p>
    ${area('Приветствие помощника','asst-greeting',a.greeting,280)}
    <label class="field">Быстрые вопросы под чатом <em>по одному в строке, до 6 штук</em>
      <textarea name="asst-suggestions" maxlength="520" rows="4">${esc(a.suggestions.join('\n'))}</textarea>
    </label>
  </fieldset>`

  const blocksBox=`<fieldset class="roomEdit">
    <div class="row kbHeadRow">
      <div><h2>Кубики знаний (конструктор Lego)</h2><p class="sub">Добавляйте ответы на частые вопросы гостей. Выберите готовый шаблон или создайте свой блок.</p></div>
    </div>
    <div class="kbTplRow" role="group" aria-label="Добавить шаблон блока">
      <button type="button" class="light kbTplBtn" data-add-kb="kids">+ С детьми</button>
      <button type="button" class="light kbTplBtn" data-add-kb="food">+ Еда и напитки</button>
      <button type="button" class="light kbTplBtn" data-add-kb="parking">+ Парковка</button>
      <button type="button" class="light kbTplBtn" data-add-kb="pets">+ С животными</button>
      <button type="button" class="light kbTplBtn" data-add-kb="payment">+ Оплата</button>
      <button type="button" class="outline kbTplBtn" data-add-kb="custom">+ Свой блок</button>
    </div>
    <div id="kbBlocksList" class="flow">${a.blocks.map((blk,idx)=>kbBlockHtml(blk,idx)).join('')}</div>
  </fieldset>`

  const sandboxBox=`<fieldset class="roomEdit kbSandbox">
    <h2>Проверить помощника прямо сейчас</h2>
    <p class="sub">Введите любой вопрос гостя · проверка идёт по вашим текущим кубикам ещё до нажатия «Сохранить».</p>
    <div class="kbTestRow">
      <input type="text" id="kbTestInput" placeholder="Например: Можно ли приехать с детьми?" maxlength="300">
      <button type="button" class="solid" id="kbTestRun">Проверить</button>
    </div>
    <div id="kbTestOut" class="kbTestOut" hidden></div>
  </fieldset>`

  $('#board').innerHTML=`<div class="ownerTitle"><h1>Настройка помощника</h1></div>
    <form class="settingsForm" id="assistantForm"><div class="roomEdits">${dbLinks}${managerBox}${blocksBox}${introBox}${sandboxBox}</div>
    <div class="savePanel"><div><h3>Сохранить помощника</h3>
      <p class="sub">Обновлённые блоки знаний и кнопки менеджера сразу заработают у гостей в Telegram и на сайте.</p>
      <p class="error" role="alert"></p><button class="solid wide" type="submit">Сохранить</button>
    </div></div></form>`

  const form=$('#assistantForm')
  const kbList=$('#kbBlocksList',form)
  setDirty(false)
  form.oninput=()=>{setDirty(true)}

  function readAssistantDraft(){
    const fd=new FormData(form), v=Object.fromEntries(fd)
    const cards=$$('.kbCard',kbList)
    const blocks=cards.map(card=>{
      const id=card.dataset.kbid
      return {
        id,
        category:String(v['kb_cat_'+id]||'').trim(),
        triggers:String(v['kb_trig_'+id]||'').split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean),
        reply:String(v['kb_reply_'+id]||'').trim(),
        action:String(v['kb_act_'+id]||'none'),
        enabled:!!v['kb_on_'+id]
      }
    })
    return normalizeAssistant({
      greeting:v['asst-greeting'],
      managerTelegram:v['asst-managerTg'],
      managerPhone:v['asst-managerPhone'],
      suggestions:String(v['asst-suggestions']||'').split('\n').map(s=>s.trim()).filter(Boolean),
      blocks
    })
  }

  for(const tplBtn of $$('[data-add-kb]',form)){
    tplBtn.onclick=()=>{
      const cur=$$('.kbCard',kbList)
      if(cur.length>=30)return toast('Максимум 30 блоков знаний')
      const tpl=KB_TEMPLATES[tplBtn.dataset.addKb]||KB_TEMPLATES.custom
      const id='kb_'+Math.random().toString(36).slice(2,8)
      kbList.insertAdjacentHTML('beforeend',kbBlockHtml({id,category:tpl.category,triggers:tpl.triggers,reply:tpl.reply,action:tpl.action,enabled:true},cur.length))
      setDirty(true)
      kbList.lastElementChild?.scrollIntoView({behavior:'smooth',block:'center'})
      kbList.lastElementChild?.querySelector('input[type="text"]')?.focus({preventScroll:true})
    }
  }
  kbList.addEventListener('click',e=>{
    const rm=e.target.closest('[data-remove-kb]')
    if(!rm)return
    rm.closest('.kbCard')?.remove()
    $$('.kbCard .kbIndex',kbList).forEach((el,k)=>{el.textContent='Блок '+(k+1)})
    setDirty(true)
  })

  const runTest=async()=>{
    const inpEl=$('#kbTestInput',form), outEl=$('#kbTestOut',form), btnEl=$('#kbTestRun',form)
    const qText=String(inpEl?.value||'').trim()
    if(!qText){inpEl?.focus();return}
    changeLabel(btnEl,'Проверяем…')
    try{
      const draftAsst=readAssistantDraft()
      const res=await api('assistant',{text:qText,reset:true,previewConfig:{assistant:draftAsst}})
      outEl.hidden=false
      const srcBadge=res.matchedSource?`<span class="kbSrcBadge">${esc(res.matchedSource)}</span>`:''
      const picksNote=res.picks?.length?`<p class="dim">Предложено слотов из расписания: ${res.picks.length} (от ${rub(res.picks[0].total)})</p>`:''
      const mgrNote=(res.offerManager||res.action==='manager')?'<p class="dim">+ Кнопки «Написать менеджеру в Telegram» и «Позвонить»</p>':''
      outEl.innerHTML=`${srcBadge}<p>${esc(res.text)}</p>${picksNote}${mgrNote}`
    }catch(err){
      outEl.hidden=false
      outEl.innerHTML=`<p class="error">${esc(err.message)}</p>`
    }finally{changeLabel(btnEl)}
  }
  $('#kbTestRun',form).onclick=runTest
  $('#kbTestInput',form).addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runTest()}})

  submitForm(form,'Сохраняем…',async()=>{
    const draft=structuredClone(c)
    draft.assistant=readAssistantDraft()
    await api('owner/settings',{version:data.version,config:draft})
    setDirty(false)
    await refresh()
    toast('Настройки помощника сохранены')
  })
}

function switchTab(name){
  if(name===current)return
  if(dirty){
    show(titleBar('Выйти без сохранения?')+`<div class="pad flow"><p>Вы изменили настройки. Можно вернуться и сохранить их.</p>
      ${b('discard','Выйти без сохранения','outline danger',`data-value="${name}"`)}${b('close','Вернуться к изменениям','solid')}</div>`)
    return
  }
  current=name
  window.scrollTo({top:0,behavior:'instant'})
  page()
  if(name==='calendar')refresh(true)
}

function clubLinks(){
  const c=data.config
  const slug=globalThis.__HVOYA_CLUB_SLUG__
  if(slug){
    return {
      tg:`https://t.me/hvoya_banya_bot/app?startapp=c_${encodeURIComponent(slug)}`,
      web:`https://p64bit.github.io/hvoya/?c=${encodeURIComponent(slug)}`,
      tok:'c_'+slug
    }
  }
  const tok=encodePreset({
    n:c.name, h:c.headline, a:c.address, ph:c.phone, m:c.map,
    r1:c.rooms[0]?.name, p1:c.rooms[0]?.weekday,
    r2:c.rooms[1]?.name, p2:c.rooms[1]?.weekday,
    r3:c.rooms[2]?.name, p3:c.rooms[2]?.weekday,
    ht:c.extras.find(e=>e.id==='hot')?.price,
    pc:c.promo?.enabled?c.promo.code:'', pp:c.promo?.enabled?c.promo.percent:undefined,
    rt:c.reviews?.enabled?c.reviews.rating:undefined, rc:c.reviews?.enabled?c.reviews.count:undefined,
    t:c.rooms[0]?.tour===false?0:1
  })
  const tg=`https://t.me/hvoya_banya_bot/app${tok?'?startapp='+tok:''}`
  const web=`https://p64bit.github.io/hvoya/${tok?'?p='+tok:''}`
  return {tg,web,tok}
}
function openQrModal(mode='tg'){
  const c=data.config, links=clubLinks()
  const url=mode==='web'?links.web:links.tg
  const svg=qrSvg(url,{fg:'#141518',bg:'#ffffff',margin:4})
  show(titleBar('QR-код для гостей')+`<div class="pad flow qrModal">
    <div class="modeTabs qrModeTabs">
      <button type="button" data-qrmode="tg" class="${mode==='tg'?'on':''}">Telegram Mini App</button>
      <button type="button" data-qrmode="web" class="${mode==='web'?'on':''}">Веб-ссылка</button>
    </div>
    <div class="qrCard">
      <div class="qrFrame">${svg}</div>
      <strong>${esc(c.name)}</strong>
      <span>Онлайн-запись · живое расписание · расчёт стоимости</span>
    </div>
    <p class="dim qrUrlText">${esc(url)}</p>
    <div class="pair">
      <button type="button" class="solid" id="dlQrSvg">${i('download',17)} Скачать SVG</button>
      <button type="button" class="outline" id="printQrTent">${i('ext',17)} Табличка для печати</button>
    </div>
  </div>`,'smallDialog')
  for(const btn of $$('[data-qrmode]',dlg))btn.onclick=()=>openQrModal(btn.dataset.qrmode)
  $('#dlQrSvg',dlg).onclick=()=>{
    const blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download=`qr-${mode}-${c.name.replace(/[^a-zа-яё0-9]+/gi,'-')}.svg`;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
    toast('QR-код сохранён в SVG')
  }
  $('#printQrTent',dlg).onclick=()=>{
    const tent=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>QR · ${esc(c.name)}</title><style>body{margin:0;display:grid;place-items:center;min-height:100vh;font:400 16px/1.4 system-ui,sans-serif;background:#F6F5F2;color:#121315}.tent{width:340px;padding:32px 26px;border-radius:24px;background:#fff;border:2px solid #141518;text-align:center}svg{width:240px;height:240px;display:block;margin:16px auto}h1{margin:0;font-size:28px;color:#141518}p{margin:8px 0 0;color:#6C6F75}@media print{body{background:#fff}.tent{box-shadow:none}}</style></head><body><div class="tent"><h1>${esc(c.name)}</h1><p>Наведите камеру, чтобы выбрать баню и свободное время</p>${svg}<p style="font-size:13px">${mode==='tg'?'Открывается прямо в Telegram':'Открывается по ссылке без установки'}</p></div><script>window.onload=()=>setTimeout(()=>window.print(),250)</script></body></html>`
    const blobUrl=URL.createObjectURL(new Blob([tent],{type:'text/html;charset=utf-8'}))
    window.open(blobUrl,'_blank','noopener')
    setTimeout(()=>URL.revokeObjectURL(blobUrl),15000)
  }
}

let actionBusy=false
onAction(async(act,btn)=>{
  const {value,id,room,minute,step}=btn.dataset
  if(act==='logout'){
    if(actionBusy)return
    actionBusy=true
    try{await api('logout',{});setDirty(false);return login()}finally{actionBusy=false}
  }
  if(act==='ownerHome'){
    if(current!=='calendar')return switchTab('calendar')
    selected=today;searchQuery='';window.scrollTo({top:0,behavior:'smooth'})
    return calendarPage()
  }
  if(act==='tab')return switchTab(value)
  if(act==='discard'){setDirty(false);close();return switchTab(value)}
  if(act==='sync'){
    if(actionBusy)return
    actionBusy=true
    try{return await refresh()}finally{actionBusy=false}
  }
  if(act==='exportCsv')return exportCsv()
  if(act==='clearSearch'){searchQuery='';return calendarPage()}
  if(act==='openPending')return openPendingModal()
  if(act==='notifyBotEntry'&&id){
    const x=data.entries.find(r=>r.id===id)
    if(!x)return
    const dS=dayOf(x.date), bot=data.tgBot||'hvoya_banya_bot'
    const obj={id:x.id,r:x.roomName,d:dateLabel(x.date),tm:`${hhmm(x.from-dS)}–${hhmm(x.end-dS)}`,p:x.people,t:x.total,n:x.name||'',c:x.phone||x.telegram||''}
    const bytes=new TextEncoder().encode(JSON.stringify(obj))
    let bin='';for(const bt of bytes)bin+=String.fromCharCode(bt)
    const tok=btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
    return openExternalUrl('https://t.me/'+bot+'?start=lead_'+tok)
  }
  if(act==='demoLead'){
    if(actionBusy)return
    actionBusy=true;changeLabel(btn,'Создаём…')
    try{
      const created=await api('owner/demo-lead',{date:selected})
      searchQuery='';scope='all';channelScope='all'
      if(created?.date)selected=created.date
      close()
      await refresh()
      toast(`Новая заявка: ${created?.name||'Гость'} (${created?.roomName||''}) · нужно позвонить!`)
    }finally{actionBusy=false;if(btn?.isConnected)changeLabel(btn)}
    return
  }
  if(act==='seedDemo'){
    if(actionBusy)return
    actionBusy=true;changeLabel(btn,'Заполняем…')
    try{
      const res=await api('owner/seed',{date:selected})
      searchQuery='';scope='all';channelScope='all'
      await refresh()
      toast(res.added?'Добавлено записей для примера: '+res.added:'Примерные записи уже есть в расписании')
    }finally{actionBusy=false;if(btn?.isConnected)changeLabel(btn)}
    return
  }
  if(act==='resetDemo'){
    show(writePanel('Сбросить демо-данные?','<p>Удалятся тестовые записи, перерывы и загруженные фото для этого демо. Базовые тарифы и фото восстановятся.</p>','Сбросить демо'))
    submitForm($('#actionForm'),'Сбрасываем…',async()=>{
      await api('owner/reset',{})
      searchQuery='';scope='all';channelScope='all'
      await updateDone('Демо очищено')
    })
    return
  }
  if(act==='toggleTheme'){
    const next=toggleTheme()
    const tb=$('.themeBtn')
    if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',21);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
    toast(next==='dark'?'Включена тёмная тема':'Включена светлая тема')
    return
  }
  if(act==='exportVenueJson'){
    const jsonStr=JSON.stringify(data.config,null,2)
    const blob=new Blob([jsonStr],{type:'application/json;charset=utf-8'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download='venue.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),3000)
    toast('Файл venue.json скачан')
    return
  }
  if(act==='showQr'){openQrModal('tg');return}
  if(act==='copyClubTg'||act==='copyClubWeb'){
    const {tg,web}=clubLinks()
    const link=act==='copyClubTg'?tg:web
    return copyText(link,act==='copyClubTg'?'TG-ссылка клуба скопирована':'Веб-ссылка клуба скопирована',link)
  }
  if(act==='openFullSite'){return openExternalUrl(new URL(pageHref('owner'),location.href).href)}
  if(act==='copyGuestLink'){
    const link=new URL(pageHref(),location.href).href
    return copyText(link,'Ссылка для гостей скопирована',link)
  }
  if(act==='view'){view=value;return calendarPage()}
  if(act==='calendar'){month=selected;return openCalendar()}
  if(act==='month'){month=addMonth(month,+step);return openCalendar()}
  if(act==='pickCalDay'&&value){
    selected=value
    calendarPage()
    if(matchMedia('(max-width:980px)').matches){
      $('.monthDetail')?.scrollIntoView({behavior:'smooth',block:'start'})
    }
    return
  }
  if(act==='pickDetailRoom'&&value){
    dayDetailRoom=value
    return calendarPage()
  }
  if(act==='dayDetailMode'&&value){
    dayDetailMode=value
    return calendarPage()
  }
  if(act==='quickConfirm'&&id){
    const x=data.entries.find(r=>r.id===id)
    if(!x||actionBusy)return
    actionBusy=true;changeLabel(btn,'…')
    try{
      await api('owner/change',{id:x.id,action:'confirm',revision:x.revision})
      await updateDone('Бронь подтверждена',x.date)
    }finally{actionBusy=false;if(btn?.isConnected)changeLabel(btn)}
    return
  }
  if(['day','today','prevDay','nextDay','openDay'].includes(act)){
    let d=value||today
    if(act==='nextDay'||act==='prevDay'){
      const dir=act==='nextDay'?1:-1
      d=view==='calendar'?addMonth(selected,dir):plusDay(selected,dir*(view==='week'?7:1))
    }
    selected=d<plusDay(today,-90)?plusDay(today,-90):d>plusDay(today,data.config.horizon)?plusDay(today,data.config.horizon):d
    if(act==='openDay')view='day'
    close();return calendarPage()
  }
  if(act==='newBlock')return newBlock()
  if(act==='new')return addVisit()
  if(act==='instant')return addVisit(room,+minute)
  if(act==='openEntry')return viewEntry(id)
  if(act==='entryBack')return viewEntry(focusEntry)
  if(act==='cancel')return cancel()
  if(act==='confirmEntry'){
    const x=data.entries.find(r=>r.id===focusEntry)
    if(!x||actionBusy)return
    actionBusy=true;changeLabel(btn,'Подтверждаем…')
    try{
      await api('owner/change',{id:x.id,action:'confirm',revision:x.revision})
      await updateDone('Бронь подтверждена',x.date)
    }finally{actionBusy=false;if(btn?.isConnected)changeLabel(btn)}
    return
  }
  if(act==='move')return addVisit(undefined,undefined,data.entries.find(x=>x.id===focusEntry))
})
setInterval(()=>{if(!document.hidden&&active&&current==='calendar'&&!dlg.open)refresh(true)},12000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active&&current==='calendar'&&!dlg.open)refresh(true)})
window.addEventListener('storage',e=>{if(e.key&&e.key.startsWith('hvoya-gh-demo:')&&active&&!dlg.open)refresh(true)})
matchMedia('(max-width:740px)').addEventListener('change',()=>{if(active&&current==='calendar'&&data&&!dlg.open)calendarPage()})
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=true}})
accessCheck().catch(errorPage)
function photos(){
  const target=[
    {slot:'hero',roomId:null,title:'Главная обложка сайта',hint:'Широкий кадр для соцсетей, презентации и экрана входа.',gallery:[]},
    ...data.config.rooms.map(r=>({
      slot:r.photo,
      roomId:r.id,
      title:r.name,
      hint:'Основная обложка + дополнительные фото в карточке этой бани (до 8 шт.).',
      gallery:Array.isArray(r.gallery)&&r.gallery.length?r.gallery:[r.photo]
    }))
  ]
  $('#board').innerHTML=`<div class="ownerTitle"><h1>Фотографии</h1></div>
    <div class="photoAdmin">${target.map(t=>`<section class="roomEdit" data-slot="${t.slot}" ${t.roomId?`data-room="${t.roomId}"`:''}>
      <h2>${esc(t.title)}</h2><img src="${mediaUrl(t.gallery[0]||t.slot,data.version)}" alt="${esc(t.title)}">
      <p class="sub">${t.hint}</p>
      <div class="photoPick"><label class="solid">Заменить обложку<input type="file" data-kind="cover" accept="image/jpeg,image/png,image/webp" aria-label="Заменить обложку · ${esc(t.title)}"></label>${b('choosePhoto','Из галереи','light')}${['hero','forest','large','steam'].includes(t.slot)?b('original','Вернуть образец','outline'):''}</div>
      ${t.roomId?`<div class="roomGalAdmin">
        <div class="row"><strong>Фото в карточке бани (${t.gallery.length}/8)</strong><label class="outline addGalBtn">${i('plus',15)} Добавить фото<input type="file" data-kind="gallery" multiple accept="image/jpeg,image/png,image/webp" aria-label="Добавить фото в ${esc(t.title)}"></label></div>
        <div class="galThumbStrip">${t.gallery.map((sl,idx)=>`<div class="galThumb ${idx===0?'isMain':''}"><img src="${mediaUrl(sl,data.version)}" alt="Фото ${idx+1}">${idx===0?'<span class="galMainTag">Главное</span>':`<button type="button" class="galFirstBtn" data-first-photo="${esc(sl)}" aria-label="Сделать фото ${idx+1} главным" title="Сделать главным">★</button>`}${t.gallery.length>1?`<button type="button" class="galDelBtn" data-del-photo="${esc(sl)}" aria-label="Удалить фото ${idx+1}" title="Удалить фото">${i('close',13)}</button>`:''}</div>`).join('')}</div>
      </div>`:''}
      <p class="error" role="alert"></p>
    </section>`).join('')}</div>
    <p class="tableNote">Поддерживаются JPG, PNG и WebP до 15 МБ. Загруженные фото сразу появляются в карусели карточки бани у гостей.</p>`
  async function encodeFileToWebp(f,isHero=false){
    if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>15*1024*1024)throw new Error('Выберите JPG, PNG или WebP до 15 МБ')
    const bitmap=await createImageBitmap(f)
    const maxDim=globalThis.__HVOYA_API__?960:(isHero?2048:1440)
    const scale=Math.min(1,maxDim/bitmap.width,maxDim/bitmap.height)
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
    const dataUrl=canvas.toDataURL('image/webp',globalThis.__HVOYA_API__?.78:.86)
    if(!dataUrl.startsWith('data:image/webp'))throw new Error('Для загрузки фото откройте кабинет в Chrome или Edge')
    return dataUrl
  }
  for(const section of $$('.photoAdmin section')){
    const slot=section.dataset.slot, roomId=section.dataset.room||''
    const coverInput=$('input[data-kind="cover"]',section)
    const galInput=$('input[data-kind="gallery"]',section)
    const preview=(pic,reset)=>{
      show(writePanel(reset?'Вернуть исходное фото?':'Использовать это фото?',`<img class="previewShot" src="${pic}" alt="Предпросмотр"><p class="sub">Изменение увидят гости после обновления страницы.</p>`,'Сохранить фотографию'))
      submitForm($('#actionForm'),'Сохраняем…',async()=>{
        const isBuiltIn=['hero','forest','large','steam'].includes(slot)
        if(!reset&&roomId&&!isBuiltIn){
          await api('owner/photo',{action:'setCover',room:roomId,version:data.version,photo:pic})
        }else{
          await api('owner/photo',{slot,reset,version:data.version,photo:reset?undefined:pic})
        }
        await updateDone('Фотография изменена')
      })
    }
    const origBtn=$('[data-act=original]',section);if(origBtn)origBtn.onclick=()=>preview(urlOf('assets/'+slot+'.webp')+'?original=1',true)
    $('[data-act=choosePhoto]',section).onclick=()=>{
      const labels=['Баня у озера','Парная с окном','Сруб в лесу','Сауна с чаном']
      show(titleBar('Выберите образец')+`<div class="pad photoSamples">${target.map((t,idx)=>`<button type="button" data-sample="${t.slot}"><img src="${urlOf('assets/'+t.slot+'.webp')}?original=1" alt=""><span>${labels[idx]||esc(t.title)}</span></button>`).join('')}</div>`)
      for(const sample of $$('[data-sample]',dlg)){
        sample.onclick=async()=>{
          try{
            const r=await fetch(urlOf('assets/'+sample.dataset.sample+'.webp')+'?original=1')
            if(!r.ok)throw new Error('Не удалось получить фото')
            const dataUrl=await encodeFileToWebp(await r.blob(),slot==='hero')
            preview(dataUrl,false)
          }catch(e){close();formError(section,e.message)}
        }
      }
    }
    if(coverInput)coverInput.onchange=async()=>{
      const file=coverInput.files[0];coverInput.value='';if(!file)return
      try{preview(await encodeFileToWebp(file,slot==='hero'),false)}
      catch(e){formError(section,e.message||'Не удалось открыть фото')}
    }
    if(galInput&&roomId)galInput.onchange=async()=>{
      const files=[...galInput.files];galInput.value='';if(!files.length)return
      const curRoom=roomOf(data.config,roomId)
      const curLen=Array.isArray(curRoom?.gallery)&&curRoom.gallery.length?curRoom.gallery.length:1
      const slotsLeft=Math.max(0,8-curLen)
      if(!slotsLeft){formError(section,'В галерее этой бани уже максимум 8 фото');return}
      const picked=files.slice(0,slotsLeft)
      try{
        const urls=[]
        for(const f of picked)urls.push(await encodeFileToWebp(f,false))
        const body=urls.length===1
          ?`<img class="previewShot" src="${urls[0]}" alt="Новое фото"><p class="sub">Фото добавится в карусель карточки бани.</p>`
          :`<div class="multiPreviewGrid">${urls.map((u,idx)=>`<img src="${u}" alt="Фото ${idx+1}">`).join('')}</div><p class="sub">Будет добавлено фото: ${urls.length} шт.${files.length>slotsLeft?' (остальные не поместились в лимит 8 шт.)':''}</p>`
        show(writePanel(urls.length===1?'Добавить фото в галерею?':`Добавить ${urls.length} фото в галерею?`,body,urls.length===1?'Добавить в галерею':`Загрузить ${urls.length} фото`))
        submitForm($('#actionForm'),'Загружаем…',async()=>{
          let ver=data.version
          for(const u of urls){
            const res=await api('owner/photo',{action:'add',room:roomId,version:ver,photo:u})
            ver=res.version??(ver+1)
          }
          await updateDone(urls.length===1?'Фото добавлено в галерею':`Добавлено фото: ${urls.length}`)
        })
      }catch(e){formError(section,e.message||'Не удалось открыть фото')}
    }
    for(const firstBtn of $$('[data-first-photo]',section)){
      firstBtn.onclick=async()=>{
        if(firstBtn.disabled)return
        firstBtn.disabled=true
        try{
          await api('owner/photo',{action:'makeFirst',room:roomId,slot:firstBtn.dataset.firstPhoto,version:data.version})
          await updateDone('Главное фото обновлено')
        }catch(e){
          firstBtn.disabled=false
          formError(section,e.message)
        }
      }
    }
    for(const delBtn of $$('[data-del-photo]',section)){
      delBtn.onclick=()=>{
        const delSlot=delBtn.dataset.delPhoto
        show(writePanel('Удалить фото из галереи?',`<img class="previewShot" src="${mediaUrl(delSlot,data.version)}" alt="Фото"><p class="sub">Фото исчезнет из карточки бани.</p>`,'Удалить фото'))
        submitForm($('#actionForm'),'Удаляем…',async()=>{
          await api('owner/photo',{action:'remove',room:roomId,slot:delSlot,version:data.version})
          await updateDone('Фото удалено из галереи')
        })
      }
    }
  }
}

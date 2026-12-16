import {$,$$,esc,button as b,iconBtn,brand,api,show,titleBar,dlg,toast,copyText,close,setDialogHook,calendar,addMonth,when,shortDate,errorPage,onAction,prettyPhone,urlOf,rootPath,mediaUrl,pageHref} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateOf,plusDay,dateLabel,weekDay,guests,hours,hhmm,rub,least,maxParty,roomOf,minimum,slots,quote,weekend,dayOf,plural} from './domain.mjs'
import {createBooking,loadProfile,receiptCount} from './booking.mjs'
import {initTma,syncBackButton,hideMainButton,isTma,currentTheme,toggleTheme,haptic,onThemeChange,openExternalUrl} from './tma.mjs'

const app=$('#app')
const LIVE_CLIPS=new Set(['steam','forest','large'])
let data, version, today, pick=null, install=null, lastAnimKey='', mounted=false
let activeMediaKey='', lastCarKey='', prevTotal=null
let motionPaused=matchMedia('(prefers-reduced-motion: reduce)').matches
let sel={room:'',date:'',people:2,duration:2,start:null,blocks:[],cleared:false,photoIdx:0,extras:{}}

const ctx={
  data:()=>data,
  defaults:()=>({date:sel.date,people:sel.people,duration:sel.duration}),
  refresh:()=>load(false),
  pick:openPicker,
  openPicker,
  goTo,
  tour:()=>import('./tour.mjs').then(m=>m.openTour(ctx,book))
}
const book=createBooking(ctx)
let chatInst=null
const loadChat=async()=>chatInst||(chatInst=(await import('./chat.mjs')).createChat(ctx,book))
const img=id=>mediaUrl(id,data?.version)
const liveClip=id=>(LIVE_CLIPS.has(id)&&data?.config?.rooms?.[0]?.tour!==false&&!globalThis.__HVOYA_PHOTO__?.(id)&&!data?.customCovers?.includes(id))?urlOf('assets/'+id+'.mp4')+(data?.version?'?v='+data.version:''):''
const labels={date:'Выберите дату',people:'Количество гостей',duration:'Длительность'}

function roomGallery(r){
  const g=Array.isArray(r?.gallery)&&r.gallery.length?r.gallery:[r?.photo]
  return g.filter(Boolean)
}
function ratingLine(c){
  const rv=c.reviews
  if(!rv?.enabled||!rv.rating)return ''
  const cnt=rv.count?` · ${rv.count} ${plural(rv.count,'оценка','оценки','оценок')}`:''
  const src=rv.source?` · ${esc(rv.source)}`:''
  return `<div class="clubRating" aria-label="Рейтинг ${Number(rv.rating).toFixed(1)} из 5"><b>★ ${Number(rv.rating).toFixed(1)}</b><span>${cnt}${src}</span></div>`
}
const savedBookingCount=()=>receiptCount()
function syncTabBadge(){
  const n=savedBookingCount(), el=$('#tabMineCount')
  if(!el)return
  el.textContent=n>9?'9+':String(n)
  el.hidden=n===0
}

onThemeChange(next=>{
  const tb=$('.themeBtn')
  if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',20);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
})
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

function validStartsFor(r,date,dur,extraBusy=[]){
  const c=data.config
  try{return slots(c,extraBusy.length?[...data.busy,...extraBusy]:data.busy,{room:r.id,date,people:sel.people,duration:dur,extras:sel.extras},data.now)}
  catch{return []}
}

function busyFromBlocks(r,date,blocks){
  const c=data.config, day=dayOf(date)
  return blocks.map(blk=>({room:r.id,from:day+blk.start,to:day+blk.start+blk.duration*60+c.clean}))
}

function isBlockValid(r,date,start,dur,otherBlocks=[]){
  const c=data.config, minD=minimum(c,r,date), maxD=(c.close-c.open)
  if(dur<minD||dur>maxD)return false
  return validStartsFor(r,date,dur,busyFromBlocks(r,date,otherBlocks)).includes(start)
}

function syncPrimaryFromBlocks(){
  sel.blocks.sort((a,b)=>a.start-b.start)
  if(sel.blocks.length){
    const last=sel.blocks[sel.blocks.length-1]
    sel.start=sel.blocks[0].start
    sel.duration=last.duration
    sel.cleared=false
  }else{
    sel.start=null
  }
}

// Distinguishes exact reason why an hour is unavailable: 'past' | 'busy' | 'clean' | ''
function hourBlockKind(r,date,m){
  const c=data.config, day=dayOf(date), from=day+m, end=from+60
  const prep=sel.extras.hot?Math.max(c.lead,c.hotLead):c.lead
  if(from<data.now+prep)return 'past'
  let cleanOnly=false
  for(const e of data.busy){
    if(e.room!==r.id)continue
    if(from<e.to&&end>e.from){
      const realEnd=Math.max(e.from,e.to-c.clean)
      if(from<realEnd&&end>e.from)return 'busy'
      cleanOnly=true
    }
  }
  return cleanOnly?'clean':''
}

function clampSelection(autoPickSlot=true){
  const c=data.config, r=activeRoom()
  if(!r)return []
  sel.room=r.id
  const gal=roomGallery(r)
  sel.photoIdx=Math.max(0,Math.min(sel.photoIdx,gal.length-1))
  if(!sel.date||sel.date<today||sel.date>plusDay(today,c.horizon)||c.closedDays.includes(weekDay(sel.date))){
    sel.date=today
    for(let k=0;k<14;k++){
      const d=plusDay(today,k)
      if(d<=plusDay(today,c.horizon)&&!c.closedDays.includes(weekDay(d))){sel.date=d;break}
    }
  }
  sel.people=Math.max(1,Math.min(sel.people,r.capacity))
  const minD=minimum(c,r,sel.date), maxD=(c.close-c.open)
  sel.duration=Math.max(minD,Math.min(sel.duration,maxD))
  if(!r.allowsHot)delete sel.extras.hot

  // Re-validate existing blocks against current busy/room/date
  const validKept=[]
  for(const blk of sel.blocks){
    const d=Math.max(minD,Math.min(blk.duration,maxD))
    if(isBlockValid(r,sel.date,blk.start,d,validKept))validKept.push({start:blk.start,duration:d})
  }
  sel.blocks=validKept

  let avail=validStartsFor(r,sel.date,sel.duration)

  if(!avail.length&&autoPickSlot&&!sel.cleared&&sel.date===today&&!sel.blocks.length){
    for(let k=1;k<=7;k++){
      const nd=plusDay(today,k)
      if(nd>plusDay(today,c.horizon))break
      const ndur=Math.max(minimum(c,r,nd),sel.duration)
      const nxt=validStartsFor(r,nd,ndur)
      if(nxt.length){
        sel.date=nd; sel.duration=ndur; avail=nxt; break
      }
    }
  }

  const wholeAvail=avail.filter(m=>m%60===0)
  if(!sel.blocks.length&&autoPickSlot&&!sel.cleared&&avail.length){
    sel.blocks=[{start:(wholeAvail[0]??avail[0]),duration:sel.duration}]
  }
  syncPrimaryFromBlocks()
  return avail
}

function dayStatusForRoom(d,r){
  const c=data.config
  if(c.closedDays.includes(weekDay(d)))return 'closed'
  const dur=Math.max(minimum(c,r,d),sel.duration)
  const n=validStartsFor(r,d,dur).length
  return n===0?'busy':n<=4?'few':'free'
}

function renderDateCarouselHTML(r){
  const c=data.config, totalDays=Math.min(14,c.horizon+1)
  const days=Array.from({length:totalDays},(_,k)=>plusDay(today,k))
  if(!days.includes(sel.date))days.push(sel.date)
  days.sort()
  return days.map(d=>{
    const st=dayStatusForRoom(d,r), closed=st==='closed', isSpec=!closed&&c.specialDays.includes(d)
    const lbl=d===today?'Сег':dateLabel(d,{weekday:'short'})
    const tip=closed?'Выходной день клуба':isSpec?'Праздничный тариф':dateLabel(d)
    return b('pickDay',`<span>${lbl}</span><b>${Number(d.slice(-2))}</b>${!closed?`<i class="stripDot ${st}" aria-hidden="true"></i>`:''}`,(sel.date===d?'on ':'')+'st-'+st+(isSpec?' isSpecial':''),`data-value="${d}" aria-label="${dateLabel(d)}${closed?', выходной':isSpec?', праздничный тариф':''}" title="${tip}" aria-selected="${sel.date===d}" ${closed?'disabled':''}`)
  }).join('')
}

function findNextFreeDate(r,fromDate,dur){
  const c=data.config, maxD=plusDay(today,c.horizon)
  for(let k=1;k<=Math.min(30,c.horizon);k++){
    const nd=plusDay(fromDate,k)
    if(nd>maxD)break
    if(c.closedDays.includes(weekDay(nd)))continue
    const ndur=Math.max(minimum(c,r,nd),dur)
    if(validStartsFor(r,nd,ndur).length)return nd
  }
  return ''
}

function canExtendHour(r,m){
  const c=data.config, maxD=(c.close-c.open)
  const rightIdx=sel.blocks.findIndex(b=>b.start+b.duration*60===m)
  const leftIdx=sel.blocks.findIndex(b=>b.start-60===m)
  if(rightIdx>=0&&leftIdx>=0){
    const mergedDur=sel.blocks[rightIdx].duration+1+sel.blocks[leftIdx].duration
    const others=sel.blocks.filter((_,k)=>k!==rightIdx&&k!==leftIdx)
    return mergedDur<=maxD&&isBlockValid(r,sel.date,sel.blocks[rightIdx].start,mergedDur,others)
  }
  if(rightIdx>=0){
    const blk=sel.blocks[rightIdx], others=sel.blocks.filter((_,k)=>k!==rightIdx)
    return blk.duration<maxD&&isBlockValid(r,sel.date,blk.start,blk.duration+1,others)
  }
  if(leftIdx>=0){
    const blk=sel.blocks[leftIdx], others=sel.blocks.filter((_,k)=>k!==leftIdx)
    return blk.duration<maxD&&m>=c.open*60&&isBlockValid(r,sel.date,m,blk.duration+1,others)
  }
  return false
}

function findNewBlockForHour(r,m,otherBlocks=sel.blocks){
  const c=data.config, minD=minimum(c,r,sel.date)
  const availMin=validStartsFor(r,sel.date,minD,busyFromBlocks(r,sel.date,otherBlocks))
  if(availMin.includes(m))return {start:m,duration:minD}
  const covering=availMin.filter(s=>s%60===0&&m>=s&&m<s+minD*60)
  if(covering.length)return {start:covering[covering.length-1],duration:minD}
  return null
}

function blocksToHourSet(blocks){
  const s=new Set()
  for(const blk of blocks){
    for(let k=0;k<blk.duration;k++)s.add(blk.start+k*60)
  }
  return s
}

function blocksEqual(a,b){
  if(a.length!==b.length)return false
  for(let k=0;k<a.length;k++){
    if(a[k].start!==b[k].start||a[k].duration!==b[k].duration)return false
  }
  return true
}

function normalizeHoursToBlocks(r,date,hourSet,{autoExpandMin=false}={}){
  const c=data.config, minD=minimum(c,r,date), maxD=c.close-c.open
  const sorted=[...hourSet].filter(m=>m>=c.open*60&&m<c.close*60&&!hourBlockKind(r,date,m)).sort((a,b)=>a-b)
  const runs=[]
  for(const m of sorted){
    const last=runs[runs.length-1]
    if(last&&last.start+last.duration*60===m&&last.duration<maxD)last.duration+=1
    else runs.push({start:m,duration:1})
  }
  const valid=[]
  for(const run of runs){
    let s=run.start, d=run.duration
    if(d>=minD){
      while(d>=minD&&!isBlockValid(r,date,s,d,valid))d-=1
      if(d>=minD){valid.push({start:s,duration:d});continue}
    }
    if(autoExpandMin){
      const expanded=findNewBlockForHour(r,run.start,valid)
      if(expanded)valid.push(expanded)
    }
  }
  valid.sort((a,b)=>a.start-b.start)
  return valid
}

function computeAllDayBlocks(r,date){
  const c=data.config, allFree=new Set()
  for(let h=c.open;h<c.close;h++){
    const m=h*60
    if(!hourBlockKind(r,date,m))allFree.add(m)
  }
  return normalizeHoursToBlocks(r,date,allFree,{autoExpandMin:false})
}

function renderCinemaScheduleHTML(r,avail){
  const c=data.config
  const isWknd=weekend(c,sel.date), evMin=c.evening*60, minD=minimum(c,r,sel.date)
  const hoursList=[]
  for(let h=c.open;h<c.close;h++)hoursList.push(h*60)

  const isSpecDay=c.specialDays.includes(sel.date)
  const rateNote=isWknd
    ?`${isSpecDay?'Праздничный тариф':'Выходной'} · ${rub(r.weekend)}/ч`
    :r.weekday===r.eveningRate
      ?`${rub(r.weekday)}/ч`
      :`${rub(r.weekday)}/ч · с ${hhmm(evMin)} ${rub(r.eveningRate)}/ч`

  const cells=hoursList.map(m=>{
    const blk=hourBlockKind(r,sel.date,m)
    const occupied=Boolean(blk)
    const ownerBlk=sel.blocks.find(b=>m>=b.start&&m<b.start+b.duration*60)||null
    const inSel=Boolean(ownerBlk)
    const isFirst=inSel&&m===ownerBlk.start
    const isLast=inSel&&m===ownerBlk.start+(ownerBlk.duration-1)*60
    const isExt=!inSel&&!occupied&&canExtendHour(r,m)
    const canAddNew=!inSel&&!occupied&&!isExt&&Boolean(findNewBlockForHour(r,m))
    const canPick=inSel||isExt||canAddNew

    const cls=[
      'slotCell',
      inSel?'isPicked':blk==='clean'?'isClean':occupied?'isBusy':isExt?'isExtend':canPick?'isFree':'isMuted',
      isFirst?'isFirst':'',
      isLast?'isLast':''
    ].filter(Boolean).join(' ')

    let tag=''
    if(inSel){
      if(ownerBlk.duration<=minD&&isLast)tag='убрать'
      else if(isFirst&&ownerBlk.duration>1)tag='начало'
      else if(isLast&&ownerBlk.duration>minD)tag='−1 ч'
      else if(isLast)tag=`до ${hhmm(m+60)}`
    }else if(isExt)tag='+1 ч'
    else if(blk==='clean')tag='уборка'
    else if(blk==='busy')tag='занято'
    else if(blk==='past')tag='прошло'

    const title=inSel
      ?(ownerBlk.duration<=minD?`Нажмите, чтобы снять ${hours(ownerBlk.duration)}`:`Выбрано: ${hhmm(ownerBlk.start)}–${hhmm(ownerBlk.start+ownerBlk.duration*60)}`)
      :isExt?'Нажмите, чтобы добавить +1 час'
      :canAddNew?`Добавить сеанс с ${hhmm(m)} (от ${minD} ч)`
      :blk==='clean'?`Уборка и проветривание (${c.clean} мин)`
      :blk==='busy'?'Этот час уже занят'
      :blk==='past'?'Время прошло или нужна подготовка'
      :`Недоступно для сеанса от ${minD} ч`

    return `<button type="button" class="${cls}" data-act="cinemaTap" data-value="${m}" ${canPick?'':'disabled'} aria-pressed="${inSel}" title="${esc(title)}"><b>${hhmm(m)}</b>${tag?`<em>${tag}</em>`:''}</button>`
  }).join('')

  let bottomBox=''
  if(!avail.length&&!sel.blocks.length){
    const acts=[]
    if(sel.duration>minD){
      for(let h=sel.duration-1;h>=minD;h--){
        if(validStartsFor(r,sel.date,h).length){
          acts.push(b('pickDur','На '+hours(h),'emptyActBtn',`data-value="${h}"`))
          break
        }
      }
    }
    const nextDay=findNextFreeDate(r,sel.date,sel.duration)
    if(nextDay)acts.push(b('pickDay','Свободно '+shortDate(nextDay)+' '+i('arrow',14),'emptyActBtn primary',`data-value="${nextDay}"`))
    const altRoom=c.rooms.find(rm=>rm.enabled&&rm.id!==r.id&&rm.capacity>=sel.people&&validStartsFor(rm,sel.date,Math.max(minimum(c,rm,sel.date),sel.duration)).length)
    if(altRoom)acts.push(b('pickRoom','Свободна «'+esc(altRoom.name)+'»','emptyActBtn',`data-room="${altRoom.id}"`))
    bottomBox=`<div class="emptySlots"><span>На ${dateLabel(sel.date)} нет окна на ${hours(sel.duration)}.</span>${acts.length?`<div class="emptyActs">${acts.join('')}</div>`:''}</div>`
  }

  const allDay=computeAllDayBlocks(r,sel.date)
  const allDayHours=allDay.reduce((s,x)=>s+x.duration,0)
  const allDayOn=allDay.length>0&&blocksEqual(sel.blocks,allDay)
  const isFull24=(c.close-c.open)===24&&allDay.length===1&&allDay[0].duration===24
  const allDayLbl=allDayOn?'Снять всё':isFull24?'На сутки (24 ч)':`Весь день (${allDayHours} ч)`

  return `<div class="schedHead">
    <div><strong>Расписание · ${shortDate(sel.date)}</strong><span class="schedRate">${rateNote}</span></div>
    ${allDay.length?b('pickAllDay',allDayLbl,allDayOn?'allDayBtn on':'allDayBtn',`aria-pressed="${allDayOn}"`):''}
  </div>
  <div class="schedLegend"><span><i class="lgSel"></i>Выбрано</span><span><i class="lgFree"></i>Свободно</span><span><i class="lgBusy"></i>Занято</span></div>
  <div class="schedGrid" role="group" aria-label="Выбор часов: нажмите или проведите пальцем">${cells}</div>
  ${bottomBox}
  <p class="cinemaHint">${sel.blocks.length?'Проведите пальцем по часам, чтобы добавить или убрать сразу много':'Нажмите или проведите пальцем по свободным часам (от '+minD+' ч)'}</p>`
}

function handleCinemaTap(m){
  const c=data.config, r=activeRoom()
  const minD=minimum(c,r,sel.date), maxD=(c.close-c.open)
  haptic('light')

  // 1. Tapping an ALREADY SELECTED hour ALWAYS removes (never jumps/adds!)
  const bIdx=sel.blocks.findIndex(b=>m>=b.start&&m<b.start+b.duration*60)
  if(bIdx>=0){
    const b=sel.blocks[bIdx]
    const endM=b.start+b.duration*60
    if(b.duration<=minD){
      // Remove the entire minD block at once (e.g. both hours of a 2h block!)
      sel.blocks.splice(bIdx,1)
      if(!sel.blocks.length)sel.cleared=true
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
    if(m===endM-60){
      b.duration-=1
      lastAnimKey='slot-'+(b.start+(b.duration-1)*60)
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
    if(m===b.start){
      b.start+=60; b.duration-=1
      lastAnimKey='slot-'+b.start
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
    // Middle hour inside a block longer than minD: split or keep valid half
    const leftH=(m-b.start)/60
    const rightH=(endM-(m+60))/60
    const replacement=[]
    if(leftH>=minD)replacement.push({start:b.start,duration:leftH})
    if(rightH>=minD)replacement.push({start:m+60,duration:rightH})
    sel.blocks.splice(bIdx,1,...replacement)
    if(!sel.blocks.length)sel.cleared=true
    syncPrimaryFromBlocks()
    return updateUI(false)
  }

  // 2. Tapping an ADJACENT free hour extends (or bridges two blocks!)
  const rightIdx=sel.blocks.findIndex(b=>b.start+b.duration*60===m)
  const leftIdx=sel.blocks.findIndex(b=>b.start-60===m)
  if(rightIdx>=0&&leftIdx>=0){
    const mergedDur=sel.blocks[rightIdx].duration+1+sel.blocks[leftIdx].duration
    const others=sel.blocks.filter((_,k)=>k!==rightIdx&&k!==leftIdx)
    if(mergedDur<=maxD&&isBlockValid(r,sel.date,sel.blocks[rightIdx].start,mergedDur,others)){
      sel.blocks=[...others,{start:sel.blocks[rightIdx].start,duration:mergedDur}]
      lastAnimKey='slot-'+m
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
  }
  if(rightIdx>=0){
    const blk=sel.blocks[rightIdx], others=sel.blocks.filter((_,k)=>k!==rightIdx)
    if(blk.duration<maxD&&isBlockValid(r,sel.date,blk.start,blk.duration+1,others)){
      blk.duration+=1
      lastAnimKey='slot-'+m
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
  }
  if(leftIdx>=0){
    const blk=sel.blocks[leftIdx], others=sel.blocks.filter((_,k)=>k!==leftIdx)
    if(blk.duration<maxD&&m>=c.open*60&&isBlockValid(r,sel.date,m,blk.duration+1,others)){
      blk.start=m; blk.duration+=1
      lastAnimKey='slot-'+m
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
  }

  // 3. Tapping a SEPARATE free hour ADDS a new block (preserving all existing blocks!)
  const added=findNewBlockForHour(r,m)
  if(added){
    sel.blocks.push(added)
    lastAnimKey='slot-'+m
    syncPrimaryFromBlocks()
    return updateUI(false)
  }
  toast('На этот час нельзя собрать сеанс от '+minD+' ч')
}

function renderExtrasHTML(r){
  const c=data.config
  const items=c.extras.filter(e=>e.id!=='hot'||r.allowsHot)
  if(!items.length)return ''
  return items.map(e=>{
    const on=Boolean(sel.extras[e.id])
    return b('toggleExtra',`<span>${esc(e.title)}</span><em>+${rub(e.price)}</em>`,on?'exPill on':'exPill',`data-id="${e.id}" aria-pressed="${on}"`)
  }).join('')
}

function mountShell(){
  const c=data.config
  activeMediaKey=''
  mounted=true
  app.innerHTML=`<header class="appBar">
    <div class="wrap appBarIn">
      <div class="brandStack">${brand(c)}<span class="brandMeta">${hhmm(c.open*60)}–${hhmm(c.close*60)} · ${esc(c.address.split(',')[0])}</span></div>
      <div class="inline topBtns">
        <span id="authSlot"></span>
        ${b('chat',i('chat',18)+'<span>Помощник</span>','deskOnlyBtn')}
        ${b('mine',i('book',18)+'<span>Мои брони</span>','deskOnlyBtn')}
        ${iconBtn('toggleTheme',currentTheme()==='dark'?'sun':'moon',currentTheme()==='dark'?'Светлая тема':'Тёмная тема','themeBtn')}
        ${iconBtn('menu','menu','Меню и контакты')}
      </div>
    </div>
  </header>

  <main class="wrap bookShell" id="baths">
    <section class="roomPane">
      <div class="roomTabs" id="roomTabs" role="tablist" aria-label="Выбор бани"></div>

      <figure class="roomVisual" id="roomVisual">
        <button type="button" class="roomPhotoBtn" id="roomPhotoBtn" data-act="details" data-room="">
          <div class="roomMediaSlot" id="roomMediaSlot"></div>
          <span class="roomCap" id="roomCap"></span>
          <div class="roomOverlay" id="roomOverlay"></div>
        </button>
        <div class="roomMediaActs" id="roomMediaActs"></div>
        <button type="button" class="galNav prev" id="galPrev" data-act="photoStep" data-dir="-1" aria-label="Предыдущее фото" hidden>${i('left',16)}</button>
        <button type="button" class="galNav next" id="galNext" data-act="photoStep" data-dir="1" aria-label="Следующее фото" hidden>${i('right',16)}</button>
        <div class="hallDots" id="hallDots" aria-hidden="true"></div>
      </figure>

      <div class="deskDetails" id="deskDetails"></div>
    </section>

    <section class="schedPane" aria-label="Календарь и расписание записи">
      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">1</span>
          <h2>Дата и параметры</h2>
          <span class="monthLbl" id="monthLbl"></span>
        </div>
        <div class="dateCarouselWrap">
          ${iconBtn('scrollDates','left','Предыдущие дни','carArrow','data-dir="-1"')}
          <div class="dateCarousel" id="dateCarousel" role="listbox" aria-label="Лента дат"></div>
          ${iconBtn('scrollDates','right','Следующие дни','carArrow','data-dir="1"')}
          ${iconBtn('openCal','calendar','Полный календарь','carCalBtn')}
        </div>
        <div class="ctrlRow" id="ctrlRow"></div>
      </div>

      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">2</span>
          <h2>Время посещения</h2>
          <div class="pickedWrap" id="pickedWrap" hidden>
            <span class="pickedTag" id="pickedTag"></span>
            <button type="button" class="clearSelBtn" data-act="clearBlocks" aria-label="Сбросить выбранные часы" title="Сбросить часы">${i('close',13)}</button>
          </div>
        </div>
        <div id="schedBody"></div>
      </div>

      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">3</span>
          <h2>Дополнения</h2>
          <span class="dim">По желанию</span>
        </div>
        <div class="extraStrip" id="extraStrip" role="group" aria-label="Дополнения к визиту"></div>
      </div>

      <div class="deskBookBar" id="deskBookBar"></div>
    </section>
  </main>

  <div class="stickyCheckout" id="stickyCheckout"></div>

  <nav class="tabBar" aria-label="Навигация приложения">
    ${b('tabBook',`${i('calendar',20)}<span>Запись</span>`,'tabBtn on')}
    ${b('chat',`${i('chat',20)}<span>Помощник</span>`,'tabBtn')}
    ${b('mine',`${i('book',20)}<span>Брони</span><em id="tabMineCount" class="tabBadge" hidden>0</em>`,'tabBtn')}
  </nav>`
  bindRoomSwipe()
  bindKeyboardNav()
  bindGridDrag()
}
let dragSuppressClick=0
function bindGridDrag(){
  const host=$('#schedBody')
  if(!host)return
  let drag=null

  function computeSweep(r,baseBlocks,startM,curM,mode,commit=false){
    const hs=blocksToHourSet(baseBlocks)
    const lo=Math.min(startM,curM), hi=Math.max(startM,curM)
    for(let m=lo;m<=hi;m+=60){
      if(mode==='add'){
        if(!hourBlockKind(r,sel.date,m))hs.add(m)
      }else{
        hs.delete(m)
      }
    }
    const validBlocks=normalizeHoursToBlocks(r,sel.date,hs,{autoExpandMin:commit&&mode==='add'})
    const visualHours=commit?blocksToHourSet(validBlocks):new Set([...blocksToHourSet(validBlocks),...(mode==='add'?[...hs]:[])])
    return {blocks:validBlocks,visualHours}
  }

  function applyLivePreview(r,blocks,visualHours){
    const grid=$('.schedGrid',host)
    if(grid)grid.classList.add('isDragging')
    for(const cell of $$('.slotCell[data-value]',host)){
      const m=+cell.dataset.value
      const on=visualHours.has(m)
      cell.classList.toggle('isPicked',on)
      cell.classList.toggle('isDragPreview',on)
    }
    const sum=summarizeBlocks(data.config,r,blocks)
    const pWrap=$('#pickedWrap'), pTag=$('#pickedTag')
    if(pWrap)pWrap.hidden=!sum
    if(pTag&&sum)pTag.textContent=sum.tag
    const scSpan=$('#stickyCheckout .scMeta span'), scB=$('#stickyCheckout .scMeta b')
    if(scSpan)scSpan.textContent=sum?`${shortDate(sel.date)} · ${sum.short}`:'Выберите часы выше'
    if(scB)scB.textContent=sum?rub(sum.total):'0 ₽'
    const dDim=$('#deskBookBar .dim'), dStrong=$('#deskBookBar strong')
    if(dDim)dDim.textContent=sum?`${r.name} · ${shortDate(sel.date)}, ${sum.short}`:'Выберите свободные часы'
    if(dStrong)dStrong.textContent=sum?rub(sum.total):'Часы не выбраны'
  }

  function cellAtPoint(x,y){
    const el=document.elementFromPoint(x,y)
    return el?.closest?.('.slotCell[data-value]')||null
  }

  function onMove(e){
    if(!drag||e.pointerId!==drag.pointerId)return
    const cell=cellAtPoint(e.clientX,e.clientY)
    const curM=cell?+cell.dataset.value:drag.lastM
    const dist=Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)
    if(!drag.moved&&(curM!==drag.startM||dist>=12)){
      drag.moved=true
    }
    if(!drag.moved)return
    if(e.cancelable)e.preventDefault()
    if(curM===drag.lastM&&drag.previewApplied)return
    if(curM!==drag.lastM)haptic('light')
    drag.lastM=curM
    drag.previewApplied=true
    const r=activeRoom()
    if(!r)return
    const res=computeSweep(r,drag.baseBlocks,drag.startM,curM,drag.mode,false)
    applyLivePreview(r,res.blocks,res.visualHours)
  }

  function finish(e,cancelled=false){
    if(!drag||e.pointerId!==drag.pointerId)return
    const state=drag
    drag=null
    window.removeEventListener('pointermove',onMove)
    window.removeEventListener('pointerup',onUp)
    window.removeEventListener('pointercancel',onCancel)
    const grid=$('.schedGrid',host)
    if(grid)grid.classList.remove('isDragging')
    if(cancelled){
      if(state.moved)updateUI(false)
      return
    }
    if(!state.moved)return
    dragSuppressClick=Date.now()+400
    const r=activeRoom()
    if(!r)return
    const res=computeSweep(r,state.baseBlocks,state.startM,state.lastM,state.mode,true)
    sel.blocks=res.blocks
    sel.cleared=!sel.blocks.length
    syncPrimaryFromBlocks()
    updateUI(false)
  }
  const onUp=e=>finish(e,false)
  const onCancel=e=>finish(e,true)

  host.addEventListener('pointerdown',e=>{
    if(e.pointerType==='mouse'&&e.button!==0)return
    const cell=e.target.closest('.slotCell[data-value]')
    if(!cell||cell.disabled)return
    const startM=+cell.dataset.value
    const alreadyOn=sel.blocks.some(b=>startM>=b.start&&startM<b.start+b.duration*60)
    drag={
      pointerId:e.pointerId,
      startM,
      lastM:startM,
      mode:alreadyOn?'remove':'add',
      moved:false,
      previewApplied:false,
      startX:e.clientX,
      startY:e.clientY,
      baseBlocks:sel.blocks.map(b=>({...b}))
    }
    window.addEventListener('pointermove',onMove,{passive:false})
    window.addEventListener('pointerup',onUp)
    window.addEventListener('pointercancel',onCancel)
  })
}

let swipeSuppressClick=0
function stepRoom(dir){
  const rooms=data?.config?.rooms?.filter(r=>r.enabled)||[]
  if(rooms.length<2)return
  const idx=rooms.findIndex(r=>r.id===sel.room)
  const next=rooms[((idx<0?0:idx)+dir+rooms.length)%rooms.length]
  haptic('light')
  sel.room=next.id; sel.photoIdx=0; sel.blocks=[]; sel.start=null; sel.cleared=false
  updateUI(true)
}
function stepPhoto(dir){
  const r=activeRoom()
  const gal=roomGallery(r)
  if(gal.length<2)return
  haptic('light')
  sel.photoIdx=(sel.photoIdx+dir+gal.length)%gal.length
  updateUI(false)
}
function bindKeyboardNav(){
  const rTabs=$('#roomTabs')
  if(rTabs)rTabs.addEventListener('keydown',e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
    e.preventDefault()
    stepRoom(e.key==='ArrowRight'?1:-1)
    $('#roomTabs .rTab.on')?.focus()
  })
  const car=$('#dateCarousel')
  if(car)car.addEventListener('keydown',e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
    const btns=$$('button:not(:disabled)',car)
    const idx=btns.findIndex(x=>x.classList.contains('on'))
    const next=btns[idx+(e.key==='ArrowRight'?1:-1)]
    if(!next)return
    e.preventDefault()
    haptic('light'); sel.date=next.dataset.value; sel.blocks=[]; sel.start=null; sel.cleared=false
    updateUI(true)
    $('#dateCarousel button.on')?.focus()
  })
}
function bindRoomSwipe(){
  const vis=$('#roomVisual')
  if(!vis)return
  let sx=0, sy=0, tracking=false
  const start=(x,y)=>{sx=x;sy=y;tracking=true}
  const finish=(x,y)=>{
    if(!tracking)return
    tracking=false
    const dx=x-sx, dy=y-sy
    if(Math.abs(dx)>=44&&Math.abs(dx)>Math.abs(dy)*1.3){
      swipeSuppressClick=Date.now()+400
      const gal=roomGallery(activeRoom())
      if(gal.length>1)stepPhoto(dx<0?1:-1)
      else stepRoom(dx<0?1:-1)
    }
  }
  vis.addEventListener('touchstart',e=>{if(e.touches.length===1)start(e.touches[0].clientX,e.touches[0].clientY)},{passive:true})
  vis.addEventListener('touchend',e=>{if(e.changedTouches.length)finish(e.changedTouches[0].clientX,e.changedTouches[0].clientY)},{passive:true})
  vis.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0)start(e.clientX,e.clientY)})
  vis.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')finish(e.clientX,e.clientY)})
}

function syncRoomMedia(r,minD){
  const c=data.config
  const gal=roomGallery(r)
  const pIdx=Math.max(0,Math.min(sel.photoIdx,gal.length-1))
  const curSlot=gal[pIdx]
  const clip=pIdx===0?liveClip(curSlot):''
  const poster=img(curSlot)
  const useVid=Boolean(clip&&!motionPaused)
  const key=`${r.id}|${pIdx}|${poster}|${useVid?clip:'img'}`

  const btn=$('#roomPhotoBtn')
  if(btn){btn.dataset.room=r.id;btn.setAttribute('aria-label','Подробнее · '+r.name)}
  const cap=$('#roomCap')
  if(cap)cap.innerHTML=`${i('guests',14)} до ${r.capacity} чел. · от ${minD} ч`
  const ov=$('#roomOverlay')
  if(ov)ov.innerHTML=`<div><h1>${esc(r.name)}</h1><p>${esc(r.feature)}</p></div><span class="roomRate">от ${rub(least(r))}<small>/ч</small></span>`
  const acts=$('#roomMediaActs')
  if(acts)acts.innerHTML=`${gal.length>1?`<span class="mediaPill photoCount">${pIdx+1}/${gal.length}</span>`:''}${clip?b('toggleMotion',i(motionPaused?'play':'pause',13),'mediaPill iconPill',`aria-label="${motionPaused?'Включить живое фото':'Пауза живого фото'}" aria-pressed="${!motionPaused}"`):''}${b('details','О бане','mediaPill',`data-room="${r.id}"`)}`
  const gPrev=$('#galPrev'), gNext=$('#galNext')
  if(gPrev)gPrev.hidden=gal.length<2
  if(gNext)gNext.hidden=gal.length<2
  const dots=$('#hallDots')
  if(dots)dots.innerHTML=gal.length>1?gal.map((_,k)=>`<i class="${k===pIdx?'on':''}"></i>`).join(''):''

  // Only swap media DOM node when room/photo/play state actually changes!
  if(key!==activeMediaKey){
    activeMediaKey=key
    const slot=$('#roomMediaSlot')
    if(slot){
      slot.innerHTML=`<img class="roomPoster" src="${poster}" width="960" height="540" fetchpriority="high" alt="${esc(r.name)}">`+(useVid
        ?`<video class="roomLiveVid" muted loop playsinline preload="none" aria-label="${esc(r.name)}"></video>`
        :'')
      const rv=$('.roomLiveVid',slot)
      if(rv){
        const startVid=()=>{
          if(!rv.isConnected||activeMediaKey!==key)return
          const reveal=()=>{rv.classList.add('isReady')}
          rv.addEventListener('loadeddata',reveal,{once:true})
          rv.addEventListener('playing',reveal,{once:true})
          rv.src=clip
          rv.muted=true
          rv.play().catch(()=>{})
        }
        const pImg=$('.roomPoster',slot)
        if(pImg&&!pImg.complete){
          let fired=false
          const go=()=>{if(!fired){fired=true;requestAnimationFrame(startVid)}}
          pImg.addEventListener('load',go,{once:true})
          setTimeout(go,220)
        }else requestAnimationFrame(startVid)
      }
    }
    const dd=$('#deskDetails')
    if(dd)dd.innerHTML=`<p class="sub">${esc(r.description)}</p>
      <div class="specTags">${r.features.map(f=>`<span>${esc(f)}</span>`).join('')}</div>
      <div class="clubCard">
        <img src="${img('services')}" width="1350" height="900" loading="lazy" alt="К вашему визиту">
        <div>
          <strong>К вашему визиту</strong>${ratingLine(c)}
          <p class="dim">${esc(c.about)}</p>
          <div class="clubLinks">
            ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}
            ${c.map?`<a href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">На карте ${i('ext',13)}</a>`:''}
            ${b('copyGuestLink','Скопировать ссылку для гостей','textLink')}<a href="${pageHref('owner')}">Кабинет владельца</a>
          </div>
        </div>
      </div>`
  }
}

function summarizeBlocks(c,r,list=sel.blocks){
  if(!list.length)return null
  let total=0, totalH=0
  const spans=[]
  list.forEach((blk,idx)=>{
    const qBill=quote(c,{room:r.id,date:sel.date,start:blk.start,people:sel.people,duration:blk.duration,extras:idx===0?sel.extras:{}})
    total+=qBill.total
    totalH+=blk.duration
    spans.push(`${hhmm(blk.start)}–${hhmm(blk.start+blk.duration*60)}`)
  })
  return {
    total,
    totalH,
    count:list.length,
    tag:list.length===1?`${spans[0]} · ${hours(totalH)}`:`${list.length} ${plural(list.length,'сеанс','сеанса','сеансов')} · ${hours(totalH)}`,
    short:spans.join(' + ')
  }
}

function updateUI(autoPickSlot=false){
  if(!mounted||!$('#roomMediaSlot'))mountShell()
  const c=data.config, rooms=c.rooms.filter(r=>r.enabled), r=activeRoom()
  if(!r)return
  const avail=clampSelection(autoPickSlot)
  const minD=minimum(c,r,sel.date), maxD=(c.close-c.open)
  // STRICTLY 5 PILLS ON 1 ROW -> ZERO VERTICAL LAYOUT JUMP!
  const lastDurPill=sel.duration>6?sel.duration:6
  const durOpts=[2,3,4,5,lastDurPill].filter(h=>h<=maxD)

  const sum=summarizeBlocks(c,r)
  const prof=loadProfile()
  const authLabel=prof.verified?(prof.name.split(' ')[0]||prof.telegram||'Профиль'):'Войти'
  document.title=c.name+' · Онлайн-запись'

  // 1. Auth pill + badge
  const aSlot=$('#authSlot')
  if(aSlot)aSlot.innerHTML=b('auth',i('guests',16)+`<span>${esc(authLabel)}</span>`,prof.verified?'authPill verifiedPill':'authPill')
  syncTabBadge()

  // 2. Room switcher tabs + zero-flicker gallery sync
  const rTabs=$('#roomTabs')
  if(rTabs)rTabs.innerHTML=rooms.map(rm=>b('pickRoom',`<strong>${esc(rm.name)}</strong><span>до ${rm.capacity} · от ${rub(least(rm))}</span>`,rm.id===r.id?'rTab on':'rTab',`role="tab" aria-selected="${rm.id===r.id}" data-room="${rm.id}"`)).join('')
  syncRoomMedia(r,minD)

  // 3. Date carousel · PURE horizontal centering (NEVER scrollIntoView!) + skip rebuild when unchanged -> 0px vertical jump!
  const mLbl=$('#monthLbl')
  if(mLbl)mLbl.textContent=dateLabel(sel.date,{month:'long'})
  const car=$('#dateCarousel')
  const carKey=`${r.id}|${sel.date}|${sel.duration}|${data.version}|${Object.keys(sel.extras).sort().join(',')}`
  if(car&&carKey!==lastCarKey){
    const prevDate=lastCarKey.split('|')[1]||''
    const dateChanged=prevDate!==sel.date
    lastCarKey=carKey
    const prevScroll=car.scrollLeft
    car.innerHTML=renderDateCarouselHTML(r)
    car.scrollLeft=prevScroll
    if(dateChanged){
      const onBtn=$('.on',car)
      if(onBtn){
        const targetLeft=Math.max(0,onBtn.offsetLeft-(car.clientWidth-onBtn.offsetWidth)/2)
        car.scrollTo({left:targetLeft,behavior:prevDate?'smooth':'instant'})
      }
    }
  }

  // 4. Guests & Duration controls (strict fixed 1-row height!)
  const ctrl=$('#ctrlRow')
  if(ctrl)ctrl.innerHTML=`<div class="ctrlBox">
      <span class="ctrlLbl">Гости</span>
      <div class="miniStep">
        ${iconBtn('guestsStep','minus','Меньше гостей','miniRnd',`data-delta="-1" ${sel.people<=1?'disabled':''}`)}
        <b>${sel.people}</b>
        ${iconBtn('guestsStep','plus','Больше гостей','miniRnd',`data-delta="1" ${sel.people>=r.capacity?'disabled':''}`)}
      </div>
    </div>
    <div class="ctrlBox durBox">
      <span class="ctrlLbl">Часы${minD>2?` <em class="minNote">от ${minD}</em>`:''}</span>
      <div class="durPills">${durOpts.map(h=>{
        const dis=h<minD
        const active=Boolean(sel.blocks.length)&&sel.duration===h
        return b('pickDur',h+' ч',active?'durBtn on':'durBtn',`data-value="${h}" aria-pressed="${active}" ${dis?`disabled title="Минимум ${minD} ч на эту дату"`:''}`)
      }).join('')}</div>
    </div>`

  // 5. Cinema schedule grid
  const pWrap=$('#pickedWrap'), pTag=$('#pickedTag')
  if(pWrap)pWrap.hidden=!sum
  if(pTag&&sum)pTag.textContent=sum.tag
  const sBody=$('#schedBody')
  if(sBody)sBody.innerHTML=renderCinemaScheduleHTML(r,avail)

  // 6. Extras strip
  const eStrip=$('#extraStrip')
  if(eStrip)eStrip.innerHTML=renderExtrasHTML(r)

  // 7. Desktop & Mobile Checkout bars
  const totalChanged=prevTotal!==null&&sum&&prevTotal!==sum.total
  prevTotal=sum?sum.total:null
  const pulseCls=totalChanged?'pricePulse':''

  const dBar=$('#deskBookBar')
  if(dBar)dBar.innerHTML=`<div>
      <span class="dim">${sum?`${esc(r.name)} · ${shortDate(sel.date)}, ${sum.short}`:'Выберите свободные часы'}</span>
      <strong class="${pulseCls}">${sum?rub(sum.total):'Часы не выбраны'}${sum&&sel.people>=2?` <small>≈ ${rub(Math.round(sum.total/sel.people))}/чел.</small>`:''}</strong>
    </div>
    ${b('bookNow','Записаться '+i('arrow',17),'solid',sum?'':'disabled')}`

  const sBar=$('#stickyCheckout')
  if(sBar)sBar.innerHTML=`<div class="scMeta">
      <span>${sum?`${shortDate(sel.date)} · ${sum.short}`:'Выберите часы выше'}</span>
      <b class="${pulseCls}">${sum?rub(sum.total):'0 ₽'}</b>
    </div>
    ${b('bookNow','Записаться '+i('arrow',16),'solid scBtn',sum?'':'disabled')}`

  if(lastAnimKey&&lastAnimKey.startsWith('slot-')){
    const m=lastAnimKey.slice(5)
    const el=$(`.slotCell[data-value="${m}"]`)
    if(el){el.classList.add('justPopped');setTimeout(()=>el.classList.remove('justPopped'),280)}
    lastAnimKey=''
  }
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
    const lo=limits.min||Math.min(...c.rooms.filter(r=>r.enabled).map(r=>minimum(c,r,copy.date))), hi=(c.close-c.open)
    const list=Array.from({length:hi-lo+1},(_,k)=>lo+k)
    body=`<div class="flow"><div class="chips">${list.map(h=>b('setHours',hours(h),copy.duration===h?'on':'',`data-value="${h}" aria-pressed="${copy.duration===h}"`)).join('')}</div></div>`
  }
  show(head+`<div class="pad">${body}</div>`,'smallDialog')
}

function showMenu(){
  const c=data.config, prof=loadProfile()
  const fullUrl=new URL(pageHref(),location.href).href
  show(titleBar(c.name)+`<div class="pad flow menuList">
    <div class="note stack">
      <strong>${esc(c.address)}</strong>
      <span class="dim">Открыто ${hhmm(c.open*60)}–${hhmm(c.close*60)}</span>
      ${ratingLine(c)}
      ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}
      ${c.map?`<a href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">Открыть на карте ${i('ext',14)}</a>`:''}
    </div>
    ${b('auth',(prof.verified?'Профиль: '+esc(prof.name):'Войти через Telegram / телефон')+' '+i('guests',18))}
    ${b('chat','Помощник по расписанию '+i('chat',18))}
    ${b('mine','Мои брони '+i('book',18))}
    ${b('copyGuestLink','Скопировать ссылку для гостей '+i('send',16))}
    ${b('openFullSite','Открыть полную компьютерную версию '+i('ext',16),'fullSiteMenuBtn',`data-value="${esc(fullUrl)}"`)}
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
  if(first||changed){
    mounted=false
    updateUI(first)
    if(!first&&changed)toast('Расписание обновлено')
  }else if(paint||$('#baths')){
    updateUI(false)
  }
  return data
}

onAction(async(act,btn,event)=>{
  const {value,room,step,delta,id,dir}=btn.dataset
  if(act==='pickRoom'){haptic('light');sel.room=room;sel.photoIdx=0;sel.blocks=[];sel.start=null;sel.cleared=false;return updateUI(true)}
  if(act==='photoStep'){return stepPhoto(Number(dir||1))}
  if(act==='pickDay'){haptic('light');sel.date=value;sel.blocks=[];sel.start=null;sel.cleared=false;return updateUI(true)}
  if(act==='scrollDates'){
    const car=$('#dateCarousel')
    if(car)car.scrollBy({left:Number(dir||1)*190,behavior:'smooth'})
    return
  }
  if(act==='pickDur'){
    haptic('light')
    const r=activeRoom(), nextDur=+value
    sel.duration=nextDur; sel.cleared=false
    if(sel.blocks.length){
      const last=sel.blocks[sel.blocks.length-1]
      const others=sel.blocks.slice(0,-1)
      if(isBlockValid(r,sel.date,last.start,nextDur,others)){
        last.duration=nextDur
      }else{
        const avail=validStartsFor(r,sel.date,nextDur,busyFromBlocks(r,sel.date,others))
        const wAvail=avail.filter(m=>m%60===0);if(avail.length)last.start=(wAvail[0]??avail[0]), last.duration=nextDur
        else sel.blocks=others
      }
      syncPrimaryFromBlocks()
      return updateUI(false)
    }
    return updateUI(true)
  }
  if(act==='cinemaTap'){if(Date.now()<dragSuppressClick)return;return handleCinemaTap(+value)}
  if(act==='pickAllDay'){
    haptic('light')
    const r=activeRoom()
    const allDay=computeAllDayBlocks(r,sel.date)
    if(!allDay.length)return
    if(blocksEqual(sel.blocks,allDay)){
      sel.blocks=[]; sel.start=null; sel.cleared=true
    }else{
      sel.blocks=allDay; sel.cleared=false
      syncPrimaryFromBlocks()
    }
    return updateUI(false)
  }
  if(act==='clearBlocks'){haptic('light');sel.blocks=[];sel.start=null;sel.cleared=true;return updateUI(false)}
  if(act==='guestsStep'){
    haptic('light')
    const r=activeRoom()
    sel.people=Math.max(1,Math.min(r.capacity,sel.people+Number(delta)))
    return updateUI(false)
  }
  if(act==='toggleExtra'){
    haptic('light')
    const prevDate=sel.date, prevStart=sel.start
    if(sel.extras[id])delete sel.extras[id]
    else sel.extras[id]=1
    sel.cleared=false
    updateUI(true)
    if(id==='hot'&&sel.extras.hot){
      const c=data.config, waitMin=Math.max(c.lead,c.hotLead)
      const hotEx=c.extras.find(e=>e.id==='hot')
      if(sel.start===null)toast(`На ${shortDate(sel.date)} не хватает времени на прогрев чана (${waitMin} мин)`)
      else if(sel.date!==prevDate||sel.start!==prevStart)toast(`Чан греется ${hours(Math.ceil(waitMin/60))} · время сдвинуто на ${shortDate(sel.date)}, ${hhmm(sel.start)}`)
      else if(hotEx)toast(`${hotEx.title} добавлен (+${rub(hotEx.price)})`)
    }
    return
  }
  if(act==='openCal'){
    return openPicker('date',{room:sel.room,date:sel.date,people:sel.people,duration:sel.duration,extras:sel.extras},v=>{sel.date=v.date;sel.blocks=[];sel.start=null;sel.cleared=false;updateUI(true)})
  }
  if(act==='bookNow'){
    haptic('light')
    const r=activeRoom()
    return book.directCheckout(r.id,{date:sel.date,people:sel.people,duration:sel.duration,start:sel.start,blocks:sel.blocks.map(x=>({...x})),extras:{...sel.extras}})
  }
  if(act==='openFullSite'){haptic('light');return openExternalUrl(value||pageHref())}
  if(act==='copyGuestLink'){
    haptic('light')
    const link=new URL(pageHref(),location.href).href
    return copyText(link,'Ссылка для гостей скопирована',link)
  }
  if(act==='auth'){haptic('light');return book.openAuth()}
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
  if(act==='toggleMotion'){haptic('light');motionPaused=!motionPaused;return updateUI(false)}
  if(act==='tour'){haptic('light');return ctx.tour()}
  if(act==='chat'){haptic('light');return (await loadChat()).open()}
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
  if(act==='section'){if(value==='contacts')return showMenu();return goTo(value)}
  if(act==='details'){if(Date.now()<swipeSuppressClick)return;return book.detail(room,sel.photoIdx)}
  if(act==='choose'){
    const opts={}
    if(value)opts.date=value
    return book.start(room,opts)
  }
  if(act==='mine'){haptic('light');return book.mine()}
  if(act==='terms')return book.terms()
  if(act.startsWith('chat'))return (await loadChat()).click(act,btn)
  return book.click(act,btn,event)
})

let warmed=false
function warmSiblingPosters(){
  if(warmed||!data)return
  warmed=true
  for(const rm of data.config.rooms){
    if(!rm.enabled)continue
    for(const sl of roomGallery(rm)){
      const im=new Image()
      im.decoding='async'
      im.src=img(sl)
    }
  }
}
function checkHashShortcut(){
  if(location.hash==='#mine'&&data){
    try{history.replaceState(null,'',location.pathname+location.search)}catch{}
    book.mine()
  }
}
window.addEventListener('hashchange',checkHashShortcut)
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
setInterval(()=>{if(!document.hidden&&!dlg.open&&data)load(false).catch(()=>{})},25000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dlg.open&&data)load(false).catch(()=>{})})
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
load(true).then(()=>{checkHashShortcut();setTimeout(warmSiblingPosters,1200)}).catch(errorPage)

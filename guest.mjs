import {$,$$,esc,button as b,iconBtn,brand,api,show,titleBar,dlg,toast,copyText,close,setDialogHook,calendar,addMonth,when,shortDate,errorPage,onAction,prettyPhone,urlOf,rootPath,mediaUrl,pageHref} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateOf,plusDay,dateLabel,weekDay,guests,hours,hhmm,rub,least,maxParty,roomOf,minimum,slots,quote,weekend,dayOf,plural,DAY,yandexMapLinks} from './domain.mjs'
import {createBooking,loadProfile,receiptCount,consumeTgAuthHash} from './booking.mjs'
import {initTma,syncBackButton,hideMainButton,isTma,currentTheme,toggleTheme,haptic,onThemeChange,openExternalUrl,tmaPlatform,canAddToHomeScreen,addToHomeScreen,checkHomeScreenStatus,onHomeScreenAdded,onSdkReady} from './tma.mjs'

const app=$('#app')
const LIVE_CLIPS=new Set(['steam','forest','large'])
let data, version, today, pick=null, install=null, lastAnimKey='', mounted=false
let activeMediaKey='', lastCarKey='', lastRoomsKey='', lastMapKey='', prevTotal=null, brushMode=false, activePosterReady=true, lastDayDir=0, gridDragArmed=false
let motionPaused=matchMedia('(prefers-reduced-motion: reduce)').matches
let sel={room:'',date:'',people:2,duration:2,start:null,blocks:[],cleared:false,photoIdx:0,extras:{}}

const ctx={
  data:()=>data,
  defaults:()=>({date:sel.date,people:sel.people,duration:sel.duration}),
  refresh:()=>load(false),
  onBooked:()=>{sel.blocks=[];sel.start=null;sel.cleared=true},
  pick:openPicker,
  openPicker,
  goTo,
  tour:()=>import('./tour.mjs').then(m=>m.openTour(ctx,book)),
  focusSchedule:roomId=>{
    close()
    if(roomId&&sel.room!==roomId){sel.room=roomId;sel.photoIdx=0;sel.blocks=[];sel.start=null;sel.cleared=false;updateUI(true)}
    document.getElementById('schedBody')?.closest('.paneBlock')?.scrollIntoView({behavior:'smooth',block:'start'})
  },
  applyRepeat:x=>{
    close()
    const r=roomOf(data.config,x.room)
    if(r?.enabled){sel.room=r.id;sel.photoIdx=0}
    const rm=activeRoom()
    sel.people=Math.max(1,Math.min(rm?.capacity||10,Number(x.people)||2))
    sel.duration=Math.max(minimum(data.config,rm,sel.date),Math.min(data.config.close-data.config.open,Number(x.duration)||2))
    sel.extras={}
    if(x.extras&&typeof x.extras==='object'){
      for(const e of data.config.extras){
        if(e.id==='hot'&&!rm?.allowsHot)continue
        const cnt=Math.round(Number(x.extras[e.id])||0)
        if(cnt>0)sel.extras[e.id]=Math.min(e.max,cnt)
      }
    }
    sel.blocks=[];sel.start=null;sel.cleared=false
    updateUI(true)
    document.getElementById('schedBody')?.closest('.paneBlock')?.scrollIntoView({behavior:'smooth',block:'start'})
    toast('Параметры подставлены · выберите дату и время')
  }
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

let menuOpen=false, menuLastFocus=null
function syncMenuTheme(){
  const tBtn=$('#smPanel [data-act="toggleTheme"]')
  if(!tBtn)return
  const dark=currentTheme()==='dark'
  const ic=$('.smTileIc',tBtn), lbl=$('.smTileLbl',tBtn)
  if(ic)ic.innerHTML=i(dark?'sun':'moon',18)
  if(lbl)lbl.textContent=dark?'Светлая тема':'Тёмная тема'
}
onThemeChange(next=>{
  const tb=$('.themeBtn')
  if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',20);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
  syncMenuTheme()
})
initTma({onBack:()=>{
  if(dlg.open){
    const backBtn=$('.bar [data-act]:not([data-act="close"])',dlg)
    if(backBtn)backBtn.click()
    else close()
    return
  }
  if(menuOpen)closeMenu()
}})
setDialogHook(open=>{
  syncBackButton(open||menuOpen)
  document.documentElement.classList.toggle('modalOpen',open)
  if(!open){hideMainButton();syncTabBadge()}
})

function activeRoom(){
  const rooms=data.config.rooms.filter(r=>r.enabled)
  return rooms.find(r=>r.id===sel.room)||rooms[0]
}

function validStartsFor(r,date,dur,extraBusy=[],opts={}){
  const c=data.config
  try{return slots(c,extraBusy.length?[...data.busy,...extraBusy]:data.busy,{room:r.id,date,people:sel.people,duration:dur,extras:sel.extras},data.now,opts)}
  catch{return []}
}

function blocksForDate(date=sel.date,list=sel.blocks){
  return list.filter(b=>b.date===date).sort((a,b)=>a.start-b.start)
}

function otherDateBlocks(date=sel.date,list=sel.blocks){
  return list.filter(b=>b.date!==date)
}

function setDayBlocks(date,dayList){
  const kept=otherDateBlocks(date,sel.blocks)
  const stamped=dayList.map(b=>({date,start:b.start,duration:b.duration}))
  sel.blocks=[...kept,...stamped]
  syncPrimaryFromBlocks()
}

function selectedDaysMap(list=sel.blocks){
  const m=new Map()
  for(const b of list)m.set(b.date,(m.get(b.date)||0)+b.duration)
  return m
}

function busyFromBlocks(r,date,blocks){
  const c=data.config
  return blocks.map(blk=>{
    const d=dayOf(blk.date||date)
    return {room:r.id,from:d+blk.start,to:d+blk.start+blk.duration*60+c.clean}
  })
}

function isBlockValid(r,date,start,dur,sameDayOthers=[]){
  const c=data.config, minD=minimum(c,r,date), maxD=(c.close-c.open)
  if(dur<minD||dur>maxD)return false
  // Allow seamless midnight stitching when block ends at 24:00 (next day 00:00 can belong to same guest!)
  const noCleanAfter=(start+dur*60)===DAY
  return validStartsFor(r,date,dur,busyFromBlocks(r,date,sameDayOthers),{noCleanAfter}).includes(start)
}

function syncPrimaryFromBlocks(){
  sel.blocks.sort((a,b)=>(dayOf(a.date)+a.start)-(dayOf(b.date)+b.start))
  const curDay=blocksForDate(sel.date)
  if(curDay.length){
    const last=curDay[curDay.length-1]
    sel.start=curDay[0].start
    sel.duration=last.duration
    sel.cleared=false
  }else if(sel.blocks.length){
    sel.start=sel.blocks[0].start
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

  // Re-validate ALL selected blocks across ALL dates (preserving valid multi-day selections!)
  const maxDate=plusDay(today,c.horizon)
  const validKept=[]
  for(const blk of sel.blocks){
    const bDate=blk.date||sel.date
    if(bDate<today||bDate>maxDate||c.closedDays.includes(weekDay(bDate)))continue
    const bMin=minimum(c,r,bDate)
    const d=Math.max(bMin,Math.min(blk.duration,maxD))
    const sameDayKept=validKept.filter(x=>x.date===bDate)
    if(isBlockValid(r,bDate,blk.start,d,sameDayKept))validKept.push({date:bDate,start:blk.start,duration:d})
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
    sel.blocks=[{date:sel.date,start:(wholeAvail[0]??avail[0]),duration:sel.duration}]
  }
  syncPrimaryFromBlocks()
  return avail
}

let dayStatusCacheKey='', dayStatusCache=new Map()
function dayStatusForRoom(d,r){
  const c=data.config
  if(c.closedDays.includes(weekDay(d)))return 'closed'
  const exSig=Object.keys(sel.extras).sort().join(',')
  const cKey=`${data.version}|${data.now}|${r.id}|${sel.people}|${sel.duration}|${exSig}`
  if(cKey!==dayStatusCacheKey){dayStatusCacheKey=cKey;dayStatusCache=new Map()}
  const hit=dayStatusCache.get(d)
  if(hit)return hit
  const dur=Math.max(minimum(c,r,d),sel.duration)
  const n=validStartsFor(r,d,dur).length
  const maxSlots=Math.max(1,(c.close-c.open-dur)*2+1)
  const st=n===0?'busy':(n<=8||n/maxSlots<=0.48)?'few':'free'
  dayStatusCache.set(d,st)
  return st
}

function renderDateCarouselHTML(r){
  const c=data.config, totalDays=Math.min(14,c.horizon+1)
  const days=Array.from({length:totalDays},(_,k)=>plusDay(today,k))
  if(!days.includes(sel.date))days.push(sel.date)
  const selMap=selectedDaysMap()
  for(const sd of selMap.keys())if(!days.includes(sd))days.push(sd)
  days.sort()
  return days.map(d=>{
    const st=dayStatusForRoom(d,r), closed=st==='closed', isSpec=!closed&&c.specialDays.includes(d)
    const selH=selMap.get(d)||0
    const lbl=d===today?'Сег':dateLabel(d,{weekday:'short'})
    const tip=closed?'Выходной день клуба':selH?`Выбрано: ${hours(selH)}`:isSpec?'Праздничный тариф':dateLabel(d)
    const indicator=selH?`<em class="dayBadge" aria-hidden="true">${selH}ч</em>`:(!closed?`<i class="stripDot ${st}" aria-hidden="true"></i>`:'')
    return b('pickDay',`<span>${lbl}</span><b>${Number(d.slice(-2))}</b>${indicator}`,(sel.date===d?'on ':'')+'st-'+st+(isSpec?' isSpecial':'')+(selH?' hasSel':''),`data-value="${d}" aria-label="${dateLabel(d)}${selH?', выбрано '+hours(selH):''}${closed?', выходной':isSpec?', праздничный тариф':''}" title="${tip}" aria-selected="${sel.date===d}" ${closed?'disabled':''}`)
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
  const dayBlocks=blocksForDate(sel.date)
  const rightIdx=dayBlocks.findIndex(b=>b.start+b.duration*60===m)
  const leftIdx=dayBlocks.findIndex(b=>b.start-60===m)
  if(rightIdx>=0&&leftIdx>=0){
    const mergedDur=dayBlocks[rightIdx].duration+1+dayBlocks[leftIdx].duration
    const others=dayBlocks.filter((_,k)=>k!==rightIdx&&k!==leftIdx)
    return mergedDur<=maxD&&isBlockValid(r,sel.date,dayBlocks[rightIdx].start,mergedDur,others)
  }
  if(rightIdx>=0){
    const blk=dayBlocks[rightIdx], others=dayBlocks.filter((_,k)=>k!==rightIdx)
    return blk.duration<maxD&&isBlockValid(r,sel.date,blk.start,blk.duration+1,others)
  }
  if(leftIdx>=0){
    const blk=dayBlocks[leftIdx], others=dayBlocks.filter((_,k)=>k!==leftIdx)
    return blk.duration<maxD&&m>=c.open*60&&isBlockValid(r,sel.date,m,blk.duration+1,others)
  }
  return false
}

function findNewBlockForHour(r,m,dayOthers=blocksForDate(sel.date),precomp=null){
  const c=data.config, minD=minimum(c,r,sel.date)
  const extra=precomp?null:busyFromBlocks(r,sel.date,dayOthers)
  const availMin=precomp?precomp.availMin:validStartsFor(r,sel.date,minD,extra)
  if(availMin.includes(m))return {date:sel.date,start:m,duration:minD}
  const covering=availMin.filter(s=>s%60===0&&m>=s&&m<s+minD*60)
  if(covering.length)return {date:sel.date,start:covering[covering.length-1],duration:minD}
  // Check if ending right at 24:00 (midnight stitchable) makes it valid
  const availEnd=precomp?precomp.availEnd:validStartsFor(r,sel.date,minD,extra,{noCleanAfter:true})
  if(availEnd.includes(m)&&(m+minD*60)===DAY)return {date:sel.date,start:m,duration:minD}
  const covEnd=availEnd.filter(s=>s%60===0&&(s+minD*60)===DAY&&m>=s&&m<DAY)
  if(covEnd.length)return {date:sel.date,start:covEnd[covEnd.length-1],duration:minD}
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
    if((a[k].date||'')!==(b[k].date||'')||a[k].start!==b[k].start||a[k].duration!==b[k].duration)return false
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
      if(d>=minD){valid.push({date,start:s,duration:d});continue}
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

function renderSelectedPlanHTML(){
  if(!sel.blocks.length)return ''
  const uDays=new Set(sel.blocks.map(b=>b.date)).size
  const totH=sel.blocks.reduce((s,b)=>s+b.duration,0)
  const hasStitch=sel.blocks.some((b,k)=>sel.blocks[k+1]&&(dayOf(b.date)+b.start+b.duration*60)===(dayOf(sel.blocks[k+1].date)+sel.blocks[k+1].start))
  const chips=sel.blocks.map((blk,idx)=>{
    const cur=blk.date===sel.date
    const span=`${hhmm(blk.start)}–${hhmm(blk.start+blk.duration*60)}`
    return `<div class="planChip ${cur?'isCur':''}">
      <button type="button" class="planChipGo" data-act="jumpBlockDate" data-value="${blk.date}" title="Перейти к ${dateLabel(blk.date)}"><b>${shortDate(blk.date)}</b><span>${span}</span><em>${blk.duration} ч</em></button>
      <button type="button" class="planChipDel" data-act="removeBlock" data-idx="${idx}" aria-label="Убрать ${shortDate(blk.date)} ${span}" title="Убрать интервал">${i('close',12)}</button>
    </div>`
  }).join('')
  return `<div class="selPlan" id="selPlan">
    <div class="selPlanHead">
      <span>Выбрано: <b>${uDays} ${plural(uDays,'день','дня','дней')} · ${hours(totH)}</b>${hasStitch?' · <em class="stitchTag">стыковка</em>':''}</span>
      ${b('clearBlocks','Очистить всё','textLink planClearBtn')}
    </div>
    <div class="planChips" role="list" aria-label="Выбранные дни и интервалы">${chips}</div>
  </div>`
}

function findStepDate(dir){
  if(!data||!sel.date)return null
  const c=data.config, maxD=plusDay(today,c.horizon)
  let cur=sel.date
  for(let k=0;k<=c.horizon+2;k++){
    cur=plusDay(cur,dir>0?1:-1)
    if(cur<today||cur>maxD)return null
    if(!c.closedDays.includes(weekDay(cur)))return cur
  }
  return null
}
function stepScheduleDay(dir){
  const target=findStepDate(dir)
  if(!target){haptic('warning');return false}
  haptic('light')
  lastDayDir=dir>0?1:-1
  sel.date=target
  updateUI(!sel.blocks.length&&!sel.cleared)
  return true
}

function renderCinemaScheduleHTML(r,avail){
  const c=data.config
  const isWknd=weekend(c,sel.date), evMin=c.evening*60, minD=minimum(c,r,sel.date)
  const hoursList=[]
  for(let h=c.open;h<c.close;h++)hoursList.push(h*60)

  const isSpecDay=c.specialDays.includes(sel.date)
  const ratePills=isWknd
    ?`<span class="ratePill isWarm">${isSpecDay?'Праздник':'Выходной'} · <b>${rub(r.weekend)}</b>/ч</span>`
    :r.weekday===r.eveningRate
      ?`<span class="ratePill">Тариф · <b>${rub(r.weekday)}</b>/ч</span>`
      :`<span class="ratePill">Днём <b>${rub(r.weekday)}</b>/ч</span><span class="ratePill isWarm">с ${hhmm(evMin)} · <b>${rub(r.eveningRate)}</b>/ч</span>`

  const dayBlocks=blocksForDate(sel.date)
  const dayExtraBusy=busyFromBlocks(r,sel.date,dayBlocks)
  const preNewBlock={
    availMin:validStartsFor(r,sel.date,minD,dayExtraBusy),
    availEnd:validStartsFor(r,sel.date,minD,dayExtraBusy,{noCleanAfter:true})
  }
  const cells=hoursList.map(m=>{
    const blk=hourBlockKind(r,sel.date,m)
    const occupied=Boolean(blk)
    const ownerBlk=dayBlocks.find(b=>m>=b.start&&m<b.start+b.duration*60)||null
    const inSel=Boolean(ownerBlk)
    const isFirst=inSel&&m===ownerBlk.start
    const isLast=inSel&&m===ownerBlk.start+(ownerBlk.duration-1)*60
    const isExt=!inSel&&!occupied&&canExtendHour(r,m)
    const canAddNew=!inSel&&!occupied&&!isExt&&Boolean(findNewBlockForHour(r,m,dayBlocks,preNewBlock))
    const canPick=inSel||isExt||canAddNew

    const cls=[
      'slotCell',
      inSel?'isPicked':blk==='clean'?'isClean':occupied?'isBusy':isExt?'isExtend':canPick?'isFree':'isMuted',
      isFirst?'isFirst':'',
      isLast?'isLast':''
    ].filter(Boolean).join(' ')

    let tag=''
    if(inSel){
      if(isLast&&ownerBlk.duration>minD)tag='−1 ч'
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
  if(!avail.length&&!dayBlocks.length){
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
  const allDayOn=allDay.length>0&&blocksEqual(dayBlocks,allDay)
  const isFull24=(c.close-c.open)===24&&allDay.length===1&&allDay[0].duration===24
  const allDayLbl=allDayOn?'Снять день':isFull24?'На сутки (24 ч)':`Весь день (${allDayHours} ч)`

  const prevDay=findStepDate(-1), nextDay=findStepDate(1)
  const rawDayLbl=sel.date===today
    ?`Сегодня, ${shortDate(sel.date)}`
    :sel.date===plusDay(today,1)
      ?`Завтра, ${shortDate(sel.date)}`
      :`${dateLabel(sel.date,{weekday:'short'}).replace(/\.$/,'')}, ${shortDate(sel.date)}`
  const dayNavLbl=rawDayLbl?rawDayLbl[0].toUpperCase()+rawDayLbl.slice(1):shortDate(sel.date)
  const slideCls=lastDayDir>0?' slideNext':lastDayDir<0?' slidePrev':''
  lastDayDir=0

  return `<div class="schedDayBar" role="group" aria-label="Переключение дня">
    <button type="button" class="schedDayBtn" data-act="stepDay" data-dir="-1" ${prevDay?'':'disabled'} aria-label="Предыдущий день" title="Предыдущий день">${i('left',15)}</button>
    <button type="button" class="schedDayCur" data-act="openCal" aria-label="Выбрать дату в календаре" title="Открыть календарь">${esc(dayNavLbl)}</button>
    <button type="button" class="schedDayBtn" data-act="stepDay" data-dir="1" ${nextDay?'':'disabled'} aria-label="Следующий день" title="Следующий день">${i('right',15)}</button>
  </div>
  <div class="schedHead">
    <div class="rateRow">${ratePills}</div>
    <div class="schedHeadActs">
      ${b('toggleBrush',brushMode?'Готово':'Выбрать',brushMode?'brushBtn on':'brushBtn',`aria-pressed="${brushMode}" title="${brushMode?'Завершить выделение проведением':'Режим выделения нескольких часов проведением пальца'}"`)}
      ${allDay.length?b('pickAllDay',allDayLbl,allDayOn?'allDayBtn on':'allDayBtn',`aria-pressed="${allDayOn}"`):''}
    </div>
  </div>
  ${brushMode?'<p class="brushBanner">Проведите пальцем по часам, чтобы выбрать или снять · затем нажмите «Готово»</p>':''}
  <div class="schedGrid ${brushMode?'isBrushMode':''}${slideCls}" role="group" aria-label="Выбор часов">${cells}</div>
  ${renderSelectedPlanHTML()}
  ${bottomBox}`
}

function handleCinemaTap(m){
  const c=data.config, r=activeRoom()
  const minD=minimum(c,r,sel.date), maxD=(c.close-c.open)
  const dayBlocks=blocksForDate(sel.date).map(b=>({...b}))
  haptic('light')

  // 1. Tapping an ALREADY SELECTED hour on current date ALWAYS removes
  const bIdx=dayBlocks.findIndex(b=>m>=b.start&&m<b.start+b.duration*60)
  if(bIdx>=0){
    const b=dayBlocks[bIdx]
    const endM=b.start+b.duration*60
    if(b.duration<=minD){
      dayBlocks.splice(bIdx,1)
      setDayBlocks(sel.date,dayBlocks)
      if(!sel.blocks.length)sel.cleared=true
      return updateUI(false)
    }
    if(m===endM-60){
      b.duration-=1
      lastAnimKey='slot-'+(b.start+(b.duration-1)*60)
      setDayBlocks(sel.date,dayBlocks)
      return updateUI(false)
    }
    if(m===b.start){
      b.start+=60; b.duration-=1
      lastAnimKey='slot-'+b.start
      setDayBlocks(sel.date,dayBlocks)
      return updateUI(false)
    }
    const leftH=(m-b.start)/60
    const rightH=(endM-(m+60))/60
    const replacement=[]
    if(leftH>=minD)replacement.push({date:sel.date,start:b.start,duration:leftH})
    if(rightH>=minD)replacement.push({date:sel.date,start:m+60,duration:rightH})
    dayBlocks.splice(bIdx,1,...replacement)
    setDayBlocks(sel.date,dayBlocks)
    if(!sel.blocks.length)sel.cleared=true
    return updateUI(false)
  }

  // 2. Tapping an ADJACENT free hour extends (or bridges two blocks on this date!)
  const rightIdx=dayBlocks.findIndex(b=>b.start+b.duration*60===m)
  const leftIdx=dayBlocks.findIndex(b=>b.start-60===m)
  if(rightIdx>=0&&leftIdx>=0){
    const mergedDur=dayBlocks[rightIdx].duration+1+dayBlocks[leftIdx].duration
    const others=dayBlocks.filter((_,k)=>k!==rightIdx&&k!==leftIdx)
    if(mergedDur<=maxD&&isBlockValid(r,sel.date,dayBlocks[rightIdx].start,mergedDur,others)){
      setDayBlocks(sel.date,[...others,{date:sel.date,start:dayBlocks[rightIdx].start,duration:mergedDur}])
      lastAnimKey='slot-'+m
      return updateUI(false)
    }
  }
  if(rightIdx>=0){
    const blk=dayBlocks[rightIdx], others=dayBlocks.filter((_,k)=>k!==rightIdx)
    if(blk.duration<maxD&&isBlockValid(r,sel.date,blk.start,blk.duration+1,others)){
      blk.duration+=1
      setDayBlocks(sel.date,dayBlocks)
      lastAnimKey='slot-'+m
      return updateUI(false)
    }
  }
  if(leftIdx>=0){
    const blk=dayBlocks[leftIdx], others=dayBlocks.filter((_,k)=>k!==leftIdx)
    if(blk.duration<maxD&&m>=c.open*60&&isBlockValid(r,sel.date,m,blk.duration+1,others)){
      blk.start=m; blk.duration+=1
      setDayBlocks(sel.date,dayBlocks)
      lastAnimKey='slot-'+m
      return updateUI(false)
    }
  }

  // 3. Tapping a SEPARATE free hour ADDS a new block (preserving blocks on this & all other days!)
  const added=findNewBlockForHour(r,m,dayBlocks)
  if(added){
    dayBlocks.push(added)
    setDayBlocks(sel.date,dayBlocks)
    lastAnimKey='slot-'+m
    return updateUI(false)
  }
  toast('На этот час нельзя собрать сеанс от '+minD+' ч')
}

function renderExtrasHTML(r){
  const c=data.config
  const items=c.extras.filter(e=>e.id!=='hot'||r.allowsHot)
  if(!items.length)return ''
  return items.map(e=>{
    const cnt=Math.max(0,Math.min(e.max||1,Math.round(Number(sel.extras[e.id])||0)))
    const isMulti=(e.max||1)>1
    if(!isMulti){
      const on=cnt>0
      return b('toggleExtra',`<span>${esc(e.title)}</span><em>+${rub(e.price)}</em>`,on?'exPill on':'exPill',`data-id="${e.id}" aria-pressed="${on}"`)
    }
    if(cnt===0){
      return b('stepExtra',`<span>${esc(e.title)}</span><em>+${rub(e.price)}/шт</em><b class="exAddPlus" aria-hidden="true">+</b>`,'exPill isMulti',`data-id="${e.id}" data-delta="1" aria-label="Добавить ${esc(e.title)}"`)
    }
    return `<div class="exQtyPill on" data-exid="${esc(e.id)}">
      <div class="exQtyInfo"><b>${esc(e.title)}</b><em>${cnt} × ${rub(e.price)} = ${rub(cnt*e.price)}</em></div>
      <div class="exQtyCtrl">
        ${iconBtn('stepExtra','minus',`Меньше · ${e.title}`,'exQtyBtn',`data-id="${e.id}" data-delta="-1"`)}
        <span class="exQtyNum" aria-live="polite">${cnt}</span>
        ${iconBtn('stepExtra','plus',`Больше · ${e.title}`,'exQtyBtn',`data-id="${e.id}" data-delta="1" ${cnt>=e.max?'disabled':''}`)}
      </div>
    </div>`
  }).join('')
}

function mountShell(){
  const c=data.config
  activeMediaKey=''
  lastRoomsKey=''
  lastMapKey=''
  mounted=true
  app.innerHTML=`<div class="homeHintBar" id="homeHint" role="region" aria-label="Сохранить приложение на экран телефона" hidden></div>
  <header class="appBar">
    <div class="wrap appBarIn">
      <div class="brandStack">${brand(c)}<span class="brandMeta">${hhmm(c.open*60)}–${hhmm(c.close*60)} · ${esc(c.address.split(',')[0])}</span></div>
      <div class="inline topBtns">
        <span id="authSlot"></span>
        ${b('chat',i('chat',18)+'<span>Помощник</span>','deskOnlyBtn')}
        ${b('mine',i('book',18)+'<span>Мои брони</span>','deskOnlyBtn')}
        ${iconBtn('openMap','pin','Яндекс Карты и маршрут','mapTopBtn')}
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
          <div class="pickedWrap" id="clearAllDaysWrap" hidden>
            <span class="pickedTag daysTag" id="daysCountTag"></span>
            <button type="button" class="clearSelBtn" data-act="clearBlocks" aria-label="Убрать все выбранные дни" title="Убрать все дни">${i('close',13)}</button>
          </div>
        </div>
        <div class="ctrlRow" id="ctrlRow"></div>
        <div class="dateCarouselWrap">
          ${iconBtn('scrollDates','left','Предыдущие дни','carArrow','data-dir="-1"')}
          <div class="dateCarousel" id="dateCarousel" role="listbox" aria-label="Лента дат"></div>
          ${iconBtn('scrollDates','right','Следующие дни','carArrow','data-dir="1"')}
          ${iconBtn('openCal','calendar','Полный календарь','carCalBtn')}
        </div>
      </div>

      <div class="paneBlock">
        <div class="blockHead">
          <span class="stepNum">2</span>
          <h2>Время посещения</h2>
          <div class="pickedWrap" id="pickedWrap" hidden>
            <span class="pickedTag" id="pickedTag"></span>
            <button type="button" class="clearSelBtn" data-act="clearDayBlocks" aria-label="Убрать часы за этот день" title="Убрать часы за этот день">${i('close',13)}</button>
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

      <div class="paneBlock locationPane" id="locationPane" aria-label="Расположение на Яндекс Картах"></div>
    </section>
  </main>

  <div class="stickyCheckout" id="stickyCheckout"></div>

  <nav class="tabBar" aria-label="Навигация приложения">
    ${b('tabBook',`${i('calendar',20)}<span>Запись</span>`,'tabBtn on')}
    ${b('chat',`${i('chat',20)}<span>Помощник</span>`,'tabBtn')}
    ${b('mine',`${i('book',20)}<span>Брони</span><em id="tabMineCount" class="tabBadge" hidden>0</em>`,'tabBtn')}
  </nav>
  <div class="smBackdrop" id="smBackdrop" data-act="closeMenu" aria-hidden="true"></div>
  <div class="smScope" id="smScope" aria-hidden="true">
    <div class="smPrelayers" aria-hidden="true">
      <div class="smPrelayer l1"></div>
      <div class="smPrelayer l2"></div>
    </div>
    <aside class="smPanel" id="smPanel" role="dialog" aria-modal="true" aria-label="Меню и контакты"></aside>
  </div>`
  bindRoomSwipe()
  bindKeyboardNav()
  bindGridDrag()
  bindSchedSwipe()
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
    const dayValid=normalizeHoursToBlocks(r,sel.date,hs,{autoExpandMin:commit&&mode==='add'})
    const allBlocks=[...otherDateBlocks(sel.date,sel.blocks),...dayValid].sort((a,b)=>(dayOf(a.date)+a.start)-(dayOf(b.date)+b.start))
    const visualHours=commit?blocksToHourSet(dayValid):new Set([...blocksToHourSet(dayValid),...(mode==='add'?[...hs]:[])])
    return {blocks:allBlocks,dayBlocks:dayValid,visualHours}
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
    const curDaySum=summarizeBlocks(data.config,r,blocksForDate(sel.date,blocks))
    const pWrap=$('#pickedWrap'), pTag=$('#pickedTag')
    if(pWrap)pWrap.hidden=!curDaySum
    if(pTag&&curDaySum)pTag.textContent=curDaySum.tag
    const dCnt=selectedDaysMap(blocks).size
    const cAllWrap=$('#clearAllDaysWrap'), dTag=$('#daysCountTag')
    if(cAllWrap)cAllWrap.hidden=dCnt<2
    if(dTag&&dCnt>=2)dTag.textContent=`${dCnt} ${plural(dCnt,'день','дня','дней')}`
    const scSpan=$('#stickyCheckout .scMeta span'), scB=$('#stickyCheckout .scMeta b')
    if(scSpan)scSpan.textContent=sum?sum.meta:'Выберите часы выше'
    if(scB)scB.textContent=sum?rub(sum.total):'0 ₽'
    const dDim=$('#deskBookBar .dim'), dStrong=$('#deskBookBar strong')
    if(dDim)dDim.textContent=sum?`${r.name} · ${sum.meta}`:'Выберите свободные часы'
    if(dStrong)dStrong.textContent=sum?rub(sum.total):'Часы не выбраны'
  }

  function cellAtPoint(x,y){
    const el=document.elementFromPoint(x,y)
    return el?.closest?.('.slotCell[data-value]')||null
  }

  function clearHold(state){
    if(state?.holdTimer){clearTimeout(state.holdTimer);state.holdTimer=null}
  }

  function onTouchMoveGuard(e){
    if(drag?.armed&&e.cancelable)e.preventDefault()
  }

  function onMove(e){
    if(!drag||e.pointerId!==drag.pointerId)return
    const dist=Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)
    if(!drag.armed){
      if(dist>=8){
        clearHold(drag)
        finish(e,true)
      }
      return
    }
    const cell=cellAtPoint(e.clientX,e.clientY)
    const curM=cell?+cell.dataset.value:drag.lastM
    if(!drag.moved&&(curM!==drag.startM||dist>=10)){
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
    if(!drag||(e&&e.pointerId!==drag.pointerId))return
    const state=drag
    drag=null
    gridDragArmed=false
    clearHold(state)
    window.removeEventListener('pointermove',onMove)
    window.removeEventListener('pointerup',onUp)
    window.removeEventListener('pointercancel',onCancel)
    window.removeEventListener('touchmove',onTouchMoveGuard)
    const grid=$('.schedGrid',host)
    if(grid){grid.classList.remove('isDragging');grid.classList.remove('isBrushArmed')}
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
    const curDay=blocksForDate(sel.date)
    const alreadyOn=curDay.some(b=>startM>=b.start&&startM<b.start+b.duration*60)
    const immediate=(e.pointerType==='mouse')||brushMode
    gridDragArmed=immediate
    drag={
      pointerId:e.pointerId,
      startM,
      lastM:startM,
      mode:alreadyOn?'remove':'add',
      armed:immediate,
      holdTimer:null,
      moved:false,
      previewApplied:false,
      startX:e.clientX,
      startY:e.clientY,
      baseBlocks:curDay.map(b=>({...b}))
    }
    if(!immediate){
      drag.holdTimer=setTimeout(()=>{
        if(!drag)return
        drag.armed=true
        gridDragArmed=true
        drag.holdTimer=null
        haptic('medium')
        const grid=$('.schedGrid',host)
        if(grid)grid.classList.add('isBrushArmed')
      },240)
    }
    window.addEventListener('pointermove',onMove,{passive:false})
    window.addEventListener('pointerup',onUp)
    window.addEventListener('pointercancel',onCancel)
    window.addEventListener('touchmove',onTouchMoveGuard,{passive:false})
  })
}

function bindSchedSwipe(){
  const host=$('#schedBody')
  if(!host)return
  let sx=0, sy=0, t0=0, tracking=false
  host.addEventListener('touchstart',e=>{
    if(e.touches.length!==1||brushMode||gridDragArmed){tracking=false;return}
    if(e.target?.closest?.('.planChips')){tracking=false;return}
    sx=e.touches[0].clientX
    sy=e.touches[0].clientY
    t0=Date.now()
    tracking=true
  },{passive:true})
  host.addEventListener('touchend',e=>{
    if(!tracking){return}
    tracking=false
    if(brushMode||gridDragArmed||!e.changedTouches.length)return
    const dx=e.changedTouches[0].clientX-sx
    const dy=e.changedTouches[0].clientY-sy
    const dt=Date.now()-t0
    if(dt<650&&Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.35){
      dragSuppressClick=Date.now()+360
      stepScheduleDay(dx<0?1:-1)
    }
  },{passive:true})
  host.addEventListener('touchcancel',()=>{tracking=false},{passive:true})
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
  warmRoomGallery(next)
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
    haptic('light'); sel.date=next.dataset.value
    updateUI(false)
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
  if(cap)cap.innerHTML=`${i('guests',14)} до ${r.capacity} · от ${minD} ч`
  const ov=$('#roomOverlay')
  if(ov)ov.innerHTML=`<div><h1>${esc(r.name)}</h1><p>${esc(r.feature)}</p></div><span class="roomRate">от ${rub(least(r))}<small>/ч</small></span>`
  const acts=$('#roomMediaActs')
  if(acts)acts.innerHTML=clip?b('toggleMotion',i(motionPaused?'play':'pause',13),'mediaPill iconPill',`aria-label="${motionPaused?'Включить живое фото':'Пауза живого фото'}" aria-pressed="${!motionPaused}"`):''
  const gPrev=$('#galPrev'), gNext=$('#galNext')
  if(gPrev)gPrev.hidden=gal.length<2
  if(gNext)gNext.hidden=gal.length<2
  const dots=$('#hallDots')
  if(dots)dots.innerHTML=gal.length>1?gal.map((_,k)=>`<i class="${k===pIdx?'on':''}"></i>`).join(''):''

  if(key!==activeMediaKey){
    activeMediaKey=key
    const slot=$('#roomMediaSlot')
    if(slot){
      const prevPosterSrc=$('.roomPoster.isReady',slot)?.getAttribute('src')||''
      const underHtml=prevPosterSrc&&prevPosterSrc!==poster?`<img class="roomPosterPrev" src="${esc(prevPosterSrc)}" alt="" aria-hidden="true">`:''
      const preDecoded=warmedDone.has(poster)
      activePosterReady=preDecoded||!underHtml
      slot.innerHTML=`${underHtml}<img class="roomPoster${(preDecoded||!underHtml)?' isReady':''}" src="${poster}" width="960" height="540" fetchpriority="high" decoding="async" alt="${esc(r.name)}">`+(useVid
        ?`<video class="roomLiveVid" muted loop playsinline preload="none" aria-label="${esc(r.name)}"></video>`
        :'')
      const pImg=$('.roomPoster',slot)
      const rv=$('.roomLiveVid',slot)
      let readyFired=false
      const startVid=()=>{
        if(!rv||!rv.isConnected||activeMediaKey!==key)return
        const reveal=()=>{rv.classList.add('isReady')}
        rv.addEventListener('loadeddata',reveal,{once:true})
        rv.addEventListener('playing',reveal,{once:true})
        rv.src=clip
        rv.muted=true
        rv.play().catch(()=>{})
      }
      const onPosterReady=()=>{
        if(readyFired||!pImg||!pImg.isConnected||activeMediaKey!==key)return
        readyFired=true
        activePosterReady=true
        if(pImg.naturalWidth>0)warmedDone.add(poster)
        pImg.classList.add('isReady')
        const prevEl=$('.roomPosterPrev',slot)
        if(prevEl)setTimeout(()=>prevEl.remove(),260)
        if(rv)requestAnimationFrame(startVid)
      }
      if(pImg){
        if(pImg.complete&&pImg.naturalWidth>0){
          onPosterReady()
        }else{
          pImg.addEventListener('load',onPosterReady,{once:true})
          pImg.addEventListener('error',onPosterReady,{once:true})
          if(typeof pImg.decode==='function')pImg.decode().then(onPosterReady,()=>{})
          setTimeout(onPosterReady,650)
        }
      }
    }
    const dd=$('#deskDetails')
    if(dd)dd.innerHTML=`<p class="sub">${esc(r.description)}</p>
      <div class="specTags">${r.features.map(f=>`<span>${esc(f)}</span>`).join('')}</div>
      <div class="clubCard">
        <img src="${img(c.clubPhoto||(roomGallery(r)[1]||roomGallery(r)[0]||'services'))}" width="1350" height="900" loading="lazy" alt="К вашему визиту">
        <div>
          <strong>К вашему визиту</strong>${ratingLine(c)}
          <p class="dim">${esc(c.about)}</p>
          <div class="clubLinks">
            ${c.phone?`<a href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}
            ${b('openYandexRoute',i('pin',13)+' Маршрут в Яндекс Картах','textLink')}
            ${b('openMap','Показать карту','textLink')}
            ${b('copyGuestLink','Скопировать ссылку для друзей','textLink')}
          </div>
        </div>
      </div>`
  }
}

function summarizeBlocks(c,r,list=sel.blocks){
  if(!list.length)return null
  const ordered=[...list].sort((a,b)=>(dayOf(a.date)+a.start)-(dayOf(b.date)+b.start))
  let total=0, totalH=0
  const spans=[], dates=[]
  ordered.forEach((blk,idx)=>{
    const d=blk.date||sel.date
    const qBill=quote(c,{room:r.id,date:d,start:blk.start,people:sel.people,duration:blk.duration,extras:idx===0?sel.extras:{}})
    total+=qBill.total
    totalH+=blk.duration
    spans.push(`${hhmm(blk.start)}–${hhmm(blk.start+blk.duration*60)}`)
    if(!dates.includes(d))dates.push(d)
  })
  const dCnt=dates.length
  const meta=dCnt===1
    ?`${shortDate(dates[0])} · ${spans.join(' + ')}`
    :`${shortDate(dates[0])}–${shortDate(dates[dCnt-1])} (${dCnt} ${plural(dCnt,'день','дня','дней')}) · ${hours(totalH)}`
  const tag=dCnt>1
    ?`${dCnt} ${plural(dCnt,'день','дня','дней')} · ${hours(totalH)}`
    :ordered.length===1?`${spans[0]} · ${hours(totalH)}`:`${ordered.length} ${plural(ordered.length,'сеанс','сеанса','сеансов')} · ${hours(totalH)}`
  return {total,totalH,count:ordered.length,days:dCnt,tag,short:spans.join(' + '),meta}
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
  if(c.logo){const fav=document.querySelector('link[rel="icon"]');if(fav&&fav.dataset.club!==c.logo){fav.href=mediaUrl(c.logo);fav.dataset.club=c.logo}}

  // 1. Auth pill + badge
  const aSlot=$('#authSlot')
  if(aSlot)aSlot.innerHTML=b('auth',i('guests',16)+`<span>${esc(authLabel)}</span>`,prof.verified?'authPill verifiedPill':'authPill')
  syncTabBadge()

  // 2. Swipeable Bath Photo Cards carousel (zero-flicker cached DOM + pure horizontal centering)
  const rTabs=$('#roomTabs')
  if(rTabs){
    const rKey=rooms.map(rm=>`${rm.id}|${rm.name}|${rm.capacity}|${least(rm)}|${roomGallery(rm)[0]||rm.photo}`).join(';')+'|'+data.version
    if(rKey!==lastRoomsKey||!rTabs.children.length){
      const prevScroll=rTabs.scrollLeft
      lastRoomsKey=rKey
      rTabs.innerHTML=rooms.map(rm=>{
        const cover=img(roomGallery(rm)[0]||rm.photo)
        const on=rm.id===r.id
        return b('pickRoom',`<span class="rCardThumb"><img src="${cover}" width="320" height="200" loading="eager" decoding="async" alt=""><i class="rCardDot" aria-hidden="true"></i></span><span class="rCardBody"><strong>${esc(rm.name)}</strong><span class="rCardMeta">до ${rm.capacity} · <em>от ${rub(least(rm))}</em></span></span>`,on?'rTab on':'rTab',`role="tab" aria-selected="${on}" data-room="${rm.id}"`)
      }).join('')
      rTabs.scrollLeft=prevScroll
    }else{
      for(const el of $$('.rTab',rTabs)){
        const on=el.dataset.room===r.id
        el.classList.toggle('on',on)
        el.setAttribute('aria-selected',String(on))
      }
    }
    const activeCard=$('.rTab.on',rTabs)
    if(activeCard&&rTabs.scrollWidth>rTabs.clientWidth+2){
      const targetLeft=Math.max(0,activeCard.offsetLeft-(rTabs.clientWidth-activeCard.offsetWidth)/2)
      if(Math.abs(rTabs.scrollLeft-targetLeft)>4)rTabs.scrollTo({left:targetLeft,behavior:'smooth'})
    }
  }
  syncRoomMedia(r,minD)

  // 3. Date carousel · PURE horizontal centering (NEVER scrollIntoView!) + skip rebuild when unchanged -> 0px vertical jump!
  const mLbl=$('#monthLbl')
  if(mLbl)mLbl.textContent=dateLabel(sel.date,{month:'long'})
  const car=$('#dateCarousel')
  const selSig=[...selectedDaysMap()].map(([d,h])=>d+':'+h).join(',')
  const carKey=`${r.id}|${sel.date}|${sel.duration}|${data.version}|${Object.keys(sel.extras).sort().join(',')}|${selSig}`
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
        const active=Boolean(blocksForDate(sel.date).length)&&sel.duration===h
        return b('pickDur',h+' ч',active?'durBtn on':'durBtn',`data-value="${h}" aria-pressed="${active}" ${dis?`disabled title="Минимум ${minD} ч на эту дату"`:''}`)
      }).join('')}</div>
    </div>`

  // 5. Block 1 multi-day clear cross + Block 2 current-day tag & clear cross
  const dayCount=selectedDaysMap().size
  const cAllWrap=$('#clearAllDaysWrap'), dTag=$('#daysCountTag')
  if(cAllWrap)cAllWrap.hidden=dayCount<2
  if(dTag&&dayCount>=2)dTag.textContent=`${dayCount} ${plural(dayCount,'день','дня','дней')}`

  const daySum=summarizeBlocks(c,r,blocksForDate(sel.date))
  const pWrap=$('#pickedWrap'), pTag=$('#pickedTag')
  if(pWrap)pWrap.hidden=!daySum
  if(pTag&&daySum)pTag.textContent=daySum.tag
  const sBody=$('#schedBody')
  if(sBody)sBody.innerHTML=renderCinemaScheduleHTML(r,avail)

  // 6. Extras strip
  const eStrip=$('#extraStrip')
  if(eStrip)eStrip.innerHTML=renderExtrasHTML(r)

  // 6b. Embedded Yandex Maps Location & 1-Tap Route Block (cached via lastMapKey -> 0 iframe reloads!)
  const locEl=$('#locationPane')
  if(locEl){
    const ym=yandexMapLinks(c)
    const mKey=`${c.name}|${c.address}|${ym.widgetUrl}|${ym.routeUrl}|${c.open}-${c.close}`
    if(mKey!==lastMapKey||!locEl.children.length){
      lastMapKey=mKey
      locEl.innerHTML=`<div class="blockHead">
          <span class="locPinIc" aria-hidden="true">${i('pin',14)}</span>
          <h2>Как добраться</h2>
          ${b('openMap','Крупнее '+i('expand',13),'locExpandBtn')}
        </div>
        <div class="locMeta">
          <strong>${esc(c.address)}</strong>
          <span>Открыто ${hhmm(c.open*60)}–${hhmm(c.close*60)}${c.phone?' · '+prettyPhone(c.phone):''}</span>
        </div>
        ${ym.widgetUrl?`<div class="ymapWrap">
          <iframe class="ymapFrame" src="${esc(ym.widgetUrl)}" title="Яндекс Карты · ${esc(c.name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
          <span class="ymapBadge">Яндекс Карты</span>
        </div>`:''}
        <div class="locActs">
          ${ym.routeUrl?b('openYandexRoute',i('pin',16)+'<span>Построить маршрут</span>','solid locRouteBtn'):''}
          ${ym.pointUrl?b('openYandexMap',`<span>Открыть в Яндекс Картах</span>${i('ext',15)}`,'outline locOpenBtn'):''}
        </div>`
    }
  }

  // 7. Desktop & Mobile Checkout bars
  const totalChanged=prevTotal!==null&&sum&&prevTotal!==sum.total
  prevTotal=sum?sum.total:null
  const pulseCls=totalChanged?'pricePulse':''

  const dBar=$('#deskBookBar')
  if(dBar)dBar.innerHTML=`<div>
      <span class="dim">${sum?`${esc(r.name)} · ${sum.meta}`:'Выберите свободные часы'}</span>
      <strong class="${pulseCls}">${sum?rub(sum.total):'Часы не выбраны'}${sum&&sel.people>=2?` <small>≈ ${rub(Math.round(sum.total/sel.people))}/чел.</small>`:''}</strong>
    </div>
    ${b('bookNow','Записаться '+i('arrow',17),'solid',sum?'':'disabled')}`

  const sBar=$('#stickyCheckout')
  if(sBar)sBar.innerHTML=`<div class="scMeta">
      <span>${sum?sum.meta:'Выберите часы выше'}</span>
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
    const sMap=selectedDaysMap()
    body=calendar(month,copy.date,today,plusDay(today,c.horizon),c.closedDays,d=>dayStatusForRoom(d,r),d=>sMap.get(d)||0)
  }
  if(key==='people')body=`<div class="flow"><div class="row"><strong>Сколько вас будет?</strong><div class="stepper">${iconBtn('step','minus','Меньше','',`data-delta="-1" ${copy.people<=1?'disabled':''}`)}<b>${copy.people}</b>${iconBtn('step','plus','Больше','',`data-delta="1" ${copy.people>=(limits.max||maxParty(c))?'disabled':''}`)}</div></div>${b('pickDone','Готово','solid wide')}</div>`
  if(key==='duration'){
    const lo=limits.min||Math.min(...c.rooms.filter(r=>r.enabled).map(r=>minimum(c,r,copy.date))), hi=(c.close-c.open)
    const list=Array.from({length:hi-lo+1},(_,k)=>lo+k)
    body=`<div class="flow"><div class="chips">${list.map(h=>b('setHours',hours(h),copy.duration===h?'on':'',`data-value="${h}" aria-pressed="${copy.duration===h}"`)).join('')}</div></div>`
  }
  show(head+`<div class="pad">${body}</div>`,'smallDialog')
}

function openMapModal(){
  if(!data)return
  closeMenu(true)
  const c=data.config, ym=yandexMapLinks(c)
  haptic('light')
  show(titleBar('Как добраться')+`<div class="pad flow mapModalBody">
    <div class="locMeta">
      <strong>${esc(c.name)}</strong>
      <span>${esc(c.address)}</span>
      <span>Открыто ${hhmm(c.open*60)}–${hhmm(c.close*60)}${c.reviews?.enabled&&c.reviews.rating?` · ★ ${Number(c.reviews.rating).toFixed(1)}`:''}</span>
    </div>
    ${ym.widgetUrl?`<div class="ymapWrap isModal">
      <iframe class="ymapFrame" src="${esc(ym.widgetUrl)}" title="Яндекс Карты · ${esc(c.name)}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      <span class="ymapBadge">Яндекс Карты</span>
    </div>`:''}
    <div class="flow">
      ${ym.routeUrl?b('openYandexRoute',i('pin',17)+'<span>Построить маршрут в Яндекс Картах</span>','solid wide'):''}
      ${ym.pointUrl?b('openYandexMap',`<span>Открыть точку в Яндекс Картах</span>${i('ext',16)}`,'outline wide'):''}
      <div class="pair">
        ${c.address?b('copyClubAddr',i('send',15)+' Скопировать адрес','light'):''}
        ${c.phone?`<a class="light" href="tel:${esc(c.phone)}">${i('phone',15)} Позвонить</a>`:''}
      </div>
    </div>
  </div>`,'smallDialog')
}

function renderMenuPanel(){
  const panel=$('#smPanel')
  if(!panel||!data)return
  const c=data.config, prof=loadProfile(), dark=currentTheme()==='dark', cnt=savedBookingCount()
  const fullUrl=new URL(pageHref(),location.href).href
  const profileSub=prof.verified?(prof.name.split(' ')[0]||prof.telegram||'Подключён'):'Войти'
  panel.innerHTML=`<div class="smTop">
      <span class="smEyebrow">МЕНЮ · ${esc(c.name)}</span>
      <button type="button" class="smCloseBtn" data-act="closeMenu" aria-label="Закрыть меню">Закрыть ${i('close',13)}</button>
    </div>
    <div class="smScroll">
      <section class="smBlock">
        <p class="smSecLbl">Основное</p>
        <nav class="smNav" aria-label="Основные разделы">
          <div class="smRowMask"><button type="button" class="smNavItem" style="--sm-i:0" data-act="auth"><span class="smNum">01</span><span class="smLabel">Профиль</span><span class="smMetaPill ${prof.verified?'isOn':''}">${esc(profileSub)}</span></button></div>
          <div class="smRowMask"><button type="button" class="smNavItem" style="--sm-i:1" data-act="chat"><span class="smNum">02</span><span class="smLabel">Помощник</span><span class="smMetaTxt">подбор времени</span></button></div>
          <div class="smRowMask"><button type="button" class="smNavItem" style="--sm-i:2" data-act="mine"><span class="smNum">03</span><span class="smLabel">Мои брони</span>${cnt?`<span class="smCountPill">${cnt>9?'9+':cnt}</span>`:'<span class="smMetaTxt">история</span>'}</button></div>
        </nav>
      </section>

      <section class="smBlock smFade" style="--sm-f:0">
        <p class="smSecLbl">Приложение и доступ</p>
        <div class="smUtilGrid">
          <button type="button" class="smTile" data-act="toggleTheme"><span class="smTileIc">${i(dark?'sun':'moon',18)}</span><span class="smTileLbl">${dark?'Светлая тема':'Тёмная тема'}</span></button>
          <button type="button" class="smTile" data-act="install"><span class="smTileIc">${i('download',18)}</span><span class="smTileLbl">На главный экран</span></button>
        </div>
        <div class="smLinkGroup">
          ${b('copyGuestLink',`<span>Скопировать ссылку для друзей</span>${i('send',15)}`,'smGroupRow')}
          ${b('openFullSite',`<span>Открыть сайт в браузере</span>${i('ext',15)}`,'smGroupRow fullSiteMenuBtn',`data-value="${esc(fullUrl)}"`)}
        </div>
      </section>

      <footer class="smFooter smFade" style="--sm-f:1">
        <p class="smSecLbl">Клуб и контакты</p>
        <div class="smClubBox">
          <strong>${esc(c.address)}</strong>
          <span class="dim">Открыто ${hhmm(c.open*60)}–${hhmm(c.close*60)}</span>
          ${ratingLine(c)}
          ${(()=>{const tgH=c.assistant?.managerTelegram&&!c.assistant.managerTelegram.includes('hvoya_manager')?c.assistant.managerTelegram:'';const tgU=tgH?(tgH.startsWith('http')?tgH:'https://t.me/'+encodeURIComponent(tgH.replace(/^@+/,''))):'';return (c.phone||c.map||c.vk||tgU)?`<div class="smClubLinks">${c.phone?`<a href="tel:${esc(c.phone)}">${i('phone',14)} ${prettyPhone(c.phone)}</a>`:''}${tgU?`<a href="${esc(tgU)}" target="_blank" rel="noopener noreferrer">Telegram ${i('ext',13)}</a>`:''}${c.vk?`<a href="${esc(c.vk)}" target="_blank" rel="noopener noreferrer">VK ${i('ext',13)}</a>`:''}${b('openMap',i('pin',14)+' Карта','smInlineBtn')}${b('openYandexRoute','Маршрут '+i('ext',13),'smInlineBtn')}</div>`:''})()}
        </div>
        <div class="smBottomLinks">
          <button type="button" class="smQuietLink" data-act="terms">Условия записи</button>
        </div>
      </footer>
    </div>`
}

function closeMenu(instant=false){
  if(!menuOpen)return
  menuOpen=false
  const scope=$('#smScope'), backdrop=$('#smBackdrop'), menuBtn=$('[data-act="menu"]')
  if(scope){
    scope.classList.remove('isOpen')
    scope.setAttribute('aria-hidden','true')
  }
  if(backdrop)backdrop.classList.remove('isOpen')
  if(menuBtn)menuBtn.setAttribute('aria-expanded','false')
  document.documentElement.classList.remove('menuOpen')
  syncBackButton(dlg.open)
  if(!instant&&menuLastFocus?.isConnected)menuLastFocus.focus({preventScroll:true})
  menuLastFocus=null
}

function showMenu(){
  if(dlg.open)close()
  if(!$('#smScope'))mountShell()
  renderMenuPanel()
  const scope=$('#smScope'), backdrop=$('#smBackdrop'), menuBtn=$('[data-act="menu"]')
  if(!scope)return
  menuLastFocus=document.activeElement
  menuOpen=true
  document.documentElement.classList.add('menuOpen')
  if(menuBtn)menuBtn.setAttribute('aria-expanded','true')
  scope.setAttribute('aria-hidden','false')
  void scope.offsetWidth
  scope.classList.add('isOpen')
  if(backdrop)backdrop.classList.add('isOpen')
  syncBackButton(true)
  haptic('light')
  const closeBtn=$('.smCloseBtn',scope)
  if(closeBtn)closeBtn.focus({preventScroll:true})
}

const HOME_HINT_KEY='hvoya-home-hint:v1'
let homeHintClosed=false
function isHomeHintDismissed(){
  if(homeHintClosed)return true
  try{return localStorage.getItem(HOME_HINT_KEY)==='1'||localStorage.getItem('hvoya-home-added:v1')==='1'}catch{return false}
}
function hideHomeHint(persist=true){
  if(persist){
    homeHintClosed=true
    try{localStorage.setItem(HOME_HINT_KEY,'1')}catch{}
  }
  const el=$('#homeHint')
  if(el){el.hidden=true;el.classList.remove('isVisible')}
}
onHomeScreenAdded(()=>hideHomeHint(true))
onSdkReady(()=>{if(mounted)maybeShowHomeHint(true)})

async function maybeShowHomeHint(immediate=false){
  if(!isTma()||isHomeHintDismissed())return
  const plat=tmaPlatform()
  if(plat!=='ios'&&plat!=='android'&&!matchMedia('(max-width:860px)').matches)return
  const status=await checkHomeScreenStatus()
  if(status==='added'||isHomeHintDismissed()){hideHomeHint(status==='added');return}
  const el=$('#homeHint')
  if(!el)return
  const isIos=plat==='ios'
  const title='Установить как приложение'
  const appLbl=data?.config?.name==='Хвоя'?'Хвоя Бани':(data?.config?.name||'Хвоя Бани')
  const sub=isIos?`Отдельная иконка «${appLbl}» без Telegram`:`Отдельное приложение «${appLbl}» на экран`
  el.innerHTML=`<div class="wrap homeHintIn">
      <button type="button" class="homeHintBody" data-act="homeHintTap">
        <span class="homeHintIc">${i('download',14)}</span>
        <span class="homeHintTxt"><b>${title}</b><small>${sub}</small></span>
        <span class="homeHintUp" aria-hidden="true">${i('send',13)}</span>
      </button>
      <button type="button" class="homeHintClose" data-act="dismissHomeHint" aria-label="Скрыть подсказку" title="Скрыть">${i('close',13)}</button>
    </div>`
  const reveal=()=>{
    const box=$('#homeHint')
    if(!box||isHomeHintDismissed())return
    box.hidden=false
    requestAnimationFrame(()=>box.classList.add('isVisible'))
  }
  if(immediate||!el.hidden)reveal()
  else setTimeout(reveal,280)
}

async function installApp(){
  hideHomeHint(true)
  const plat=tmaPlatform(), isIos=plat==='ios', isAndroid=plat==='android'
  if(isTma()){
    const standaloneUrl=new URL(pageHref(),location.href)
    standaloneUrl.searchParams.set('install','1')
    const stepsHtml=isIos
      ?`<ol class="installSteps">
          <li>Нажмите кнопку ниже · откроется <b>Safari</b></li>
          <li>Внизу Safari нажмите <b>«Поделиться»</b> → <b>«На экран „Домой“»</b></li>
          <li>Появится отдельная иконка <b>«${esc(data.config.name==='Хвоя'?'Хвоя Бани':data.config.name)}»</b> с логотипом, открывается сразу без Telegram</li>
        </ol>`
      :`<ol class="installSteps">
          <li>Нажмите кнопку ниже · откроется <b>Chrome</b></li>
          <li>Нажмите <b>«Установить приложение»</b> (или <b>⋮ → Добавить на главный экран</b>)</li>
          <li>Появится отдельное приложение <b>«${esc(data.config.name==='Хвоя'?'Хвоя Бани':data.config.name)}»</b> без привязки к Telegram</li>
        </ol>`
    show(titleBar('Установить как приложение')+`<div class="pad flow">
      <p>Чтобы «${esc(data.config.name==='Хвоя'?'Хвоя Бани':data.config.name)}» открывалась как самостоятельное приложение (без возврата в Telegram), установите её через ${isIos?'Safari':'Chrome'}:</p>
      <div class="note">${stepsHtml}</div>
      ${b('openStandaloneInstall',i('download',17)+'Открыть в '+(isIos?'Safari':'Chrome')+' и установить','solid wide',`data-value="${esc(standaloneUrl.href)}"`)}
      ${canAddToHomeScreen()?b('tgQuickShortcut','Или быстрый ярлык через Telegram','textLink'):''}
    </div>`,'smallDialog')
    return
  }
  if(install){install.prompt();await install.userChoice;install=null;return}
  const webSteps=isIos
    ?`<ol class="installSteps"><li>Нажмите кнопку <b>«Поделиться»</b> внизу Safari</li><li>Выберите <b>«На экран „Домой“»</b></li><li>Нажмите <b>«Добавить»</b></li></ol>`
    :isAndroid
      ?`<ol class="installSteps"><li>Нажмите меню браузера <b>⋮</b> в правом верхнем углу</li><li>Выберите <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b></li><li>Подтвердите добавление иконки «${esc(data.config.name)}»</li></ol>`
      :`<p>В адресной строке браузера нажмите иконку установки приложения или добавьте страницу в закладки.</p>`
  show(titleBar(isIos?'На экран «Домой» (iPhone)':isAndroid?'Установить на Android':'На главный экран')+`<div class="pad flow">
    <p>Добавьте «${esc(data.config.name)}» на экран устройства, чтобы открывать бронирование как отдельное приложение.</p>
    <div class="note">${webSteps}</div>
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
  if(act==='pickRoom'){haptic('light');sel.room=room;sel.photoIdx=0;sel.blocks=[];sel.start=null;sel.cleared=false;updateUI(true);warmRoomGallery(activeRoom());return}
  if(act==='photoStep'){swipeSuppressClick=Date.now()+280;return stepPhoto(Number(dir||1))}
  if(act==='stepDay')return stepScheduleDay(Number(dir||1))
  if(act==='pickDay'){
    haptic('light')
    sel.date=value
    return updateUI(!sel.blocks.length&&!sel.cleared)
  }
  if(act==='jumpBlockDate'&&value){
    haptic('light')
    sel.date=value
    return updateUI(false)
  }
  if(act==='removeBlock'){
    haptic('light')
    const ix=Number(btn.dataset.idx)
    if(Number.isInteger(ix)&&ix>=0&&ix<sel.blocks.length){
      sel.blocks.splice(ix,1)
      if(!sel.blocks.length)sel.cleared=true
      syncPrimaryFromBlocks()
    }
    return updateUI(false)
  }
  if(act==='scrollDates'){
    const car=$('#dateCarousel')
    if(car)car.scrollBy({left:Number(dir||1)*190,behavior:'smooth'})
    return
  }
  if(act==='pickDur'){
    haptic('light')
    const r=activeRoom(), nextDur=+value
    sel.duration=nextDur; sel.cleared=false
    const dayBlocks=blocksForDate(sel.date).map(b=>({...b}))
    if(dayBlocks.length){
      const last=dayBlocks[dayBlocks.length-1]
      const others=dayBlocks.slice(0,-1)
      if(isBlockValid(r,sel.date,last.start,nextDur,others)){
        last.duration=nextDur
        setDayBlocks(sel.date,dayBlocks)
      }else{
        const avail=validStartsFor(r,sel.date,nextDur,busyFromBlocks(r,sel.date,others))
        const wAvail=avail.filter(m=>m%60===0)
        if(avail.length){last.start=(wAvail[0]??avail[0]); last.duration=nextDur; setDayBlocks(sel.date,dayBlocks)}
        else setDayBlocks(sel.date,others)
      }
      return updateUI(false)
    }
    const avail=validStartsFor(r,sel.date,nextDur)
    const wAvail=avail.filter(m=>m%60===0)
    if(avail.length){
      setDayBlocks(sel.date,[{date:sel.date,start:(wAvail[0]??avail[0]),duration:nextDur}])
    }
    return updateUI(false)
  }
  if(act==='cinemaTap'){if(Date.now()<dragSuppressClick)return;return handleCinemaTap(+value)}
  if(act==='toggleBrush'){
    haptic('light')
    brushMode=!brushMode
    return updateUI(false)
  }
  if(act==='pickAllDay'){
    haptic('light')
    const r=activeRoom()
    const allDay=computeAllDayBlocks(r,sel.date)
    if(!allDay.length)return
    const curDay=blocksForDate(sel.date)
    if(blocksEqual(curDay,allDay)){
      setDayBlocks(sel.date,[])
      if(!sel.blocks.length)sel.cleared=true
    }else{
      setDayBlocks(sel.date,allDay)
    }
    return updateUI(false)
  }
  if(act==='clearDayBlocks'){
    haptic('light')
    setDayBlocks(sel.date,[])
    if(!sel.blocks.length)sel.cleared=true
    return updateUI(false)
  }
  if(act==='clearBlocks'){haptic('light');sel.blocks=[];sel.start=null;sel.cleared=true;return updateUI(false)}
  if(act==='guestsStep'){
    haptic('light')
    const r=activeRoom()
    sel.people=Math.max(1,Math.min(r.capacity,sel.people+Number(delta)))
    return updateUI(false)
  }
  if(act==='stepExtra'){
    haptic('light')
    const ex=data.config.extras.find(e=>e.id===id)
    if(!ex)return
    const cur=Math.round(Number(sel.extras[id])||0)
    const next=Math.max(0,Math.min(ex.max||1,cur+Number(delta||1)))
    if(next<=0)delete sel.extras[id]
    else sel.extras[id]=next
    sel.cleared=false
    return updateUI(id==='hot')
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
    return openPicker('date',{room:sel.room,date:sel.date,people:sel.people,duration:sel.duration,extras:sel.extras},v=>{sel.date=v.date;updateUI(!sel.blocks.length&&!sel.cleared)})
  }
  if(act==='bookNow'){
    haptic('light')
    const r=activeRoom()
    return book.directCheckout(r.id,{date:sel.date,people:sel.people,duration:sel.duration,start:sel.start,blocks:sel.blocks.map(x=>({...x})),extras:{...sel.extras}})
  }
  if(act==='closeMenu'){haptic('light');closeMenu();return}
  if(act==='openFullSite'){haptic('light');closeMenu(true);return openExternalUrl(value||pageHref())}
  if(act==='copyGuestLink'){
    haptic('light')
    const link=new URL(pageHref(),location.href).href
    return copyText(link,'Ссылка для друзей скопирована',link)
  }
  if(act==='auth'){haptic('light');closeMenu(true);return book.openAuth()}
  if(act==='toggleTheme'){
    const next=toggleTheme()
    const tb=$('.themeBtn')
    if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',20);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
    syncMenuTheme()
    toast(next==='dark'?'Тёмная тема':'Светлая тема')
    return
  }
  if(act==='openMap')return openMapModal()
  if(act==='openYandexRoute'){
    haptic('light')
    const ym=yandexMapLinks(data.config)
    if(ym.routeUrl)return openExternalUrl(ym.routeUrl)
    return
  }
  if(act==='openYandexMap'){
    haptic('light')
    const ym=yandexMapLinks(data.config)
    if(ym.pointUrl)return openExternalUrl(ym.pointUrl)
    return
  }
  if(act==='copyClubAddr'){
    haptic('light')
    return copyText(data.config.address,'Адрес скопирован',data.config.address)
  }
  if(act==='menu')return menuOpen?closeMenu():showMenu()
  if(act==='tabBook'){haptic('light');closeMenu(true);window.scrollTo({top:0,behavior:'smooth'});return}
  if(act==='install'){closeMenu(true);return installApp()}
  if(act==='openStandaloneInstall'){haptic('light');close();return openExternalUrl(value||pageHref())}
  if(act==='tgQuickShortcut'){haptic('light');close();addToHomeScreen();toast('Открываем добавление ярлыка…');return}
  if(act==='dismissHomeHint'){haptic('light');hideHomeHint(true);return}
  if(act==='homeHintTap'){haptic('light');return installApp()}
  if(act==='toggleMotion'){haptic('light');motionPaused=!motionPaused;return updateUI(false)}
  if(act==='tour'){haptic('light');closeMenu(true);return ctx.tour()}
  if(act==='chat'){haptic('light');closeMenu(true);return (await loadChat()).open()}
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
  if(act==='details'){if(Date.now()<swipeSuppressClick||!activePosterReady)return;return book.detail(room,sel.photoIdx)}
  if(act==='choose'){
    const opts={}
    if(value)opts.date=value
    return book.start(room,opts)
  }
  if(act==='mine'){haptic('light');closeMenu(true);return book.mine()}
  if(act==='terms'){closeMenu(true);return book.terms()}
  if(act.startsWith('chat'))return (await loadChat()).click(act,btn)
  return book.click(act,btn,event)
})

const warmedUrls=new Set(), warmedDone=new Set()
function preloadImg(src){
  if(!src||warmedUrls.has(src))return Promise.resolve()
  warmedUrls.add(src)
  return new Promise(resolve=>{
    const im=new Image()
    im.decoding='async'
    const done=()=>{warmedDone.add(src);resolve()}
    im.onload=()=>im.decode?im.decode().then(done,done):done()
    im.onerror=done
    im.src=src
  })
}
function warmRoomGallery(rm){
  if(!rm)return
  for(const sl of roomGallery(rm))preloadImg(img(sl))
}
let warmed=false
function warmSiblingPosters(){
  if(warmed||!data)return
  warmed=true
  const cur=activeRoom()
  const enabled=data.config.rooms.filter(r=>r.enabled)
  const queue=[]
  if(cur)for(const sl of roomGallery(cur))queue.push(img(sl))
  for(const rm of enabled)if(rm.id!==cur?.id){const f=roomGallery(rm)[0];if(f)queue.push(img(f))}
  for(const rm of enabled)if(rm.id!==cur?.id){for(const sl of roomGallery(rm).slice(1))queue.push(img(sl))}
  const runBatch=async idx=>{
    if(idx>=queue.length)return
    await Promise.all(queue.slice(idx,idx+3).map(preloadImg))
    setTimeout(()=>runBatch(idx+3),40)
  }
  runBatch(0)
}
function checkHashShortcut(){
  const tgProf=consumeTgAuthHash()
  if(tgProf){
    if(data)updateUI(false)
    toast('Профиль Telegram запомнен: '+tgProf.name)
  }
  if(location.hash==='#mine'&&data){
    try{history.replaceState(null,'',location.pathname+location.search)}catch{}
    book.mine()
  }
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&menuOpen&&!dlg.open){e.preventDefault();closeMenu()}})
window.addEventListener('hashchange',checkHashShortcut)
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
setInterval(()=>{if(!document.hidden&&!dlg.open&&data)load(false).catch(()=>{})},25000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dlg.open&&data)load(false).catch(()=>{})})
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
load(true).then(()=>{
  checkHashShortcut()
  maybeShowHomeHint()
  if(!isTma()&&new URLSearchParams(location.search).get('install')==='1'){
    try{const u=new URL(location.href);u.searchParams.delete('install');history.replaceState(null,'',u.pathname+u.search+u.hash)}catch{}
    setTimeout(()=>installApp(),350)
  }
  setTimeout(warmSiblingPosters,450)
}).catch(errorPage)

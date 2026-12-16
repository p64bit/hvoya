import {$,$$,esc,button as b,iconBtn,brand,api,show,titleBar,dlg,toast,close,setDialogHook,calendar,addMonth,when,shortDate,errorPage,onAction,prettyPhone,urlOf,rootPath,mediaUrl,pageHref} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateOf,plusDay,dateLabel,weekDay,guests,hours,hhmm,rub,least,maxParty,roomOf,minimum,slots,quote,plural} from './domain.mjs'
import {createBooking} from './booking.mjs'
import {openTour} from './tour.mjs'
import {createChat} from './chat.mjs'
import {initTma,syncBackButton,hideMainButton,isTma,currentTheme,toggleTheme,haptic} from './tma.mjs'

const app=$('#app')
let data, version, today, selected={date:'',people:2,duration:3}, slide=0, filter='all', pick=null, install=null
const ctx={data:()=>data,defaults:()=>({...selected}),refresh:()=>load(false),pick:openPicker,goTo,tour:()=>openTour(ctx,book)}
const book=createBooking(ctx)
const chat=createChat(ctx,book)
const img=(id)=>mediaUrl(id,data?.version)
const labels={date:'Выберите дату',people:'Количество гостей',duration:'Длительность визита'}

function savedBookingCount(){
  try{const a=JSON.parse(localStorage.getItem('hvoya-bookings')||'[]');return Array.isArray(a)?a.length:0}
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

const stepper=(key,val,min,max,name)=>`<div class="stepper">${iconBtn('step','minus','Уменьшить '+name,'',`data-key="${key}" data-delta="-1" ${val<=min?'disabled':''}`)}<b>${val}</b>${iconBtn('step','plus','Увеличить '+name,'',`data-key="${key}" data-delta="1" ${val>=max?'disabled':''}`)}</div>`

function pickerRow(){
  return `<div class="findRow">
    ${b('param',`<span class="fieldLabel">Дата визита</span><strong>${dateLabel(selected.date,{day:'numeric',month:'long',weekday:'short'})}</strong>`,'findBtn','data-key="date"')}
    ${b('param',`<span class="fieldLabel">Гости</span><strong>${guests(selected.people)}</strong>`,'findBtn','data-key="people"')}
    ${b('param',`<span class="fieldLabel">Длительность</span><strong>${hours(selected.duration)}</strong>`,'findBtn','data-key="duration"')}
    ${b('find','Найти время '+i('arrow',18),'solid findAction')}
  </div>`
}

function render(){
  const c=data.config
  document.title=c.name+' · '+c.headline
  const pics=[{id:'hero',alt:c.name+' · бани у озера'},...c.rooms.filter(r=>r.enabled).map(r=>({id:r.photo,alt:r.name}))]
  const showTour=roomOf(c,'lake')?.enabled&&roomOf(c,'lake')?.tour
  const mineCount=savedBookingCount()
  slide=0
  app.innerHTML=`<section class="hero" id="home">
    <div class="gallery" aria-label="Галерея бань">${pics.map(({id,alt},index)=>`<img class="slide pic-${id} ${index===0?'active':''}" ${index===0?'fetchpriority="high" src':'loading="lazy" data-src'}=\"${img(id)}\" alt="${esc(alt)}" aria-hidden="${index!==0}">`).join('')}</div>
    <div class="wrap topBar">${brand(c)}
      <nav class="pageNav"><a href="#baths">Бани и цены</a><a href="#services">Услуги</a><a href="#contacts">Контакты</a></nav>
      <div class="inline topTools">${b('chat',i('chat',19)+'Помощник','helperNav')}${iconBtn('toggleTheme',currentTheme()==='dark'?'sun':'moon',currentTheme()==='dark'?'Светлая тема':'Тёмная тема','themeBtn')}${b('mine',i('book',19)+'Мои брони','myButton')}${iconBtn('menu','menu','Открыть меню','mobileNav')}</div>
    </div>
    <div class="wrap heroMain">
      <div class="intro">
        <a class="place" href="#contacts">${i('pin',18)}<span>${esc(c.address)}</span></a>
        <h1>${c.headline==='Бани на берегу озера'?'Бани на<br>берегу озера':esc(c.headline)}</h1>
        ${showTour?b('tour',i('cube',20)+'Осмотреть в 3D','view3d'):'<a class="view3d" href="#baths">Выбрать баню</a>'}
      </div>
      <div class="galTools">${iconBtn('prevPic','left','Предыдущее фото','galBtn')}<span id="counter" aria-live="polite">01 <em>/</em> 0${pics.length}</span>${iconBtn('nextPic','right','Следующее фото','galBtn')}</div>
    </div>
    <div class="wrap findBox" id="finder">${pickerRow()}</div>
  </section>
  <section class="wrap selection" id="baths">
    <div class="headRow"><div class="selectionTitle"><h2>Выберите баню</h2></div><div class="filterChips" role="group" aria-label="Фильтр бань"></div></div>
    <div id="rooms"></div>
  </section>
  <section class="wrap services" id="services">
    <div class="forYou">
      <h2>К вашему визиту</h2><p>${esc(c.about)}</p>
      <div class="addList">${c.extras.filter(e=>e.id!=='hot'||c.rooms.some(r=>r.enabled&&r.allowsHot)).map(e=>`<details><summary>${i(e.id,23)}<strong>${esc(e.title)}</strong><span>${rub(e.price)}</span>${i('plus',18)}</summary><p>${esc(e.detail)}${e.id==='hot'?' На подготовку нужно '+Math.max(c.lead,c.hotLead)+' мин.':''}</p></details>`).join('')}</div>
    </div>
    <img alt="Травяной чай, веники и халаты к вашему визиту" src="${img('services')}" loading="lazy" width="1350" height="900">
  </section>
  ${c.reviews?.enabled&&c.reviews.items?.length?`<section class="wrap reviewsSec" id="reviews">
    <div class="revHead">
      <div>
        <h2>Отзывы гостей</h2>
        <p class="sub">${esc(c.reviews.source||'Оценки гостей клуба')}</p>
      </div>
      <div class="ratingPill" aria-label="Рейтинг ${esc(c.reviews.rating)} из 5">
        <strong>★ ${Number(c.reviews.rating||5).toFixed(1)}</strong>
        <span>${c.reviews.count?c.reviews.count+' '+plural(c.reviews.count,'оценка','оценки','оценок'):'Проверено'}${c.reviews.source?' · '+esc(c.reviews.source):''}</span>
      </div>
    </div>
    <div class="revGrid">${c.reviews.items.map(it=>`<article class="revCard">
      <div class="revTop"><strong>${esc(it.author)}</strong><span class="revStars" aria-label="Оценка ${it.rating} из 5">${'★'.repeat(Math.max(1,Math.min(5,it.rating||5)))}</span></div>
      ${it.room?`<span class="revRoom">${esc(it.room)}</span>`:''}
      <p>${esc(it.text)}</p>
    </article>`).join('')}</div>
  </section>`:''}
  <footer id="contacts">
    <div class="wrap">
      <div class="contactGrid">
        <div>${brand(c)}<p>${esc(c.address)}</p>
          ${c.map?`<a class="mapLink" href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">Открыть карту ${i('ext',17)}</a>`:''}</div>
        <div><h3>Часы работы</h3><p>${hhmm(c.open*60)}–${hhmm(c.close*60)} ${c.closedDays.length?' · выходные '+c.closedDays.map(k=>['пн','вт','ср','чт','пт','сб','вс'][k]).join(', '):'ежедневно'}</p><p>Время местное</p></div>
        <div><h3>Связаться</h3>${c.phone?`<a class="mapLink" href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}${b('chat','Помощник по записи '+i('chat',19),'mapLink')}</div>
      </div>
      ${c.locationNote?`<p class="guide">${esc(c.locationNote)}</p>`:''}
      <div class="footNav">${b('install','На главный экран '+i('download',16),'onlyWeb')}${b('terms','Условия записи')}<a href="${pageHref('owner')}">${i('lock',15)} Кабинет владельца</a></div>
    </div>
  </footer>
  <nav class="tabBar" aria-label="Навигация приложения">
    ${b('tabBaths',`${i('house',21)}<span>Бани</span>`,'tabBtn on')}
    ${showTour?b('tour',`${i('cube',21)}<span>3D-тур</span>`,'tabBtn'):''}
    ${b('chat',`${i('chat',21)}<span>Помощник</span>`,'tabBtn')}
    ${b('mine',`${i('book',21)}<span>Брони</span><em id="tabMineCount" class="tabBadge" ${mineCount?'':'hidden'}>${mineCount>9?'9+':mineCount}</em>`,'tabBtn')}
  </nav>`
  renderCards()
}

function renderCards(){
  const c=data.config
  const filters=[['all','Все'],['hot','С чаном'],['small','До 4 гостей']].filter(([key])=>key==='all'||c.rooms.some(r=>r.enabled&&(key==='hot'?r.allowsHot:r.capacity<=4)))
  if(!filters.some(([k])=>k===filter))filter='all'
  const cmpBtn=c.rooms.filter(r=>r.enabled).length>1?b('compare','Сравнить','cmpChip'):''
  $('.filterChips').innerHTML=filters.map(([k,label])=>b('filter',label,k===filter?'on':'',`data-value="${k}" aria-pressed="${k===filter}"`)).join('')+cmpBtn
  const rooms=c.rooms.filter(r=>r.enabled&&(filter==='all'||(filter==='hot'?r.allowsHot:r.capacity<=4)))
  $('#rooms').dataset.size=String(rooms.length)
  $('#rooms').innerHTML=rooms.map(r=>{
    const lead=minimum(c,r,selected.date)
    const dur=Math.max(lead,selected.duration)
    let available=[], slotDate=selected.date
    try{
      available=slots(c,data.busy,{...selected,room:r.id,duration:dur},data.now)
      if(!available.length&&r.capacity>=selected.people){
        for(let k=1;k<=7;k++){
          const nd=plusDay(selected.date,k)
          if(nd>plusDay(today,c.horizon))break
          const ndur=Math.max(minimum(c,r,nd),selected.duration)
          const nxt=slots(c,data.busy,{...selected,date:nd,room:r.id,duration:ndur},data.now)
          if(nxt.length){available=nxt;slotDate=nd;break}
        }
      }
    }catch{}
    const hasFree=available.length>0
    const sdur=Math.max(minimum(c,r,slotDate),selected.duration)
    const dayTag=slotDate<=plusDay(today,1)?when(slotDate,today):shortDate(slotDate)
    const picks=hasFree?[...new Set([available[0],available[Math.floor(available.length/2)],available[available.length-1]].filter(x=>x!==undefined))].slice(0,3):[]
    return `<article class="card">
      <button class="photo" data-act="details" data-room="${r.id}" aria-label="Подробнее · ${esc(r.name)}">
        <img src="${img(r.photo)}" width="1350" height="900" alt="${esc(r.name)}">
        <span class="badge">${i('guests',15)} До ${r.capacity} чел.</span>
        ${r.tour?`<span class="badge3d">${i('cube',13)} 3D</span>`:''}
        <span class="openPhoto">${i('ext',18)}</span>
      </button>
      <div class="cardText">
        <div class="cardTop"><h3>${b('details',esc(r.name),'titleBtn',`data-room="${r.id}"`)}</h3><span class="price">от ${rub(least(r))}<small>/ч</small></span></div>
        <p>${esc(r.feature)} · от ${lead} ч</p>
        ${hasFree?`<div class="quickSlots" role="group" aria-label="Свободные окна · ${esc(r.name)}"><span class="qsLabel"><i class="liveDot" aria-hidden="true"></i>${esc(dayTag)}:</span>${picks.map(st=>b('quickSlot',hhmm(st),'qSlot',`data-room="${r.id}" data-date="${slotDate}" data-start="${st}" data-dur="${sdur}"`)).join('')}</div>`:`<p class="noSlotNote">${r.capacity<selected.people?'До '+r.capacity+' чел.':'Свободных окон нет на эту дату'}</p>`}
        <div class="pickRow">${b('choose','Выбрать время '+i('arrow',17),'outline wideCardBtn',`data-room="${r.id}" data-value="${slotDate}"`)}</div>
      </div>
    </article>`
  }).join('')
}

function compareRooms(){
  const c=data.config, rooms=c.rooms.filter(r=>r.enabled)
  const cards=rooms.map(r=>{
    const lead=minimum(c,r,selected.date), dur=Math.max(lead,selected.duration)
    let avail=[], est=0
    try{
      avail=slots(c,data.busy,{...selected,room:r.id,duration:dur},data.now)
      est=avail.length?Math.min(...avail.map(st=>quote(c,{...selected,room:r.id,duration:dur,start:st,extras:{}}).total)):quote(c,{...selected,room:r.id,duration:dur,start:c.open*60,extras:{}}).total
    }catch{}
    return `<article class="cmpCard">
      <div class="cmpHead"><img src="${img(r.photo)}" alt="${esc(r.name)}"><div><h3>${esc(r.name)}</h3><span class="sub">${esc(r.feature)}</span></div></div>
      <dl class="cmpSpecs">
        <div><dt>Вместимость</dt><dd>до ${r.capacity} чел.${r.included<r.capacity?' (вкл. '+r.included+')':''}</dd></div>
        <div><dt>Будни / Вечер</dt><dd>${rub(r.weekday)} / ${rub(r.eveningRate)} /ч</dd></div>
        <div><dt>Выходные</dt><dd>${rub(r.weekend)}/ч · от ${r.weekMin} ч</dd></div>
        <div><dt>Горячий чан</dt><dd>${r.allowsHot?'Да (+'+rub(c.extras[0].price)+')':'Нет'}</dd></div>
        <div><dt>Расчёт (${hours(dur)})</dt><dd><strong>${est?'от '+rub(est):'Уточнить дату'}</strong></dd></div>
      </dl>
      ${b('choose','Выбрать '+esc(r.name),'solid wide',`data-room="${r.id}"`)}
    </article>`
  }).join('')
  show(titleBar('Сравнение бань')+`<div class="pad flow"><p class="sub">Расчёт на ${dateLabel(selected.date)}, ${guests(selected.people)}</p><div class="cmpGrid">${cards}</div></div>`,'compareDialog')
}

function goTo(id){close();document.getElementById(id)?.scrollIntoView({behavior:'smooth'})}

function turn(delta){
  const slides=$$('.slide')
  if(slides.length<2)return
  slide=(slide+delta+slides.length)%slides.length
  const next=slides[slide]
  if(next.dataset.src){next.src=next.dataset.src;delete next.dataset.src}
  slides.forEach((s,k)=>{s.classList.toggle('active',k===slide);s.setAttribute('aria-hidden',String(k!==slide))})
  $('#counter').innerHTML=`0${slide+1} <em>/</em> 0${slides.length}`
}

function openPicker(key,values,done,back,limits={}){
  pick={key,copy:{...values},month:values.date,done,back,limits}
  drawPicker()
}

function drawPicker(){
  const {key,copy,back,limits,month}=pick,c=data.config
  const head=titleBar(labels[key],back?'pickBack':'')
  let body=''
  if(key==='date'){
    const dayStatus=d=>{
      const targetRooms=copy.room?[roomOf(c,copy.room)].filter(Boolean):c.rooms.filter(r=>r.enabled&&r.capacity>=copy.people)
      let total=0
      for(const r of targetRooms){
        const dur=Math.max(copy.duration||r.min,minimum(c,r,d))
        const ex=copy.extras||{}
        try{total+=slots(c,data.busy,{date:d,room:r.id,people:Math.min(copy.people,r.capacity),duration:dur,extras:ex},data.now).length}catch{}
      }
      return total===0?'busy':total<=4?'few':'free'
    }
    body=calendar(month,copy.date,today,plusDay(today,c.horizon),c.closedDays,dayStatus)
  }
  if(key==='people')body=`<div class="flow"><div class="row"><strong>Сколько вас будет?</strong>${stepper('guests',copy.people,1,limits.max||maxParty(c),'число гостей')}</div><p class="sub">От 1 до ${limits.max||maxParty(c)} чел.</p>${b('pickDone','Готово','solid wide')}</div>`
  if(key==='duration'){
    const lo=limits.min||Math.min(...c.rooms.filter(r=>r.enabled).map(r=>minimum(c,r,copy.date))), hi=Math.min(12,c.close-c.open)
    const list=Array.from({length:hi-lo+1},(_,k)=>lo+k)
    body=`<div class="flow"><div class="chips">${list.map(h=>b('setHours',hours(h),copy.duration===h?'on':'',`data-value="${h}" aria-pressed="${copy.duration===h}"`)).join('')}</div><p class="sub">От ${lo} до ${hi} ч</p></div>`
  }
  show(head+`<div class="pad">${body}</div>`,'smallDialog')
}

function showMenu(){
  const c=data.config
  show(titleBar(c.name)+`<div class="pad flow menuList">
    ${[['baths','Бани и цены'],['services','Дополнения к визиту'],['contacts','Контакты']].map(([id,text])=>b('jump',text+i('right',17),'',`data-value="${id}"`)).join('')}
    ${b('chat','Помощник по записи '+i('chat',19))}${b('toggleTheme',(currentTheme()==='dark'?'Светлая тема ':'Тёмная тема ')+i(currentTheme()==='dark'?'sun':'moon',18))}${b('mine','Мои брони '+i('book',19))}${b('terms','Условия записи')}${b('install','На главный экран '+i('download',16),'onlyWeb')}
    <a href="${pageHref('owner')}">Кабинет владельца ${i('lock',17)}</a></div>`,'smallDialog')
}

async function installApp(){
  if(isTma())return toast('Приложение уже открыто в Telegram')
  if(install){install.prompt();await install.userChoice;install=null;return}
  show(titleBar('На главный экран')+`<div class="pad flow">
    <p>Добавьте «${esc(data.config.name)}» на экран телефона, чтобы открывать бронирование как отдельное приложение.</p>
    <div class="note"><strong>iPhone (Safari):</strong> нажмите «Поделиться» и выберите «На экран Домой».<br><br><strong>Android (Chrome или Edge):</strong> откройте меню браузера и выберите «Установить приложение».</div>
    ${b('close','Понятно','solid wide')}</div>`,'smallDialog')
}

async function load(paint=true){
  const next=await api('state')
  const first=!data, changed=version!==next.version
  data=next;version=next.version;today=dateOf(data.now)
  if(first||selected.date<today||selected.date>plusDay(today,data.config.horizon)){
    selected.date=today
    for(let k=0;k<8;k++){
      const d=plusDay(today,k)
      if(!data.config.closedDays.includes(weekDay(d))){selected.date=d;break}
    }
  }
  selected.people=Math.min(selected.people,maxParty(data.config))
  selected.duration=Math.min(selected.duration,Math.max(1,data.config.close-data.config.open))
  if(first||changed||paint){render();if(!first&&changed)toast('Расписание и цены обновлены')}
  else if($('#rooms')){renderCards();$('#finder').innerHTML=pickerRow()}
  return data
}

onAction(async(act,btn,event)=>{
  const {key,value,room,step,delta}=btn.dataset
  if(act==='prevPic')return turn(-1)
  if(act==='nextPic')return turn(1)
  if(act==='toggleTheme'){
    const next=toggleTheme()
    const tb=$('.themeBtn')
    if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',21);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
    if(dlg.open&&$('.menuList',dlg))showMenu()
    toast(next==='dark'?'Включена тёмная тема':'Включена светлая тема')
    return
  }
  if(act==='menu')return showMenu()
  if(act==='tabBaths'){haptic('light');return goTo('baths')}
  if(act==='jump')return goTo(value)
  if(act==='install')return installApp()
  if(act==='filter'){filter=value;renderCards();return}
  if(act==='compare')return compareRooms()
  if(act==='tour'){haptic('light');return openTour(ctx,book)}
  if(act==='chat'){haptic('light');return chat.open()}
  if(act==='quickAi')return chat.open(value)
  if(act==='param'&&!dlg.open)return openPicker(key,selected,v=>{selected=v;$('#finder').innerHTML=pickerRow();renderCards()})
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
  if(act==='find')return book.search()
  if(act==='details')return book.details(room)
  if(act==='choose'){
    const opts={}
    if(value)opts.date=value
    return book.start(room,opts)
  }
  if(act==='quickSlot'){
    haptic('light')
    return book.start(room,{date:btn.dataset.date||selected.date,people:selected.people,duration:+btn.dataset.dur,start:+btn.dataset.start},'card')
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

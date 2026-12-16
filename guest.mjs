import { $, $$,esc,button as b,iconBtn,brand,api,toast,dlg,show,close,setDialogHook,titleBar,stepper,calendar,addMonth,onAction,errorPage,when,shortDate,prettyPhone,urlOf,rootPath,mediaUrl,pageHref } from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateLabel,dayOf,dateOf,plusDay,weekDay,guests,hours,hhmm,rub,least,maxParty,roomOf,minimum,slots,quote,plural} from './domain.mjs'
import {createBooking} from './booking.mjs'
import {createChat} from './chat.mjs'
import {openTour} from './tour.mjs'
import {initTma,syncBackButton,hideMainButton,isTma,currentTheme,toggleTheme} from './tma.mjs'
const app=$('#app')
let data, version, today, selected={date:'',people:2,duration:3}, slide=0, filter='all', withHot=false, pick=null, install=null
const img=(id)=>mediaUrl(id,data?.version)
initTma({onBack:()=>{
  if(!dlg.open)return
  const backBtn=$('.bar [data-act]:not([data-act="close"])',dlg)
  if(backBtn)backBtn.click()
  else close()
}})
setDialogHook(open=>{syncBackButton(open);if(!open)hideMainButton()})
const ctx={data:()=>data, refresh, defaults:()=>({...selected}), openPicker, goTo, renderCards}
const book=createBooking(ctx)
const chat=createChat(ctx,book)
const labels={date:'Дата визита',people:'Гости',duration:'Длительность'}
const firstDay=(d)=>{
  for(let k=0;k<=data.config.horizon;k++){
    const date=plusDay(d,k)
    if(data.config.rooms.some(r=>{
      if(!r.enabled)return false
      try{return slots(data.config,data.busy,{date,people:Math.min(selected.people,r.capacity),room:r.id,duration:Math.min(data.config.close-data.config.open,Math.max(selected.duration,minimum(data.config,r,date)))},data.now).length>0}catch{return false}
    }))return date
  }
  return d
}
async function refresh(){
  const url=await api('state')
  const oldVersion=version
  data=url;today=dateOf(data.now)
  version=data.version
  const c=data.config
  if(!selected.date||selected.date<today||selected.date>plusDay(today,c.horizon))selected.date=firstDay(today)
  selected.people=Math.min(maxParty(c),selected.people)
  selected.duration=Math.min(c.close-c.open,selected.duration)
  if(oldVersion!==version)home()
  else if($('#rooms')){
    $('#finder').innerHTML=pickerRow()
    renderCards()
  }
  return data
}
function pickerRow(){
  const item=(key,ico,value)=>b('pick',`${i(ico,25)}<span><small>${labels[key]}</small><b>${value}</b></span>${i('down',17)}`,'findItem '+key,`data-key="${key}" aria-haspopup="dialog"`)
  return item('date','calendar',dateLabel(selected.date)+', '+dateLabel(selected.date,{weekday:'short'}))+
    item('people','guests',guests(selected.people))+item('duration','clock',hours(selected.duration))+
    b('find',i('search',21)+'Найти время','solid findBtn')
}
function home(){
  const c=data.config,showTour=roomOf(c,'lake')?.enabled&&roomOf(c,'lake')?.tour
  document.title=c.name+' · '+c.headline
  const pics=[
    {id:'hero',alt:c.headline},
    ...c.rooms.filter(r=>r.enabled).map(r=>({id:r.photo,alt:r.name}))
  ]
  slide=0
  const demoBar=data.demo?`<div class="demoRibbon"><div class="wrap demoRibbonIn"><span><b>Демо</b> · ${esc(c.name)}</span><div class="demoLinks">${showTour?b('tour','3D-разрез','demoBtn'):''}<a class="demoBtn" href="${pageHref('owner')}">Кабинет владельца</a><a class="demoBtn accent" href="${urlOf('builder')}">Под свой клуб</a></div></div></div>`:''
  app.innerHTML=`${demoBar}<section class="hero" id="home">
    <div class="gallery" aria-label="Галерея бань">${pics.map(({id,alt},index)=>`<img class="slide pic-${id} ${index===0?'active':''}" ${index===0?'fetchpriority="high" src':'loading="lazy" data-src'}="${img(id)}" alt="${esc(alt)}" aria-hidden="${index!==0}">`).join('')}</div>
    <div class="wrap topBar">${brand(c)}
      <nav class="pageNav"><a href="#baths">Бани и цены</a><a href="#services">Услуги</a><a href="#faq">Вопросы</a><a href="#contacts">Контакты</a></nav>
      <div class="inline topTools">${b('chat',i('chat',19)+'Помощник','helperNav')}${iconBtn('toggleTheme',currentTheme()==='dark'?'sun':'moon',currentTheme()==='dark'?'Светлая тема':'Тёмная тема','themeBtn')}${b('mine',i('book',19)+'Мои брони','myButton')}${iconBtn('menu','menu','Открыть меню','mobileNav')}</div>
    </div>
    <div class="wrap heroMain">
      <div class="intro">
        <a class="place" href="#contacts">${i('pin',18)}<span>${esc(c.address)}</span></a>
        <h1>${c.headline==='Бани на берегу озера'?'Бани на<br>берегу озера':esc(c.headline)}</h1>
        ${showTour?b('tour',i('cube',21)+'Баня в 3D','view3d'):'<a class="view3d" href="#baths">Выбрать баню</a>'}
      </div>
      <div class="galTools">${iconBtn('prevPic','left','Предыдущее фото','galBtn')}<span id="counter" aria-live="polite">01 <em>/</em> 0${pics.length}</span>${iconBtn('nextPic','right','Следующее фото','galBtn')}</div>
    </div>
    <div class="wrap findBox" id="finder">${pickerRow()}</div>
  </section>
  <section class="wrap selection" id="baths">
    <div class="headRow"><div class="selectionTitle"><h2>Выберите баню</h2>${b('chat',i('chat',22),'mobileAssistant','aria-label="Помощник по записи"')}</div><div class="filterChips" role="group" aria-label="Фильтр бань"></div></div>
    <div class="aiStrip" role="group" aria-label="Быстрый подбор через ИИ-помощника">
      <span class="aiBadge">${i('spark',15)} Подбор ИИ:</span>
      ${[
        ['Сегодня вечером','Сегодня вечером на двоих'],
        ['Завтра с чаном на 4-х','Завтра после 18 на четверых с чаном'],
        ['На выходные','В субботу на 3 часа на шестерых'],
        ['Сколько стоит час?','Сколько стоит час?']
      ].map(([label,q])=>b('quickAi',esc(label),'aiChip',`data-value="${esc(q)}"`)).join('')}
    </div>
    <div id="rooms"></div>
  </section>
  <section class="wrap services" id="services">
    <div class="forYou">
      <h2>К вашему визиту</h2><p>${esc(c.about)}</p>
      <div class="addList">${c.extras.filter(e=>e.id!=='hot'||c.rooms.some(r=>r.enabled&&r.allowsHot)).map(e=>`<details><summary>${i(e.id,23)}<strong>${esc(e.title)}</strong><span>${rub(e.price)}</span>${i('plus',18)}</summary><p>${esc(e.detail)}${e.id==='hot'?' На подготовку нужно '+Math.max(c.lead,c.hotLead)+' мин.':''}</p></details>`).join('')}</div>
    </div>
    <img alt="Банный клуб" src="${img(c.rooms.find(r=>r.enabled).photo)}" loading="lazy" width="1536" height="1024">
  </section>
    ${c.reviews?.enabled&&c.reviews.items?.length?`<section class="wrap reviewsSec" id="reviews">
    <div class="revHead">
      <div>
        <h2>Отзывы гостей</h2>
        <p class="sub">${data.demo?'Примеры отзывов в демо · владелец редактирует или отключает блок в кабинете':esc(c.reviews.source||'Оценки гостей клуба')}</p>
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
  <section class="wrap faqSec" id="faq">
    <div class="faqHead">
      <h2>Частые вопросы</h2>
      <p class="sub">Собрали ответы на то, о чём чаще всего спрашивают перед визитом в ${esc(c.name)}.</p>
    </div>
    <div class="faqList">
      <details open><summary><strong>За сколько времени нужно бронировать баню и чан?</strong>${i('plus',18)}</summary><p>Обычную парную мы готовим заранее: бронь открыта за ${c.lead} мин до начала сеанса. Если планируете горячий чан, выбирайте время минимум за ${Math.max(c.lead,c.hotLead)} мин, чтобы вода успела прогреться.</p></details>
      <details><summary><strong>Что уже входит в стоимость аренды?</strong>${i('plus',18)}</summary><p>${esc(c.about)}</p></details>
      <details><summary><strong>Нужна ли предоплата в приложении?</strong>${i('plus',18)}</summary><p>Нет. Приложение сразу показывает точный расчёт с учётом дневного/вечернего тарифа, доп. гостей и промокода, а оплата проходит при визите по правилам клуба.</p></details>
      <details><summary><strong>Как перенести или отменить запись?</strong>${i('plus',18)}</summary><p>Все ваши записи с номером брони сохраняются в разделе «Мои брони». Для переноса или отмены свяжитесь с администратором${c.phone?' по номеру '+prettyPhone(c.phone):''} — расписание обновится сразу.</p></details>
      <details><summary><strong>Какой режим работы и уборка между гостями?</strong>${i('plus',18)}</summary><p>Мы открыты с ${hhmm(c.open*60)} до ${hhmm(c.close*60)}. После каждого визита автоматически закладывается ${c.clean} мин на уборку и проветривание, поэтому пересечений с другими гостями не бывает.</p></details>
    </div>
  </section>
  <footer id="contacts">
    <div class="wrap">
      <div class="contactGrid">
        <div>${brand(c)}<p>${esc(c.address)}</p>
          ${c.map?`<a class="mapLink" href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">Открыть карту ${i('ext',17)}</a>`:''}</div>
        <div><h3>Часы работы</h3><p>${hhmm(c.open*60)}–${hhmm(c.close*60)} ${c.closedDays.length?' · выходные '+c.closedDays.map(k=>['пн','вт','ср','чт','пт','сб','вс'][k]).join(', '):'ежедневно'}</p><p>Время местное</p></div>
        <div><h3>Связаться</h3>${c.phone?`<a class="mapLink" href="tel:${esc(c.phone)}">${prettyPhone(c.phone)}</a>`:''}${b('chat','Помощник по записи '+i('chat',19),'mapLink')}</div>
      </div>
      ${c.locationNote?`<p class="guide">${esc(c.locationNote)}</p>`:''}
      <div class="footNav">${b('install','На главный экран '+i('download',16),'onlyWeb')}${b('terms','Условия записи')}${data.demo?`<a href="${pageHref('showcase')}">${i('spark',15)} Презентация</a><a href="${urlOf('builder')}">${i('edit',15)} Под свой клуб</a>`:''}<a href="${pageHref('owner')}">${i('lock',15)} Кабинет владельца</a></div>
    </div>
  </footer>
  `
  renderCards()
}
function renderCards(){
  const c=data.config
  const filters=[['all','Все'],['hot','С чаном'],['small','До 4 гостей']].filter(([key])=>key==='all'||c.rooms.some(r=>r.enabled&&(key==='hot'?r.allowsHot:r.capacity<=4)))
  if(!filters.some(([k])=>k===filter))filter='all'
  const hasHotRoom=c.rooms.some(r=>r.enabled&&r.allowsHot)
  const hotPrice=c.extras.find(e=>e.id==='hot')?.price||0
  const hotBtn=hasHotRoom?b('toggleHot',i('hot',15)+' + Чан'+(hotPrice?' ('+rub(hotPrice)+')':''),withHot?'on hotChip':'hotChip',`aria-pressed="${withHot}"`):''
  const cmpBtn=c.rooms.filter(r=>r.enabled).length>1?b('compare','Сравнить','cmpChip'):''
  $('.filterChips').innerHTML=filters.map(([k,label])=>b('filter',label,k===filter?'on':'',`data-value="${k}" aria-pressed="${k===filter}"`)).join('')+hotBtn+cmpBtn
  const rooms=c.rooms.filter(r=>r.enabled&&(filter==='all'||(filter==='hot'?r.allowsHot:r.capacity<=4)))
  $('#rooms').dataset.size=String(rooms.length)
  $('#rooms').innerHTML=rooms.map(r=>{
    const lead=minimum(c,r,selected.date)
    const dur=Math.max(lead,selected.duration)
    const cardExtras=withHot&&r.allowsHot?{hot:1}:{}
    let available=[], estTotal=0, slotDate=selected.date
    try{
      available=slots(c,data.busy,{...selected,room:r.id,duration:dur,extras:cardExtras},data.now)
      if(!available.length&&r.capacity>=selected.people){
        for(let k=1;k<=7;k++){
          const nd=plusDay(selected.date,k)
          if(nd>plusDay(today,c.horizon))break
          const ndur=Math.max(minimum(c,r,nd),selected.duration)
          const nxt=slots(c,data.busy,{...selected,date:nd,room:r.id,duration:ndur,extras:cardExtras},data.now)
          if(nxt.length){available=nxt;slotDate=nd;break}
        }
      }
      if(available.length){
        const sdur=Math.max(minimum(c,r,slotDate),selected.duration)
        estTotal=Math.min(...available.map(st=>quote(c,{...selected,date:slotDate,room:r.id,duration:sdur,start:st,extras:cardExtras}).total))
      }else{
        estTotal=quote(c,{...selected,room:r.id,duration:dur,start:c.open*60,extras:cardExtras}).total
      }
    }catch{}
    const hasFree=available.length>0
    const next=hasFree?(slotDate<=plusDay(today,1)?when(slotDate,today):shortDate(slotDate))+' с '+hhmm(available[0]):r.capacity<selected.people?'До '+r.capacity+' чел.':'Выбрать другую дату'
    const perHead=estTotal&&selected.people>=2?` (≈ ${rub(Math.round(estTotal/selected.people))}/чел.)`:''
    const estLine=estTotal?` · от ${rub(estTotal)} за ${hours(dur)}${cardExtras.hot?' с чаном':''}${perHead}`:''
    return `<article class="card">
      <button class="photo" data-act="details" data-room="${r.id}" aria-label="Подробнее · ${esc(r.name)}">
        <img src="${img(r.photo)}" width="1536" height="1024" alt="${esc(r.name)}">
        <span class="badge">${i('guests',16)} До ${r.capacity} чел.</span>
        ${r.tour?`<span class="badge3d">${i('cube',14)} 3D</span>`:''}
        <span class="openPhoto">${i('ext',19)}</span>
      </button>
      <div class="cardText">
        <div class="cardTop"><h3>${b('details',esc(r.name),'titleBtn',`data-room="${r.id}"`)}</h3><span class="price">от ${rub(least(r))}<small>/ч</small></span></div>
        <p>${esc(r.feature)} · от ${lead} ч${estLine}</p>
        ${hasFree?`<div class="quickSlots" role="group" aria-label="Ближайшие окна · ${esc(r.name)}"><span class="qsLabel">${esc(slotDate<=plusDay(today,1)?when(slotDate,today):shortDate(slotDate))}:</span>${[...new Set([available[0],available[Math.floor(available.length/2)],available[available.length-1]].filter(x=>x!==undefined))].slice(0,3).map(st=>b('quickSlot',hhmm(st),'qSlot',`data-room="${r.id}" data-date="${slotDate}" data-start="${st}" data-dur="${Math.max(minimum(c,r,slotDate),selected.duration)}"`)).join('')}</div>`:''}
        <div class="pickRow">${b('choose','Выбрать время '+i('arrow',18),'outline',`data-room="${r.id}" data-value="${slotDate}"`)}<span class="availTag ${hasFree?'isFree':''}">${hasFree?'<i class="liveDot" aria-hidden="true"></i>':''}${esc(next)}</span></div>
      </div>
    </article>`
  }).join('')
}
function compareRooms(){
  const c=data.config, rooms=c.rooms.filter(r=>r.enabled)
  const cards=rooms.map(r=>{
    const lead=minimum(c,r,selected.date), dur=Math.max(lead,selected.duration)
    const ex=withHot&&r.allowsHot?{hot:1}:{}
    let avail=[], est=0
    try{
      avail=slots(c,data.busy,{...selected,room:r.id,duration:dur,extras:ex},data.now)
      est=avail.length?Math.min(...avail.map(st=>quote(c,{...selected,room:r.id,duration:dur,start:st,extras:ex}).total)):quote(c,{...selected,room:r.id,duration:dur,start:c.open*60,extras:ex}).total
    }catch{}
    return `<article class="cmpCard">
      <div class="cmpHead"><img src="${img(r.photo)}" alt="${esc(r.name)}"><div><h3>${esc(r.name)}</h3><span class="sub">${esc(r.feature)}</span></div></div>
      <dl class="cmpSpecs">
        <div><dt>Вместимость</dt><dd>до ${r.capacity} чел.${r.included<r.capacity?' (вкл. '+r.included+')':''}</dd></div>
        <div><dt>Будни / Вечер</dt><dd>${rub(r.weekday)} / ${rub(r.eveningRate)} /ч</dd></div>
        <div><dt>Выходные</dt><dd>${rub(r.weekend)}/ч · от ${r.weekMin} ч</dd></div>
        <div><dt>Горячий чан</dt><dd>${r.allowsHot?'Да (+'+rub(c.extras[0].price)+')':'Нет'}</dd></div>
        <div><dt>Расчёт (${hours(dur)})</dt><dd><strong>${est?'от '+rub(est):'Нет окон на дату'}</strong></dd></div>
      </dl>
      ${b('choose','Выбрать '+esc(r.name),'solid wide',`data-room="${r.id}"`)}
    </article>`
  }).join('')
  show(titleBar('Сравнение бань')+`<div class="pad flow"><p class="sub">Расчёт на ${dateLabel(selected.date)}, ${guests(selected.people)}${withHot?' · с горячим чаном':''}</p><div class="cmpGrid">${cards}</div></div>`,'compareDialog')
}
function goTo(id){close();document.getElementById(id)?.scrollIntoView()}
function showMenu(){
  show(titleBar('Меню')+`<div class="menuList pad">${[['baths','Бани и цены'],['services','Услуги'],['faq','Частые вопросы'],['contacts','Контакты']].map(([key,title])=>b('section',title+i('right',18),'',`data-value="${key}"`)).join('')}${b('mine','Мои брони '+i('book',19))}${b('chat','Помощник по записи '+i('chat',19))}${b('toggleTheme',(currentTheme()==='dark'?'Светлая тема ':'Тёмная тема ')+i(currentTheme()==='dark'?'sun':'moon',18))}${b('install','На главный экран '+i('download',18),'onlyWeb')}<a href="${pageHref('owner')}">Владелец ${i('lock',18)}</a></div>`,'smallDialog')
}
function openPicker(key,state=selected,done=null,back=null,limits={}){
  pick={key,copy:{...state},month:state.date,done,back,limits}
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
        const ex=copy.extras||(withHot&&r.allowsHot?{hot:1}:{})
        try{total+=slots(c,data.busy,{date:d,room:r.id,people:Math.min(copy.people,r.capacity),duration:dur,extras:ex},data.now).length}catch{}
      }
      return total===0?'busy':total<=4?'few':'free'
    }
    body=calendar(month,copy.date,today,plusDay(today,c.horizon),c.closedDays,dayStatus)
  }
  if(key==='people')body=`<div class="flow"><div class="row"><strong>Сколько вас будет?</strong>${stepper('guests',copy.people,1,limits.max||maxParty(c),'число гостей')}</div><p class="sub">От 1 до ${limits.max||maxParty(c)} чел.</p>${b('pickDone','Готово','solid wide')}</div>`
  if(key==='duration'){
    const min=limits.min||Math.min(...c.rooms.filter(r=>r.enabled).map(r=>minimum(c,r,copy.date)))
    body=`<div class="chips">${Array.from({length:Math.min(12,c.close-c.open)-min+1},(_,x)=>b('hours',hours(min+x),copy.duration===min+x?'on':'',`data-value="${x+min}"`)).join('')}</div>`
  }
  show(head+`<div class="pad">${body}</div>`,'smallDialog')
}
function applyPick(){
  const {copy,done}=pick;pick=null
  if(done)return done(copy)
  selected=copy;$('#finder').innerHTML=pickerRow();renderCards();close()
}
function gallery(n){
  const imgs=$$('.slide')
  const previous=slide
  slide=(slide+n+imgs.length)%imgs.length
  const el=imgs[slide]
  if(el.dataset.src){el.src=el.dataset.src;el.removeAttribute('data-src')}
  const reveal=()=>{
    if(el!==imgs[slide])return
    imgs.forEach(x=>{x.classList.toggle('active',x===el);x.setAttribute('aria-hidden',String(x!==el))})
    $('#counter').innerHTML='0'+(slide+1)+' <em>/</em> 0'+imgs.length
  }
  if(el.complete&&el.naturalWidth)reveal()
  else {el.onload=reveal;el.onerror=()=>{slide=previous;toast('Не удалось загрузить фото')}}
}
function installHelp(){
  if(install){install.prompt();install=null;return}
  show(titleBar('На главный экран')+`<div class="pad flow"><p>Сохраните приложение, чтобы быстро вернуться к своим броням.</p><strong>iPhone или iPad</strong><p>Откройте ссылку в Safari. Нажмите «Поделиться», затем «На экран Домой».</p><strong>Android</strong><p>Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран».</p><p class="sub">Для проверки времени и записи нужен интернет. Если открыли ссылку в мессенджере, перейдите во внешний браузер.</p></div>`,'smallDialog')
}
onAction(async(act,btn,event)=>{
  const {value,key,room,step,id}=btn.dataset
  if(act==='toggleTheme'){
    const next=toggleTheme()
    const tb=$('.themeBtn')
    if(tb){tb.innerHTML=i(next==='dark'?'sun':'moon',21);tb.setAttribute('aria-label',next==='dark'?'Светлая тема':'Тёмная тема')}
    if(dlg.open&&$('.menuList',dlg))showMenu()
    toast(next==='dark'?'Включена тёмная тема':'Включена светлая тема')
    return
  }
  if(act==='menu')return showMenu()
  if(act==='section')return goTo(value)
  if(act==='prevPic'||act==='nextPic')return gallery(act==='prevPic'?-1:1)
  if(act==='filter'){filter=value;renderCards();return}
  if(act==='toggleHot'){withHot=!withHot;renderCards();return}
  if(act==='compare')return compareRooms()
  if(act==='pick')return openPicker(key)
  if(act==='month'){pick.month=addMonth(pick.month,Number(step));drawPicker();return}
  if(act==='day'||act==='hours'){if(act==='day')pick.copy.date=value;else pick.copy.duration=Number(value);return applyPick()}
  if(act==='step'&&id==='guests'&&pick&&dlg.classList.contains('smallDialog')){pick.copy.people+=Number(step);return drawPicker()}
  if(act==='pickDone')return applyPick()
  if(act==='pickBack'){const back=pick.back;pick=null;return back()}
  if(act==='install')return installHelp()
  if(act==='chat')return chat.open()
  if(act==='quickAi')return chat.open(value)
  if(act==='tour')return openTour(ctx,book)
  if(act==='find')return book.search({...selected},filter)
  if(act==='details')return book.detail(room)
  if(act==='choose'){const rObj=roomOf(data.config,room);const opts={};if(value)opts.date=value;if(withHot&&rObj?.allowsHot)opts.extras={hot:1};return book.start(room,opts)}
  if(act==='quickSlot'){const rObj=roomOf(data.config,room);const opts={date:btn.dataset.date||selected.date,people:selected.people,duration:+btn.dataset.dur,start:+btn.dataset.start};if(withHot&&rObj?.allowsHot)opts.extras={hot:1};return book.start(room,opts,'card')}
  if(act==='mine')return book.mine()
  if(act==='terms')return book.terms()
  if(act.startsWith('chat'))return chat.click(act,btn)
  return book.click(act,btn,event)
})
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();install=e})
let swipe
document.addEventListener('touchstart',e=>{swipe=e.target.closest('.heroMain,.gallery')?e.touches[0]:null},{passive:true})
document.addEventListener('touchend',e=>{if(!swipe)return;const d=e.changedTouches[0];if(Math.abs(swipe.clientX-d.clientX)>65&&Math.abs(swipe.clientY-d.clientY)<40)gallery(swipe.clientX>d.clientX?1:-1);swipe=null},{passive:true})
if('serviceWorker' in navigator&&!isTma())navigator.serviceWorker.register(urlOf('sw.js'),{scope:rootPath}).catch(()=>{})
refresh().then(()=>{if(location.hash==='#mine')book.mine();else if(location.hash)goTo(location.hash.slice(1))}).catch(errorPage)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!dlg.open)refresh().catch(()=>toast('Расписание пока не обновилось'))})
window.addEventListener('online',()=>{if(!dlg.open)refresh().catch(errorPage)})

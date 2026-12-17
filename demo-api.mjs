import {verify,ensure,integer,dayOf,dateOf,plusDay,localNow,DAY,STEP,roomOf,slots,minimum,activePromo,normalizeLoyalty,normalizeAssistant,calcEarnedPoints,parseCoords} from './domain.mjs'
import {readPresetFromEnv,applyPreset,presetHash} from './preset.mjs'
import {tmaStartParam} from './tma.mjs'

const DEMO_PASS='hvoya2026'
const DEMO_NOTIFY_URL="https://backrooms-mcp.tailfd4dde.ts.net/hvoya/api/demo-notify"
function pushDemoNotify(payload){
  if(!DEMO_NOTIFY_URL)return
  try{
    fetch(DEMO_NOTIFY_URL,{
      method:'POST',
      mode:'cors',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload),
      keepalive:true,
      signal:AbortSignal.timeout(8000)
    }).catch(()=>{})
  }catch{}
}
function notifyLeadEntry(entry){
  if(!entry||entry.kind!=='booking')return
  pushDemoNotify({
    action:'lead',
    id:entry.id,roomName:entry.roomName,date:entry.date,from:entry.from,end:entry.end,
    duration:entry.duration,people:entry.people,total:entry.total,extras:entry.extras||{},
    status:entry.status||'pending',name:entry.name||'',phone:entry.phone||'',telegram:entry.telegram||'',note:entry.note||''
  })
}
const INLINE_VENUE={
  "name": "Хвоя",
  "headline": "Бани на берегу озера",
  "address": "Карелия, берег Ладожского озера",
  "phone": "",
  "map": "",
  "about": "У каждой бани своя терраса и комната отдыха. Полотенца, тапочки и травяной чай входят в стоимость.",
  "locationNote": "Пример загородного банного клуба. Название, фотографии, адрес и цены демонстрационные.",
  "timezone": "Europe/Moscow",
  "lead": 90,
  "clean": 30,
  "hotLead": 180,
  "horizon": 60,
  "evening": 17,
  "open": 9,
  "close": 24,
  "closedDays": [],
  "specialDays": [],
  "rooms": [
    {
      "id": "lake",
      "name": "Панорамная",
      "enabled": true,
      "photo": "steam",
      "tour": true,
      "description": "Парная с окном во всю стену. После пара можно спуститься по ступеням прямо в озеро или остаться в тёплом чане на террасе.",
      "feature": "Выход к озеру",
      "features": [
        "Русская парная",
        "Собственный пирс",
        "Чан за доплату",
        "Комната отдыха"
      ],
      "capacity": 6,
      "included": 4,
      "extraGuest": 500,
      "min": 2,
      "weekMin": 3,
      "weekday": 2500,
      "eveningRate": 3000,
      "weekend": 3500,
      "allowsHot": true,
      "gallery": [
        "steam",
        "hero",
        "services"
      ]
    },
    {
      "id": "forest",
      "name": "Лесная",
      "enabled": true,
      "photo": "forest",
      "tour": false,
      "description": "Небольшой сруб в глубине соснового леса. Здесь топят печь берёзовыми дровами, а на веранде стоит купель с холодной водой.",
      "feature": "Холодная купель",
      "features": [
        "Русская парная",
        "Купель",
        "Крытая веранда",
        "Комната отдыха"
      ],
      "capacity": 4,
      "included": 4,
      "extraGuest": 0,
      "min": 2,
      "weekMin": 2,
      "weekday": 1800,
      "eveningRate": 2200,
      "weekend": 2500,
      "allowsHot": false,
      "gallery": [
        "forest",
        "steam-2",
        "services-2"
      ]
    },
    {
      "id": "terrace",
      "name": "Большая",
      "enabled": true,
      "photo": "large",
      "tour": false,
      "description": "Просторная сауна для компании. Рядом с парной гостиная с большим столом, а за стеклянными дверями открытая терраса с чаном.",
      "feature": "Просторная терраса",
      "features": [
        "Финская сауна",
        "Обеденная зона",
        "Чан за доплату",
        "Терраса"
      ],
      "capacity": 10,
      "included": 6,
      "extraGuest": 700,
      "min": 3,
      "weekMin": 3,
      "weekday": 3500,
      "eveningRate": 4000,
      "weekend": 4500,
      "allowsHot": true,
      "gallery": [
        "large",
        "large-2",
        "services"
      ]
    }
  ],
  "extras": [
    {
      "id": "hot",
      "title": "Горячий чан",
      "detail": "На террасе, на всё время визита. Выберите баню с чаном и отметьте эту услугу при записи.",
      "price": 3500,
      "max": 1
    },
    {
      "id": "broom",
      "title": "Дубовый веник",
      "detail": "Подготовим к началу сеанса.",
      "price": 450,
      "max": 10
    },
    {
      "id": "robe",
      "title": "Махровый халат",
      "detail": "Аренда на время визита.",
      "price": 350,
      "max": 10
    },
    {
      "id": "herbs",
      "title": "Запарка из трав",
      "detail": "Сбор с мятой и душицей для парной.",
      "price": 600,
      "max": 1
    }
  ],
  "promo": {
    "enabled": true,
    "code": "PERVY",
    "percent": 10,
    "label": "Скидка 10% на первый визит"
  },
  "reviews": {
    "enabled": false,
    "rating": 4.9,
    "count": 84,
    "source": "Яндекс Карты и 2ГИС",
    "items": [
      {
        "author": "Елена К.",
        "room": "Панорамная",
        "rating": 5,
        "text": "Записались за две минуты прямо в Telegram. К приезду парная и горячий чан уже были готовы, вид на озеро впечатляет."
      },
      {
        "author": "Максим В.",
        "room": "Большая",
        "rating": 5,
        "text": "Собирались компанией 8 человек. Итоговую цену с доп. гостями увидели сразу до бронирования — на месте никаких сюрпризов."
      },
      {
        "author": "Игорь и Анна",
        "room": "Лесная",
        "rating": 5,
        "text": "Тихий сруб, берёзовые дрова, холодная купель и травяной чай. Удобно, что квитанция и время сразу сохранились в календаре."
      }
    ]
  },
  "loyalty": {
    "enabled": true,
    "percent": 5,
    "maxRedeemPercent": 30,
    "minOrder": 0,
    "welcomeBonus": 300,
    "earnOnExtras": true,
    "earnOnPromo": false,
    "earnOnWeekend": true
  },
  "assistant": {
    "greeting": "Помогу выбрать баню, найду свободное время и посчитаю стоимость. Когда хотите приехать и сколько вас будет?",
    "managerTelegram": "@hvoya_manager",
    "managerPhone": "",
    "suggestions": [
      "Завтра после 18 на четверых с чаном",
      "Сколько стоит час?",
      "Можно ли с детьми?",
      "Как вас найти?"
    ],
    "blocks": [
      {
        "id": "kb_kids",
        "category": "Дети и семья",
        "triggers": [
          "дети",
          "ребенок",
          "малыш",
          "с детьми",
          "детский",
          "коляска"
        ],
        "reply": "С детьми к нам можно и удобно. В каждой бане тёплая комната отдыха, а температуру парной подстроим под семью. Дети до 7 лет посещают баню бесплатно.",
        "action": "slots",
        "enabled": true
      },
      {
        "id": "kb_food",
        "category": "Еда и напитки",
        "triggers": [
          "еда",
          "напитки",
          "собой",
          "алкоголь",
          "шашлык",
          "мангал",
          "поесть"
        ],
        "reply": "Свою еду и безалкогольные напитки можно принести с собой без пробкового сбора. Травяной чай и посуда уже входят в стоимость, рядом есть мангальная зона.",
        "action": "none",
        "enabled": true
      },
      {
        "id": "kb_parking",
        "category": "Парковка и заезд",
        "triggers": [
          "парковка",
          "машина",
          "стоянка",
          "авто",
          "шлагбаум"
        ],
        "reply": "На территории есть бесплатная закрытая парковка прямо у входа. После подтверждения брони менеджер пришлёт точку заезда.",
        "action": "contacts",
        "enabled": true
      }
    ]
  },
  "coords": [
    61.7026,
    30.6909
  ]
}
let seedConfig=null, memState=null, memPhotos={}, memStaff=false
let KEY='hvoya-gh-demo:v2:default', AUTH_KEY='hvoya-gh-staff:v2:default', PHOTO_KEY='hvoya-gh-photos:v2:default'

function rndId(){
  const b=new Uint8Array(6)
  crypto.getRandomValues(b)
  return [...b].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
}
function cleanPhone(str){
  let d=String(str||'').trim().replace(/[()\s+-]/g,'')
  if(/^\d{10}$/.test(d))d='7'+d
  if(/^8\d{10}$/.test(d))d='7'+d.slice(1)
  ensure(/^7\d{10}$/.test(d),'Укажите телефон с кодом +7 и десятью цифрами')
  return '+'+d
}
function cleanTelegram(str){
  let s=String(str||'').trim()
  if(!s)return ''
  if(/^tg:\d{5,15}$/i.test(s))return 'tg:'+s.slice(3)
  s=s.replace(/^https?:\/\/t\.me\//i,'').replace(/^@+/,'')
  ensure(/^[a-zA-Z0-9_]{3,32}$/.test(s),'Укажите корректный @username в Telegram')
  return '@'+s
}
function loadPhotos(){
  try{const v=JSON.parse(localStorage.getItem(PHOTO_KEY)||'null');if(v&&typeof v==='object'){memPhotos=v;return v}}catch{}
  return {...memPhotos}
}
function savePhotos(map){
  memPhotos={...map}
  try{localStorage.setItem(PHOTO_KEY,JSON.stringify(map));return true}
  catch{return true}
}
function loadState(){
  try{
    const raw=JSON.parse(localStorage.getItem(KEY)||'null')
    if(raw&&raw.config&&Array.isArray(raw.entries)){
      if(Array.isArray(raw.config.rooms)&&Array.isArray(seedConfig?.rooms)){
        for(const r of raw.config.rooms){
          if(!Array.isArray(r.gallery)||!r.gallery.length){
            const def=seedConfig.rooms.find(x=>x.id===r.id)
            r.gallery=Array.isArray(def?.gallery)&&def.gallery.length?[...def.gallery]:[r.photo]
          }else if(r.id==='forest'&&r.gallery.join(',')==='forest,forest-2,services'){
            r.gallery=['forest','steam-2','services-2']
          }else if(r.id==='lake'&&r.gallery.join(',')==='steam,steam-2,hero'){
            r.gallery=['steam','hero','services']
          }else if(r.id==='terrace'&&r.gallery.join(',')==='large,large-2,services-2'){
            r.gallery=['large','large-2','services']
          }
        }
      }
      if(!raw.config.loyalty)raw.config.loyalty=normalizeLoyalty(seedConfig?.loyalty)
      if(!raw.config.assistant)raw.config.assistant=normalizeAssistant(seedConfig?.assistant)
      memState=raw;return raw
    }
  }catch{}
  if(memState&&memState.config&&Array.isArray(memState.entries))return memState
  const st={config:structuredClone(seedConfig),version:1,entries:[]}
  seedInitialDemoBusy(st)
  memState=st
  return st
}
function seedInitialDemoBusy(st){
  const c=st.config, now=localNow(c.timezone,Date.now())
  const d0=dateOf(now), d1=plusDay(d0,1), d2=plusDay(d0,2)
  const rooms=c.rooms.filter(r=>r.enabled)
  const op=Math.max(0,Number(c.open??9)), cl=Math.min(24,Number(c.close??24))
  const clampStart=(h,d)=>Math.max(op,Math.min(cl-d,h))*60
  const sample=[
    {date:d0,room:rooms[0]?.id,start:clampStart(12,2),duration:2,people:4,name:'Алексей М.',phone:'+79162014411',source:'site'},
    {date:d0,room:rooms[0]?.id,start:clampStart(19,3),duration:3,people:4,name:'Елена К.',phone:'@elena_k',source:'assistant',status:'pending',note:'Позвоните для подтверждения'},
    {date:d1,room:rooms[0]?.id,start:clampStart(op,3),duration:3,people:4,name:'Сергей В.',phone:'+79163332211',source:'site'},
    {date:d1,room:rooms[0]?.id,start:clampStart(op+4,3),duration:3,people:4,name:'Анна Л.',phone:'+79164445566',source:'site'},
    {date:d1,room:rooms[0]?.id,start:clampStart(Math.max(op+8,cl-4),3),duration:3,people:6,name:'Ольга П.',phone:'@olga_relax',source:'assistant',status:'pending',note:'Ждём подтверждения по звонку'},
    {date:d1,room:rooms[1]?.id,start:clampStart(14,2),duration:2,people:2,name:'Игорь С.',phone:'+79265551100',source:'phone'},
    {date:d1,room:rooms[2]?.id,start:clampStart(15,3),duration:3,people:6,name:'Компания друзей',phone:'+79037774422',source:'site'},
    {date:d2,room:rooms[0]?.id,start:clampStart(op,4),duration:4,people:4,name:'Дмитрий Р.',phone:'@dmitry_r',source:'site'},
    {date:d2,room:rooms[0]?.id,start:clampStart(op+5,4),duration:4,people:6,name:'Корпоратив',phone:'+79168889900',source:'phone'},
    {date:d2,room:rooms[0]?.id,start:clampStart(Math.max(op+10,cl-5),Math.min(5,cl-op)),duration:Math.min(5,cl-op),people:6,name:'Вечерняя бронь',phone:'+79167770011',source:'site'}
  ]
  for(const it of sample){
    if(!it.room)continue
    const rObj=roomOf(c,it.room)
    if(!rObj?.enabled)continue
    const dur=Math.max(it.duration,minimum(c,rObj,it.date))
    const ppl=Math.min(it.people,rObj.capacity)
    const busy=st.entries.filter(e=>!e.cancelled).map(e=>({room:e.room,from:e.from,to:e.to}))
    try{
      const rec=verify(c,busy,{room:it.room,date:it.date,start:it.start,people:ppl,duration:dur,extras:{},promo:''},now,{staff:true})
      st.entries.push({...rec,id:rndId(),clientKey:'demo-seed-'+rndId(),name:it.name,phone:it.phone,note:it.note||'',kind:'booking',source:it.source,status:it.status||'confirmed',pointsEarned:it.status==='pending'?0:calcEarnedPoints(c,{...rec,status:'confirmed'}),created:Date.now()-3600000,revision:1,cancelled:false})
    }catch{}
  }
}
function saveState(st){
  memState=st
  try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}
}
function isStaff(){try{return sessionStorage.getItem(AUTH_KEY)==='1'||memStaff}catch{return memStaff}}
function setStaff(v){memStaff=Boolean(v);try{if(v)sessionStorage.setItem(AUTH_KEY,'1');else sessionStorage.removeItem(AUTH_KEY)}catch{}}
function snapshot(staff=false){
  const st=loadState(), c=st.config, now=localNow(c.timezone,Date.now()), today=dayOf(dateOf(now))
  const from=today-(staff?90:0)*DAY, until=today+(c.horizon+2)*DAY
  const busy=st.entries.filter(e=>!e.cancelled&&e.from<until&&e.to>from).map(e=>({room:e.room,from:e.from,to:e.to})).sort((a,b)=>a.from-b.from)
  const out={config:c,version:st.version,now,busy,demo:true,ai:false,tgBot:'hvoya_banya_bot'}
  if(staff)out.entries=st.entries.filter(e=>e.from<until&&e.to>from).sort((a,b)=>a.from-b.from)
  return out
}
function safePublic(rec){
  const {name,phone,telegram,note,source,clientKey,...pub}=rec
  return {...pub,cancelled:Boolean(rec.cancelled)}
}
function fail(msg,status=400){const e=new Error(msg);e.status=status;throw e}

async function handleApi(route,data){
  const st=loadState(), c=st.config, now=localNow(c.timezone,Date.now())
  if(route==='health')return {app:'hvoya',ok:true}
  if(route==='session')return {staff:isStaff()}
  if(route==='state')return snapshot(false)
  if(route==='auth/tg/start'){
    const tok=rndId()+rndId().slice(0,4)
    return {token:tok,botUsername:'hvoya_banya_bot',botUrl:'https://t.me/hvoya_banya_bot?start=auth_'+tok,mode:'link'}
  }
  if(route.startsWith('auth/tg/status'))return {status:'pending'}
  if(route==='assistant'){const {answer}=await import('./assistant.mjs');const snap=snapshot(false);if(isStaff()&&data?.previewConfig?.assistant)snap.config={...snap.config,assistant:normalizeAssistant(data.previewConfig.assistant)};return await answer(snap,data||{})}
  if(route==='login'){
    const p=String(data?.password||'').trim()
    if(p!==DEMO_PASS&&p!=='demo')fail('Неверный пароль. Для демо введите: '+DEMO_PASS,401)
    setStaff(true);return {ok:true}
  }
  if(route==='logout'){setStaff(false);return {ok:true}}
  if(route==='my'){
    const keys=Array.isArray(data?.keys)?data.keys:[]
    return {entries:keys.map(k=>st.entries.find(e=>e.clientKey===k)).filter(Boolean).map(safePublic)}
  }
  if(route==='book'||route==='owner/book'){
    const staff=route==='owner/book'
    if(staff&&!isStaff())fail('Войдите в кабинет владельца',401)
    if(Array.isArray(data?.items)){
      ensure(data.items.length>=1&&data.items.length<=20,'Выберите от 1 до 20 интервалов')
      if(st.version!==data.version)fail('Условия изменились. Проверьте стоимость и время ещё раз.',409)
      if(!staff&&data.consent!==true)fail('Подтвердите условия записи',400)
      const guestName=String(data.name||'').trim().slice(0,64)
      const phVal=String(data.phone||'').trim()?cleanPhone(data.phone):cleanTelegram(data.telegram)
      const tgVal=String(data.telegram||'').trim()?cleanTelegram(data.telegram):''
      const noteVal=String(data.note||'').trim().slice(0,300)
      const srcVal=staff?'phone':data.source==='assistant'?'assistant':'site'
      const sorted=[...data.items].sort((a,b)=>(dayOf(a.date)+a.start)-(dayOf(b.date)+b.start))
      const busy=st.entries.filter(e=>!e.cancelled).map(e=>({room:e.room,from:e.from,to:e.to}))
      const staged=[]
      for(let idx=0;idx<sorted.length;idx++){
        const it=sorted[idx], nxt=sorted[idx+1]
        const old=it?.key?st.entries.find(e=>e.clientKey===it.key):null
        if(old){staged.push({existing:old});continue}
        const itemEnd=dayOf(it.date)+it.start+it.duration*60
        const stitched=Boolean(nxt&&nxt.room===it.room&&Number.isFinite(dayOf(nxt.date))&&itemEnd===(dayOf(nxt.date)+nxt.start))
        const rec=verify(c,busy,it,now,{staff,noCleanAfter:stitched})
        if(it.total!==rec.total)fail('Цена изменилась. Проверьте итог.',409)
        const entry={...rec,id:rndId(),clientKey:it.key||crypto.randomUUID(),name:guestName,phone:phVal,telegram:tgVal,note:noteVal,kind:'booking',source:srcVal,status:staff?'confirmed':'pending',pointsEarned:staff?calcEarnedPoints(c,{...rec,status:'confirmed'}):0,created:Date.now(),revision:1,cancelled:false}
        busy.push({room:entry.room,from:entry.from,to:entry.to})
        staged.push({entry})
      }
      const out=[]
      for(const s of staged){
        if(s.existing)out.push(safePublic(s.existing))
        else{st.entries.push(s.entry);out.push(safePublic(s.entry));if(!staff)notifyLeadEntry(s.entry)}
      }
      saveState(st)
      return {entries:out}
    }
    const old=data?.key?st.entries.find(e=>e.clientKey===data.key):null
    if(old)return safePublic(old)
    if(st.version!==data.version)fail('Условия изменились. Проверьте стоимость и время ещё раз.',409)
    const busy=st.entries.filter(e=>!e.cancelled).map(e=>({room:e.room,from:e.from,to:e.to}))
    const rec=verify(c,busy,data,now,{staff})
    if(data.total!==rec.total)fail('Цена изменилась. Проверьте итог.',409)
    if(!staff&&data.consent!==true)fail('Подтвердите условия записи',400)
    const entry={...rec,id:rndId(),clientKey:data.key||crypto.randomUUID(),name:String(data.name||'').trim().slice(0,64),phone:String(data.phone||'').trim()?cleanPhone(data.phone):cleanTelegram(data.telegram),telegram:String(data.telegram||'').trim()?cleanTelegram(data.telegram):'',note:String(data.note||'').trim().slice(0,300),kind:'booking',source:staff?'phone':data.source==='assistant'?'assistant':'site',status:staff?'confirmed':'pending',pointsEarned:staff?calcEarnedPoints(c,{...rec,status:'confirmed'}):0,created:Date.now(),revision:1,cancelled:false}
    st.entries.push(entry);saveState(st);if(!staff)notifyLeadEntry(entry);return safePublic(entry)
  }
  if(route.startsWith('owner/')&&!isStaff())fail('Войдите в кабинет владельца',401)
  if(route==='owner/state')return snapshot(true)
  if(route==='owner/block'){
    const day=dayOf(data.date)
    ensure(roomOf(c,data.room),'Не выбрана баня')
    ensure(Number.isFinite(day),'Проверьте дату')
    ensure(integer(data.start,0,DAY-STEP)&&integer(data.until,data.start+STEP,DAY),'Проверьте начало и конец перерыва')
    const from=day+data.start,end=day+data.until
    if(st.entries.some(e=>!e.cancelled&&e.room===data.room&&e.from<end&&e.to>from))fail('На это время уже есть запись, уборка или перерыв',409)
    const rec={kind:'block',source:'owner',room:data.room,roomName:roomOf(c,data.room).name,id:rndId(),date:data.date,start:data.start,from,end,to:end,note:String(data.note||'Закрыто').slice(0,150),revision:1,created:Date.now(),cancelled:false}
    st.entries.push(rec);saveState(st);return rec
  }
  if(route==='owner/change'){
    const idx=st.entries.findIndex(e=>e.id===data.id&&!e.cancelled)
    if(idx<0)fail('Запись уже отменена или недоступна',409)
    const rec=st.entries[idx]
    if(rec.revision!==data.revision)fail('Запись уже изменена. Обновите расписание.',409)
    if(data.action==='cancel'){rec.cancelled=true;saveState(st);pushDemoNotify({action:'cancel',id:rec.id});return {ok:true}}
    if(data.action==='confirm'&&rec.kind==='booking'){
      const updated={...rec,status:'confirmed',confirmedAt:Date.now(),pointsEarned:calcEarnedPoints(c,{...rec,status:'confirmed'}),revision:rec.revision+1}
      st.entries[idx]=updated;saveState(st);pushDemoNotify({action:'confirm',id:updated.id});return updated
    }
    if(data.action==='move'){
      const busy=st.entries.filter(e=>!e.cancelled&&e.id!==rec.id).map(e=>({room:e.room,from:e.from,to:e.to}))
      const keepPromo=rec.promo&&activePromo(c,rec.promo)?rec.promo:''
      const moved=verify(c,busy,{...rec,promo:keepPromo,date:data.date,start:data.start},now,{staff:true})
      const updated={...rec,...moved,promo:moved.promo||'',discount:moved.discount||0,revision:rec.revision+1}
      st.entries[idx]=updated;saveState(st);return updated
    }
    fail('Нельзя изменить эту запись',400)
  }
  if(route==='owner/settings'){
    if(st.version!==data.version)fail('Прайс уже изменён. Обновите кабинет.',409)
    const cfg=data?.config
    ensure(cfg&&Array.isArray(cfg.rooms)&&Array.isArray(cfg.extras)&&cfg.extras.length>=1&&cfg.extras.length<=15,'Проверьте список бань и услуг (1–15)')
    const seenEx=new Set()
    for(const ex of cfg.extras){
      const id=String(ex?.id||'').trim()
      ensure(/^[a-z0-9_-]{2,28}$/i.test(id)&&!seenEx.has(id),'Проверьте идентификаторы услуг')
      seenEx.add(id)
      ensure(String(ex?.title||'').trim().length>=1&&String(ex?.title||'').trim().length<=40,'Укажите название услуги (до 40 знаков)')
      ensure(integer(Number(ex?.price),0,1000000)&&integer(Number(ex?.max??1),1,20),'Проверьте цену и лимит услуги')
    }
    ensure(integer(cfg.open,0,23)&&integer(cfg.close,cfg.open+1,24),'Час закрытия должен быть позже открытия')
    ensure(integer(cfg.clean,0,240)&&cfg.clean%STEP===0,'Уборка задаётся с шагом 30 мин')
    ensure(integer(cfg.lead,0,1440)&&cfg.lead%STEP===0&&integer(cfg.hotLead,0,1440)&&cfg.hotLead%STEP===0,'Подготовка задаётся с шагом 30 мин')
    ensure(Array.isArray(cfg.closedDays)&&new Set(cfg.closedDays).size<7,'Оставьте хотя бы один рабочий день')
    ensure(Array.isArray(cfg.specialDays)&&cfg.specialDays.every(d=>Number.isFinite(dayOf(d))),'Проверьте формат дат праздников (ГГГГ-ММ-ДД)')
    ensure(cfg.rooms.length>=1&&cfg.rooms.length<=12,'Список бань · от 1 до 12 позиций')
    const nextRoomIds=new Set(cfg.rooms.map(r=>r.id))
    for(const pr of st.config.rooms||[]){
      if(!nextRoomIds.has(pr.id)){
        ensure(!st.entries.some(e=>!e.cancelled&&e.room===pr.id&&e.end>now),'Нельзя удалить баню «'+pr.name+'», пока на неё есть предстоящие брони.')
      }
    }
    ensure(cfg.rooms.some(r=>r.enabled),'Оставьте хотя бы одну включённую баню')
    ensure(new Set(cfg.rooms.map(r=>String(r.name||'').trim().toLowerCase())).size===cfg.rooms.length,'Названия бань должны отличаться')
    for(const r of cfg.rooms){
      ensure(integer(r.capacity,1,50)&&integer(r.included,1,r.capacity),'Проверьте вместимость и число включённых гостей')
      ensure(integer(r.min,1,cfg.close-cfg.open)&&integer(r.weekMin,1,cfg.close-cfg.open),'Проверьте минимум часов')
      ensure(integer(r.weekday,1,1000000)&&integer(r.eveningRate,1,1000000)&&integer(r.weekend,1,1000000),'Проверьте тарифы бань')
    }
    if(cfg.promo?.enabled){
      const code=String(cfg.promo.code||'').trim()
      ensure(code.length>=2,'Укажите промокод (минимум 2 символа)')
      ensure(integer(Number(cfg.promo.percent),1,50),'Скидка по промокоду · от 1 до 50%')
    }
    cfg.loyalty=normalizeLoyalty(cfg.loyalty)
    if(cfg.assistant)cfg.assistant=normalizeAssistant(cfg.assistant)
    const pc=parseCoords(cfg.coords);if(pc)cfg.coords=pc;else if(cfg.coords===''||cfg.coords===null)delete cfg.coords
    st.config=cfg;st.version+=1;saveState(st);return {ok:true,version:st.version}
  }
  if(route==='owner/photo'){
    if(st.version!==data.version)fail('Откройте настройки заново.',409)
    const map=loadPhotos()
    if(data.action==='add'){
      const r=roomOf(c,data.room)
      if(!r)fail('Баня не найдена',400)
      if(typeof data.photo!=='string'||!data.photo.startsWith('data:image/webp;base64,'))fail('Поддерживается только фото WebP',400)
      const cur=Array.isArray(r.gallery)&&r.gallery.length?[...r.gallery]:[r.photo]
      if(cur.length>=8)fail('В галерее одной бани максимум 8 фото',400)
      const slot='g-'+rndId().toLowerCase()
      map[slot]=data.photo
      if(!savePhotos(map))fail('Фото слишком большое для памяти браузера. Попробуйте кадр поменьше.',413)
      cur.push(slot);r.gallery=cur
      st.version+=1;saveState(st);return {ok:true,version:st.version,slot,gallery:cur}
    }
    if(data.action==='remove'){
      const r=roomOf(c,data.room)
      if(!r)fail('Баня не найдена',400)
      const cur=Array.isArray(r.gallery)&&r.gallery.length?[...r.gallery]:[r.photo]
      const next=cur.filter(s=>s!==data.slot)
      if(next.length<1)fail('Оставьте хотя бы одно фото у бани',400)
      r.gallery=next
      if(String(data.slot||'').startsWith('g-')){delete map[data.slot];savePhotos(map)}
      st.version+=1;saveState(st);return {ok:true,version:st.version,gallery:next}
    }
    if(data.action==='makeFirst'){
      const r=roomOf(c,data.room)
      ensure(r,'Баня не найдена')
      const cur=Array.isArray(r.gallery)&&r.gallery.length?[...r.gallery]:[r.photo]
      ensure(cur.includes(data.slot),'Фото не найдено в галерее')
      const next=[data.slot,...cur.filter(s=>s!==data.slot)]
      r.gallery=next
      st.version+=1;saveState(st);return {ok:true,version:st.version,gallery:next}
    }
    if(data.action==='setCover'){
      const r=roomOf(c,data.room)
      ensure(r,'Баня не найдена')
      ensure(typeof data.photo==='string'&&data.photo.startsWith('data:image/'),'Нужно фото')
      const slot='g-'+rndId().toLowerCase().slice(0,10)
      map[slot]=data.photo;savePhotos(map)
      const cur=Array.isArray(r.gallery)&&r.gallery.length?[...r.gallery]:[r.photo]
      const next=[slot,...cur.filter(s=>s!==slot)].slice(0,8)
      r.photo=slot;r.gallery=next
      st.version+=1;saveState(st);return {ok:true,version:st.version,slot,gallery:next}
    }
    if(!['hero','forest','large','steam'].includes(data.slot))fail('Выберите обложку',400)
    if(data.reset===true)delete map[data.slot]
    else{
      if(typeof data.photo!=='string'||!data.photo.startsWith('data:image/webp;base64,'))fail('Поддерживается только фото WebP',400)
      map[data.slot]=data.photo
    }
    if(!savePhotos(map))fail('Фото слишком большое для памяти браузера. Попробуйте кадр поменьше.',413)
    st.version+=1;saveState(st);return {ok:true,version:st.version}
  }
  if(route==='owner/seed'){
    const d0=dateOf(now), d1=plusDay(d0,1)
    const rooms=c.rooms.filter(r=>r.enabled)
    const plan=[
      {date:d0,room:rooms[0]?.id,pref:11*60,duration:3,people:4,extras:rooms[0]?.allowsHot?{hot:1}:{},promo:c.promo?.enabled?c.promo.code:'',source:'site',name:'Елена Смирнова',phone:'+79161112233',note:'Нужен травяной чай',status:'pending'},
      {date:d0,room:rooms[1]?.id||rooms[0]?.id,pref:15*60,duration:2,people:2,extras:{broom:1},promo:'',source:'assistant',name:'Игорь Соколов',phone:'+79264445566',note:'Затопить пожарче'},
      {date:d0,room:rooms[2]?.id||rooms[0]?.id,pref:18*60,duration:3,people:6,extras:rooms[2]?.allowsHot?{hot:1,broom:2}:{broom:2},promo:'',source:'phone',name:'Максим Волков',phone:'+79037778899',note:'Компания друзей'},
      {date:d1,room:rooms[0]?.id,pref:18*60,duration:3,people:4,extras:rooms[0]?.allowsHot?{hot:1}:{},promo:c.promo?.enabled?c.promo.code:'',source:'assistant',name:'Анна Морозова',phone:'+79172223344',note:'Запарка с эвкалиптом',status:'pending'}
    ]
    let added=0
    for(const item of plan){
      if(!item.room)continue
      const rObj=roomOf(c,item.room)
      if(!rObj?.enabled)continue
      const dur=Math.max(item.duration,minimum(c,rObj,item.date))
      const ppl=Math.min(item.people,rObj.capacity)
      const busy=st.entries.filter(e=>!e.cancelled).map(e=>({room:e.room,from:e.from,to:e.to}))
      let avail=[]
      try{avail=slots(c,busy,{room:item.room,date:item.date,people:ppl,duration:dur,extras:item.extras},now,{staff:true})}catch{}
      if(!avail.length)continue
      const start=avail.reduce((best,t)=>Math.abs(t-item.pref)<Math.abs(best-item.pref)?t:best,avail[0])
      try{
        const rec=verify(c,busy,{room:item.room,date:item.date,start,people:ppl,duration:dur,extras:item.extras,promo:item.promo},now,{staff:true})
        st.entries.push({...rec,id:rndId(),clientKey:crypto.randomUUID(),name:item.name,phone:item.phone,note:item.note,kind:'booking',source:item.source,status:item.status||'confirmed',pointsEarned:item.status==='pending'?0:calcEarnedPoints(c,{...rec,status:'confirmed'}),created:Date.now(),revision:1,cancelled:false})
        added++
      }catch{}
    }
    // Add one maintenance block on tomorrow morning if free
    const bRoom=rooms[1]||rooms[0]
    if(bRoom){
      const day=dayOf(d1), bStart=c.open*60, bEnd=Math.min(c.close*60,bStart+90)
      const from=day+bStart, end=day+bEnd
      if(bEnd>bStart&&!st.entries.some(e=>!e.cancelled&&e.room===bRoom.id&&e.from<end&&e.to>from)){
        st.entries.push({kind:'block',source:'owner',room:bRoom.id,roomName:bRoom.name,id:rndId(),date:d1,start:bStart,from,end,to:end,note:'Обслуживание печи',revision:1,created:Date.now(),cancelled:false})
        added++
      }
    }
    if(added)saveState(st)
    return {ok:true,added}
  }
  if(route==='owner/demo-lead'){
    const d0=dateOf(now), rooms=c.rooms.filter(r=>r.enabled)
    const sampleGuests=[
      {name:'Дмитрий Орлов',phone:'+79165550192',telegram:'@orlov_demo',note:'Подготовьте веники и травяной чай'},
      {name:'Алина Белова',phone:'+79265550148',telegram:'@belova_spa',note:'Будем с детьми, температуру чуть мягче'},
      {name:'Сергей Громов',phone:'+79035550174',telegram:'@gromov_msk',note:'Нужен горячий чан к началу сеанса'},
      {name:'Ольга Титова',phone:'+79175550163',telegram:'',note:'Позвоните, пожалуйста, подтвердить'}
    ]
    const pickG=sampleGuests[st.entries.length%sampleGuests.length]
    const wantDate=typeof data?.date==='string'&&data.date>=d0?data.date:d0
    const dates=[...new Set([wantDate,d0,plusDay(d0,1),plusDay(d0,2),plusDay(d0,3)])]
    const busy=st.entries.filter(e=>!e.cancelled).map(e=>({room:e.room,from:e.from,to:e.to}))
    for(const dt of dates){
      for(const rm of rooms){
        const dur=minimum(c,rm,dt), ppl=Math.min(4,rm.capacity)
        const ex=rm.allowsHot?{hot:1,broom:2}:{broom:2}
        let avail=[], useEx=ex
        try{avail=slots(c,busy,{room:rm.id,date:dt,people:ppl,duration:dur,extras:ex},now)}catch{}
        if(!avail.length){useEx={};try{avail=slots(c,busy,{room:rm.id,date:dt,people:ppl,duration:dur,extras:{}},now)}catch{}}
        if(!avail.length)continue
        const rec=verify(c,busy,{room:rm.id,date:dt,start:avail[0],people:ppl,duration:dur,extras:useEx,promo:''},now)
        const entry={...rec,id:rndId(),clientKey:crypto.randomUUID(),name:pickG.name,phone:pickG.phone,telegram:pickG.telegram,note:pickG.note,kind:'booking',source:'site',status:'pending',pointsEarned:0,created:Date.now(),revision:1,cancelled:false}
        st.entries.push(entry);saveState(st);notifyLeadEntry(entry)
        return entry
      }
    }
    fail('Нет свободных окон в ближайшие дни для тестовой заявки',409)
  }
  if(route==='owner/reset'){
    memState=null;memPhotos={};try{localStorage.removeItem(KEY);localStorage.removeItem(PHOTO_KEY)}catch{}
    return {ok:true,version:1}
  }
  fail('Раздел не найден',404)
}

export async function initDemoApi(){
  const rawSeed=structuredClone(INLINE_VENUE)
  const sp=new URLSearchParams(location.search)
  const tgSp=String(sp.get('tgWebAppStartParam')||tmaStartParam()||'')
  const rawSlug=sp.get('c')||(tgSp.startsWith('c_')?tgSp.slice(2):'')
  const slug=/^[a-z0-9_-]{2,40}$/i.test(rawSlug)?rawSlug.toLowerCase():''
  if(slug){
    try{
      const r=await fetch('./clubs/'+encodeURIComponent(slug)+'/club.json',{cache:'no-cache'})
      if(r.ok){
        const club=await r.json()
        if(club&&Array.isArray(club.rooms)&&club.rooms.length){
          const h='c-'+slug
          KEY='hvoya-gh-demo:v2:'+h
          AUTH_KEY='hvoya-gh-staff:v2:'+h
          PHOTO_KEY='hvoya-gh-photos:v2:'+h
          globalThis.__HVOYA_CLUB_SLUG__=slug
          globalThis.__HVOYA_PRESET_TOKEN__=''
          globalThis.__HVOYA_PRESET_HASH__=h
          seedConfig={
            ...rawSeed,
            ...club,
            loyalty:normalizeLoyalty(club.loyalty||rawSeed.loyalty),
            assistant:normalizeAssistant(club.assistant||rawSeed.assistant)
          }
          globalThis.__HVOYA_PHOTO__=(slot)=>loadPhotos()[slot]||null
          globalThis.__HVOYA_API__=handleApi
          return
        }
      }
    }catch{}
  }
  const {token,data:preset}=readPresetFromEnv(location.search,tgSp)
  const h=presetHash(token)
  KEY='hvoya-gh-demo:v2:'+h
  AUTH_KEY='hvoya-gh-staff:v2:'+h
  PHOTO_KEY='hvoya-gh-photos:v2:'+h
  globalThis.__HVOYA_CLUB_SLUG__=''
  globalThis.__HVOYA_PRESET_TOKEN__=token
  globalThis.__HVOYA_PRESET_HASH__=h
  seedConfig=applyPreset(rawSeed,preset)
  globalThis.__HVOYA_PHOTO__=(slot)=>loadPhotos()[slot]||null
  globalThis.__HVOYA_API__=handleApi
}

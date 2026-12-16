import {verify,ensure,integer,dayOf,dateOf,plusDay,localNow,DAY,STEP,roomOf,slots,minimum} from './domain.mjs'
import {answer} from './assistant.mjs'
import {readPresetFromEnv,applyPreset,presetHash} from './preset.mjs'
import {tmaStartParam} from './tma.mjs'

const DEMO_PASS='hvoya2026'
let seedConfig=null, KEY='hvoya-gh-demo:v2:default', AUTH_KEY='hvoya-gh-staff:v2:default', PHOTO_KEY='hvoya-gh-photos:v2:default'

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
  try{return JSON.parse(localStorage.getItem(PHOTO_KEY)||'{}')||{}}catch{return {}}
}
function savePhotos(map){
  try{localStorage.setItem(PHOTO_KEY,JSON.stringify(map));return true}
  catch{return false}
}
function loadState(){
  try{
    const raw=JSON.parse(localStorage.getItem(KEY)||'null')
    if(raw&&raw.config&&Array.isArray(raw.entries))return raw
  }catch{}
  const st={config:structuredClone(seedConfig),version:1,entries:[]}
  seedInitialDemoBusy(st)
  return st
}
function seedInitialDemoBusy(st){
  const c=st.config, now=localNow(c.timezone,Date.now())
  const d0=dateOf(now), d1=plusDay(d0,1), d2=plusDay(d0,2)
  const rooms=c.rooms.filter(r=>r.enabled)
  const sample=[
    {date:d0,room:rooms[0]?.id,start:12*60,duration:2,people:4,name:'Алексей М.',phone:'+79162014411',source:'site'},
    {date:d0,room:rooms[0]?.id,start:19*60,duration:3,people:4,name:'Елена К.',phone:'@elena_k',source:'assistant'},
    {date:d1,room:rooms[0]?.id,start:12*60,duration:2,people:4,name:'Сергей В.',phone:'+79163332211',source:'site'},
    {date:d1,room:rooms[0]?.id,start:18*60,duration:3,people:6,name:'Ольга П.',phone:'@olga_relax',source:'assistant'},
    {date:d1,room:rooms[1]?.id,start:14*60,duration:2,people:2,name:'Игорь С.',phone:'+79265551100',source:'phone'},
    {date:d1,room:rooms[2]?.id,start:15*60,duration:3,people:8,name:'Компания друзей',phone:'+79037774422',source:'site'},
    {date:d2,room:rooms[0]?.id,start:15*60,duration:3,people:4,name:'Дмитрий Р.',phone:'@dmitry_r',source:'site'}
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
      st.entries.push({...rec,id:rndId(),clientKey:'demo-seed-'+rndId(),name:it.name,phone:it.phone,note:'',kind:'booking',source:it.source,created:Date.now()-3600000,revision:1,cancelled:false})
    }catch{}
  }
}
function saveState(st){
  try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}
}
function isStaff(){try{return sessionStorage.getItem(AUTH_KEY)==='1'}catch{return false}}
function setStaff(v){try{if(v)sessionStorage.setItem(AUTH_KEY,'1');else sessionStorage.removeItem(AUTH_KEY)}catch{}}
function snapshot(staff=false){
  const st=loadState(), c=st.config, now=localNow(c.timezone,Date.now()), today=dayOf(dateOf(now))
  const from=today-(staff?90:0)*DAY, until=today+(c.horizon+2)*DAY
  const busy=st.entries.filter(e=>!e.cancelled&&e.from<until&&e.to>from).map(e=>({room:e.room,from:e.from,to:e.to})).sort((a,b)=>a.from-b.from)
  const out={config:c,version:st.version,now,busy,demo:true,ai:false}
  if(staff)out.entries=st.entries.filter(e=>e.from<until&&e.to>from).sort((a,b)=>a.from-b.from)
  return out
}
function safePublic(rec){
  const {name,phone,note,source,clientKey,...pub}=rec
  return {...pub,cancelled:Boolean(rec.cancelled)}
}
function fail(msg,status=400){const e=new Error(msg);e.status=status;throw e}

async function handleApi(route,data){
  const st=loadState(), c=st.config, now=localNow(c.timezone,Date.now())
  if(route==='health')return {app:'hvoya',ok:true}
  if(route==='session')return {staff:isStaff()}
  if(route==='state')return snapshot(false)
  if(route==='assistant')return await answer(snapshot(false),data||{})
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
    const old=data?.key?st.entries.find(e=>e.clientKey===data.key):null
    if(old)return safePublic(old)
    if(st.version!==data.version)fail('Условия изменились. Проверьте стоимость и время ещё раз.',409)
    const busy=st.entries.filter(e=>!e.cancelled).map(e=>({room:e.room,from:e.from,to:e.to}))
    const rec=verify(c,busy,data,now,{staff})
    if(data.total!==rec.total)fail('Цена изменилась. Проверьте итог.',409)
    if(!staff&&data.consent!==true)fail('Подтвердите условия записи',400)
    const entry={...rec,id:rndId(),clientKey:data.key||crypto.randomUUID(),name:String(data.name||'').trim().slice(0,64),phone:String(data.phone||'').trim()?cleanPhone(data.phone):cleanTelegram(data.telegram),telegram:String(data.telegram||'').trim()?cleanTelegram(data.telegram):'',note:String(data.note||'').trim().slice(0,300),kind:'booking',source:staff?'phone':data.source==='assistant'?'assistant':'site',created:Date.now(),revision:1,cancelled:false}
    st.entries.push(entry);saveState(st);return safePublic(entry)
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
    if(data.action==='cancel'){rec.cancelled=true;saveState(st);return {ok:true}}
    if(data.action==='move'){
      const busy=st.entries.filter(e=>!e.cancelled&&e.id!==rec.id).map(e=>({room:e.room,from:e.from,to:e.to}))
      const moved=verify(c,busy,{...rec,date:data.date,start:data.start},now,{staff:true})
      const updated={...rec,...moved,revision:rec.revision+1}
      st.entries[idx]=updated;saveState(st);return updated
    }
    fail('Нельзя изменить эту запись',400)
  }
  if(route==='owner/settings'){
    if(st.version!==data.version)fail('Прайс уже изменён. Обновите кабинет.',409)
    st.config=data.config;st.version+=1;saveState(st);return {ok:true,version:st.version}
  }
  if(route==='owner/photo'){
    if(st.version!==data.version)fail('Откройте настройки заново.',409)
    if(!['hero','forest','large','steam'].includes(data.slot))fail('Выберите обложку',400)
    const map=loadPhotos()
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
      {date:d0,room:rooms[0]?.id,pref:11*60,duration:3,people:4,extras:rooms[0]?.allowsHot?{hot:1}:{},promo:c.promo?.enabled?c.promo.code:'',source:'site',name:'Елена Смирнова',phone:'+79161112233',note:'Нужен травяной чай'},
      {date:d0,room:rooms[1]?.id||rooms[0]?.id,pref:15*60,duration:2,people:2,extras:{broom:1},promo:'',source:'assistant',name:'Игорь Соколов',phone:'+79264445566',note:'Затопить пожарче'},
      {date:d0,room:rooms[2]?.id||rooms[0]?.id,pref:18*60,duration:3,people:6,extras:rooms[2]?.allowsHot?{hot:1,broom:2}:{broom:2},promo:'',source:'phone',name:'Максим Волков',phone:'+79037778899',note:'Компания друзей'},
      {date:d1,room:rooms[0]?.id,pref:18*60,duration:3,people:4,extras:rooms[0]?.allowsHot?{hot:1}:{},promo:c.promo?.enabled?c.promo.code:'',source:'assistant',name:'Анна Морозова',phone:'+79172223344',note:'Запарка с эвкалиптом'}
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
        st.entries.push({...rec,id:rndId(),clientKey:crypto.randomUUID(),name:item.name,phone:item.phone,note:item.note,kind:'booking',source:item.source,created:Date.now(),revision:1,cancelled:false})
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
  if(route==='owner/reset'){
    try{localStorage.removeItem(KEY);localStorage.removeItem(PHOTO_KEY)}catch{}
    return {ok:true,version:1}
  }
  fail('Раздел не найден',404)
}

export async function initDemoApi(){
  const res=await fetch(new URL('./venue.json',import.meta.url))
  const rawSeed=await res.json()
  const {token,data:preset}=readPresetFromEnv(location.search,tmaStartParam())
  const h=presetHash(token)
  KEY='hvoya-gh-demo:v2:'+h
  AUTH_KEY='hvoya-gh-staff:v2:'+h
  PHOTO_KEY='hvoya-gh-photos:v2:'+h
  globalThis.__HVOYA_PRESET_TOKEN__=token
  seedConfig=applyPreset(rawSeed,preset)
  globalThis.__HVOYA_PHOTO__=(slot)=>loadPhotos()[slot]||null
  globalThis.__HVOYA_API__=handleApi
}

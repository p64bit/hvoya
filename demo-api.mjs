import {verify,ensure,integer,dayOf,dateOf,localNow,DAY,STEP,roomOf} from './domain.mjs'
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
  return {config:structuredClone(seedConfig),version:1,entries:[]}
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
    const entry={...rec,id:rndId(),clientKey:data.key||crypto.randomUUID(),name:String(data.name||'').trim().slice(0,64),phone:cleanPhone(data.phone),note:String(data.note||'').trim().slice(0,300),kind:'booking',source:staff?'phone':data.source==='assistant'?'assistant':'site',created:Date.now(),revision:1,cancelled:false}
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

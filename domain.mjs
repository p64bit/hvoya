// Civil minutes belong to the venue, never to the browser's timezone.
export const DAY=1440, STEP=30
export const zones=['Europe/Moscow','Europe/Kaliningrad','Europe/Samara','Asia/Yekaterinburg','Asia/Omsk','Asia/Novosibirsk','Asia/Krasnoyarsk','Asia/Irkutsk','Asia/Yakutsk','Asia/Vladivostok','Asia/Magadan','Asia/Kamchatka']
export function localNow(zone,time=Date.now()){
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  const [date,hm]=fmt.format(time).split(' ')
  const [h,m]=hm.split(':').map(Number)
  return dayOf(date)+60*(h%24)+m
}
export function dayOf(date){
  if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date))return NaN
  const n=Date.parse(date+'T00:00:00Z')
  return isFinite(n)&&new Date(n).toISOString().slice(0,10)===date?n/60000:NaN
}
export const dateOf=t=>new Date(t*60000).toISOString().slice(0,10)
export const plusDay=(date,n)=>dateOf(dayOf(date)+n*DAY)
export const weekDay=d=>(new Date(dayOf(d)*60000).getUTCDay()+6)%7
export const dateLabel=(d,opt={day:'numeric',month:'long'})=>new Date(dayOf(d)*60000).toLocaleDateString('ru-RU',{timeZone:'UTC',...opt})
export const hhmm=m=>m===DAY?'24:00':[Math.floor(m%DAY/60),m%60].map(n=>String(n).padStart(2,'0')).join(':')
export const rub=n=>Number(n).toLocaleString('ru-RU')+'\u00a0₽'
export const plural=(n,a,b,c)=>n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?b:c
export const guests=n=>n+' '+plural(n,'гость','гостя','гостей')
export const hours=n=>n+' '+plural(n,'час','часа','часов')
export const roomOf=(c,id)=>c.rooms.find(r=>r.id===id)
export const weekend=(c,date)=>weekDay(date)>4||c.specialDays.includes(date)
export const minimum=(c,r,date)=>weekend(c,date)?r.weekMin:r.min
export const least=r=>Math.min(r.weekday,r.eveningRate,r.weekend)
export const maxParty=c=>Math.max(...c.rooms.filter(r=>r.enabled).map(r=>r.capacity))
export const rate=(c,r,date,minute)=>weekend(c,date)?r.weekend:minute>=c.evening*60?r.eveningRate:r.weekday
export const within=(a,b,x,y)=>a<y&&b>x
export class RuleError extends Error{constructor(message,status=400){super(message);this.status=status}}
export function ensure(yes,msg,code){if(!yes) throw new RuleError(msg,code)}
export const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
export function prepare(c,choice,now,{staff=false}={}){
  const {room,date,people,duration,extras={}}=choice
  const r=roomOf(c,room)
  ensure(r?.enabled,'Баня сейчас недоступна')
  ensure(Number.isFinite(dayOf(date))&&date>=dateOf(now)&&date<=plusDay(dateOf(now),c.horizon),'Выберите дату в доступном периоде')
  ensure(!c.closedDays.includes(weekDay(date)),'В этот день выходной')
  ensure(integer(people,1,r.capacity),'Баня рассчитана максимум на '+r.capacity+' чел.')
  const min=minimum(c,r,date)
  const max=c.close-c.open
  ensure(integer(duration,min,max),'Для этой бани выберите от '+min+' до '+max+' ч')
  ensure(extras!==null&&typeof extras==='object'&&!Array.isArray(extras),'Проверьте услуги')
  const add={}
  for(const [id,n] of Object.entries(extras)){
    const e=c.extras.find(e=>e.id===id)
    ensure(e&&integer(n,0,e.max),'Проверьте количество услуг')
    ensure(id!=='hot'||!n||r.allowsHot,'Для этой бани чан недоступен')
    if(n)add[id]=n
  }
  const lead=staff?0:Math.max(c.lead,add.hot?c.hotLead:0)
  return {r,extras:add,earliest:now+lead-dayOf(date),day:dayOf(date),minutes:duration*60}
}
export const normalizePromo=s=>String(s??'').trim().toUpperCase().replace(/[^A-ZА-ЯЁ0-9_-]/g,'')
export function activePromo(c,code){
  const p=c?.promo
  const norm=normalizePromo(code)
  if(!p?.enabled||!norm||!integer(p.percent,1,50))return null
  return norm===normalizePromo(p.code)?{code:normalizePromo(p.code),percent:p.percent,label:p.label||''}:null
}

export const DEFAULT_ASSISTANT={
  greeting:'Помогу выбрать баню, найду свободное время и посчитаю стоимость. Когда хотите приехать и сколько вас будет?',
  managerTelegram:'@hvoya_manager',
  managerPhone:'',
  suggestions:['Завтра после 18 на четверых с чаном','Сколько стоит час?','Можно ли с детьми?','Как вас найти?'],
  blocks:[
    {id:'kb_kids',category:'Дети и семья',triggers:['дети','ребенок','малыш','с детьми','детский','коляска'],reply:'С детьми к нам можно и удобно. В каждой бане тёплая комната отдыха, а температуру парной подстроим под семью. Дети до 7 лет посещают баню бесплатно.',action:'slots',enabled:true},
    {id:'kb_food',category:'Еда и напитки',triggers:['еда','напитки','собой','алкоголь','шашлык','мангал','поесть'],reply:'Свою еду и безалкогольные напитки можно принести с собой без пробкового сбора. Травяной чай и посуда уже входят в стоимость, рядом есть мангальная зона.',action:'none',enabled:true},
    {id:'kb_parking',category:'Парковка и заезд',triggers:['парковка','машина','стоянка','авто','шлагбаум'],reply:'На территории есть бесплатная закрытая парковка прямо у входа. После подтверждения брони менеджер пришлёт точку заезда.',action:'contacts',enabled:true}
  ]
}
export function normalizeAssistant(raw){
  const s=raw&&typeof raw==='object'?raw:{}
  const cleanStr=(v,max)=>String(v??'').trim().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').slice(0,max)
  const greeting=cleanStr(s.greeting,280)||DEFAULT_ASSISTANT.greeting
  let managerTelegram=cleanStr(s.managerTelegram,64)
  if(managerTelegram){
    const m=managerTelegram.match(/^(?:https?:\/\/)?(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]{3,32})/i)
    if(m)managerTelegram='@'+m[1]
    else if(/^@[a-zA-Z0-9_]{3,32}$/.test(managerTelegram)){}
    else if(/^[a-zA-Z0-9_]{3,32}$/.test(managerTelegram))managerTelegram='@'+managerTelegram
    else if(!/^https:\/\/t\.me\/[a-zA-Z0-9_+/?=-]{3,60}$/i.test(managerTelegram))managerTelegram=''
  }else if(s.managerTelegram===undefined){
    managerTelegram=DEFAULT_ASSISTANT.managerTelegram
  }
  const managerPhone=cleanStr(s.managerPhone,30)
  const rawSug=Array.isArray(s.suggestions)?s.suggestions:DEFAULT_ASSISTANT.suggestions
  const suggestions=rawSug.map(v=>cleanStr(v,80)).filter(Boolean).slice(0,6)
  const allowedActs=new Set(['none','slots','mine','contacts','manager'])
  const rawBlocks=Array.isArray(s.blocks)?s.blocks:DEFAULT_ASSISTANT.blocks
  const seen=new Set()
  const blocks=[]
  for(let k=0;k<Math.min(rawBlocks.length,30);k++){
    const b=rawBlocks[k]
    if(!b||typeof b!=='object')continue
    const idRaw=cleanStr(b.id,28).replace(/[^a-zA-Z0-9_-]/g,'')||('kb_'+k)
    const id=seen.has(idRaw)?idRaw+'_'+k:idRaw
    seen.add(id)
    const category=cleanStr(b.category,48)||'Частый вопрос'
    const trList=Array.isArray(b.triggers)?b.triggers:String(b.triggers||'').split(/[,;\n]+/)
    const triggers=[...new Set(trList.map(v=>cleanStr(v,40)).filter(Boolean))].slice(0,20)
    const reply=cleanStr(b.reply,600)
    if(!triggers.length||!reply)continue
    const action=allowedActs.has(b.action)?b.action:'none'
    blocks.push({id,category,triggers,reply,action,enabled:b.enabled!==false})
  }
  return {greeting,managerTelegram,managerPhone,suggestions:suggestions.length?suggestions:[...DEFAULT_ASSISTANT.suggestions],blocks}
}

export function normalizeLoyalty(raw){
  const s=raw&&typeof raw==='object'?raw:{}
  const clamp=(v,lo,hi,def)=>{const n=Math.round(Number(v));return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):def}
  return {
    enabled:s.enabled!==undefined?Boolean(s.enabled):true,
    percent:clamp(s.percent,1,30,5),
    maxRedeemPercent:clamp(s.maxRedeemPercent,5,100,30),
    minOrder:clamp(s.minOrder,0,100000,0),
    welcomeBonus:clamp(s.welcomeBonus,0,10000,300),
    earnOnExtras:s.earnOnExtras!==undefined?Boolean(s.earnOnExtras):true,
    earnOnPromo:s.earnOnPromo!==undefined?Boolean(s.earnOnPromo):false,
    earnOnWeekend:s.earnOnWeekend!==undefined?Boolean(s.earnOnWeekend):true
  }
}
export function maxRedeemablePoints(c,totalBeforePoints,balance){
  const loy=normalizeLoyalty(c?.loyalty)
  if(!loy.enabled||!balance||balance<=0||totalBeforePoints<=1)return 0
  return Math.max(0,Math.min(Math.floor(balance),Math.floor(totalBeforePoints*loy.maxRedeemPercent/100),totalBeforePoints-1))
}
export function calcEarnedPoints(c,entry,{ignoreStatus=false}={}){
  const loy=normalizeLoyalty(c?.loyalty)
  if(!loy.enabled||!entry||entry.cancelled)return 0
  if(!ignoreStatus&&entry.status==='pending')return 0
  if(!loy.earnOnPromo&&entry.promo)return 0
  if(!loy.earnOnWeekend&&entry.date&&weekend(c,entry.date))return 0
  let base=Math.max(0,Math.round(Number(entry.total)||0))
  if(!loy.earnOnExtras&&entry.extras&&Array.isArray(c?.extras)){
    let exSum=0
    for(const e of c.extras)if(entry.extras[e.id])exSum+=e.price*entry.extras[e.id]
    base=Math.max(0,base-exSum)
  }
  if(base<loy.minOrder)return 0
  return Math.floor(base*loy.percent/100)
}
export function calcLoyaltyBalance(c,entries=[],verified=false){
  const loy=normalizeLoyalty(c?.loyalty)
  if(!loy.enabled)return {enabled:false,balance:0,earned:0,pendingEarn:0,spent:0,welcome:0,rules:loy}
  const active=(Array.isArray(entries)?entries:[]).filter(x=>x&&!x.cancelled&&x.kind!=='block')
  const confirmed=active.filter(x=>x.status!=='pending')
  const pending=active.filter(x=>x.status==='pending')
  const welcome=(verified||confirmed.length>0)?loy.welcomeBonus:0
  let earned=0, pendingEarn=0, spent=0
  for(const x of confirmed)earned+=Number.isFinite(x.pointsEarned)?x.pointsEarned:calcEarnedPoints(c,x)
  for(const x of pending)pendingEarn+=calcEarnedPoints(c,x,{ignoreStatus:true})
  for(const x of active)spent+=Math.max(0,Math.round(Number(x.pointsUsed)||0))
  const balance=Math.max(0,welcome+earned-spent)
  return {enabled:true,balance,earned,pendingEarn,spent,welcome,rules:loy}
}
export function quote(c,choice){
  const {room,date,start,people,duration,extras={},promo='',pointsUsed=0}=choice, r=roomOf(c,room)
  const segments=[]
  for(let m=start;m<start+duration*60;m+=STEP){
    const value=rate(c,r,date,m), last=segments.at(-1)
    if(last&&last.price===value)last.until=m+STEP
    else segments.push({from:m,until:m+STEP,price:value})
  }
  const lines=segments.map(s=>({name:hhmm(s.from)+'–'+hhmm(s.until)+' · '+rub(s.price)+'/ч',amount:Math.round(s.price*(s.until-s.from)/60)}))
  if(people>r.included&&r.extraGuest)lines.push({name:'Доп. гости × '+(people-r.included),amount:r.extraGuest*(people-r.included)})
  for(const e of c.extras)if(extras[e.id])lines.push({name:e.title+(extras[e.id]>1?' × '+extras[e.id]:''),amount:e.price*extras[e.id]})
  const subtotal=lines.reduce((s,l)=>s+l.amount,0)
  const applied=promo?activePromo(c,promo):null
  let discount=0
  if(applied){
    discount=Math.min(subtotal-1,Math.round(subtotal*applied.percent/100))
    if(discount>0)lines.push({name:`Промокод ${applied.code} (−${applied.percent}%)`,amount:-discount,discount:true})
  }
  const afterPromo=lines.reduce((s,l)=>s+l.amount,0)
  const loy=normalizeLoyalty(c?.loyalty)
  const reqPts=Math.max(0,Math.round(Number(pointsUsed)||0))
  let usedPts=0
  if(loy.enabled&&reqPts>0&&afterPromo>1){
    const cap=Math.min(Math.floor(afterPromo*loy.maxRedeemPercent/100),afterPromo-1)
    usedPts=Math.min(reqPts,cap)
    if(usedPts>0)lines.push({name:`Списание баллов (${usedPts})`,amount:-usedPts,discount:true})
  }
  const total=lines.reduce((s,l)=>s+l.amount,0)
  const out={lines,total}
  if(applied){out.promo=applied.code;out.discount=discount}
  if(usedPts>0)out.pointsUsed=usedPts
  return out
}
export function slots(c,busy,choice,now,opts={}){
  const {earliest,day,minutes}=prepare(c,choice,now,opts)
  const cleanAfter=opts.noCleanAfter?0:c.clean
  const out=[], events=busy.filter(e=>e.room===choice.room&&e.from<day+DAY+cleanAfter&&e.to>day)
  for(let start=Math.max(c.open*60,Math.ceil(earliest/STEP)*STEP);start+minutes<=c.close*60;start+=STEP){
    const from=day+start
    if(!events.some(e=>within(from,from+minutes+cleanAfter,e.from,e.to)))out.push(start)
  }
  return out
}
export function verify(c,busy,choice,now,opts={}){
  const p=prepare(c,choice,now,opts)
  ensure(integer(choice.start,0,DAY-1)&&choice.start%STEP===0,'Выберите время начала')
  ensure(slots(c,busy,choice,now,opts).includes(choice.start),'Это время уже занято или до начала осталось слишком мало времени. Выберите другое окно.',409)
  const rawPromo=typeof choice.promo==='string'?choice.promo.trim():''
  if(rawPromo)ensure(Boolean(activePromo(c,rawPromo)),'Промокод не найден или отключён')
  const reqPts=choice.pointsUsed!==undefined?Math.round(Number(choice.pointsUsed)):0
  ensure(Number.isFinite(reqPts)&&reqPts>=0&&reqPts<=1000000,'Проверьте количество баллов')
  if(reqPts>0)ensure(normalizeLoyalty(c?.loyalty).enabled,'Бонусная программа сейчас отключена')
  const billing=quote(c,{...choice,promo:rawPromo,pointsUsed:reqPts})
  const from=p.day+choice.start, end=from+p.minutes
  const cleanAfter=opts.noCleanAfter?0:c.clean
  return {room:p.r.id,roomName:p.r.name,date:choice.date,start:choice.start,duration:choice.duration,people:choice.people,extras:p.extras,from,end,to:end+cleanAfter,...billing}
}
export function choices(c,busy,query,now,opts={}){
  const found=[]
  for(const r of c.rooms){
    if(!r.enabled||(query.room&&query.room!==r.id))continue
    try{
      const select={...query,room:r.id,duration:query.duration||minimum(c,r,query.date)}
      for(const start of slots(c,busy,select,now,opts)){
        if(start<(query.after??0)||start>(query.before??DAY))continue
        const pick={room:r.id,date:select.date,start,people:select.people,duration:select.duration,extras:select.extras||{}}
        const total=quote(c,pick).total
        if(query.budget&&total>query.budget)continue
        found.push({...pick,total})
      }
    }catch(error){if(!(error instanceof RuleError))throw error}
  }
  return found.sort((a,b)=>a.start-b.start||a.total-b.total)
}

export function buildIcs(c,x,demo=false){
  const safe=v=>String(v??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
  const dt=t=>{
    const m=((t%DAY)+DAY)%DAY
    const hh=String(Math.floor(m/60)).padStart(2,'0'), mm=String(m%60).padStart(2,'0')
    return dateOf(t).replaceAll('-','')+'T'+hh+mm+'00'
  }
  const stampNow=new Date().toISOString().replaceAll('-','').replaceAll(':','').replace(/\.\d{3}/,'')
  const title=(demo?'Демо · ':'')+c.name+' · '+x.roomName
  const desc=`Бронь № ${x.id}\nГости: ${guests(x.people)} · ${hours(x.duration)}\nИтого: ${rub(x.total)}`
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hvoya//Banya//RU','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT','UID:'+x.id+'@hvoya.local','DTSTAMP:'+stampNow,
    'DTSTART;TZID='+c.timezone+':'+dt(x.from),'DTEND;TZID='+c.timezone+':'+dt(x.end),
    'SUMMARY:'+safe(title),'LOCATION:'+safe(c.address),'DESCRIPTION:'+safe(desc),'STATUS:CONFIRMED',
    'BEGIN:VALARM','TRIGGER:-PT60M','ACTION:DISPLAY','DESCRIPTION:'+safe('Напоминание: '+title),'END:VALARM',
    'END:VEVENT','END:VCALENDAR',''
  ].join('\r\n')
}

export function buildIcsMulti(c,list,demo=false){
  const items=(Array.isArray(list)?list:[list]).filter(Boolean)
  if(!items.length)return ''
  if(items.length===1)return buildIcs(c,items[0],demo)
  const safe=v=>String(v??'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&')
  const dt=t=>{
    const m=((t%DAY)+DAY)%DAY
    const hh=String(Math.floor(m/60)).padStart(2,'0'), mm=String(m%60).padStart(2,'0')
    return dateOf(t).replaceAll('-','')+'T'+hh+mm+'00'
  }
  const stampNow=new Date().toISOString().replaceAll('-','').replaceAll(':','').replace(/\.\d{3}/,'')
  const events=items.flatMap((x,idx)=>{
    const title=(demo?'Демо · ':'')+c.name+' · '+x.roomName+(items.length>1?` (сеанс ${idx+1})`:'')
    const desc=`Бронь № ${x.id}\nГости: ${guests(x.people)} · ${hours(x.duration)}\nИтого: ${rub(x.total)}`
    return [
      'BEGIN:VEVENT','UID:'+x.id+'@hvoya.local','DTSTAMP:'+stampNow,
      'DTSTART;TZID='+c.timezone+':'+dt(x.from),'DTEND;TZID='+c.timezone+':'+dt(x.end),
      'SUMMARY:'+safe(title),'LOCATION:'+safe(c.address),'DESCRIPTION:'+safe(desc),'STATUS:CONFIRMED',
      'BEGIN:VALARM','TRIGGER:-PT60M','ACTION:DISPLAY','DESCRIPTION:'+safe('Напоминание: '+title),'END:VALARM',
      'END:VEVENT'
    ]
  })
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Hvoya//Banya//RU','CALSCALE:GREGORIAN',...events,'END:VCALENDAR',''].join('\r\n')
}

export function localToUtcMs(localMin,zone){
  let ms=localMin*60000
  for(let step=0;step<2;step++){
    const diff=localNow(zone,ms)-localMin
    if(!diff)break
    ms-=diff*60000
  }
  return ms
}
export const utcStamp=ms=>new Date(ms).toISOString().replaceAll('-','').replaceAll(':','').replace(/\.\d{3}/,'')
export function androidCalendarIntent(c,x,demo=false){
  const startMs=localToUtcMs(x.from,c.timezone), endMs=localToUtcMs(x.end,c.timezone)
  const title=(demo?'Демо · ':'')+c.name+' · '+x.roomName
  const desc=`Бронь № ${x.id}\nГости: ${guests(x.people)} · ${hours(x.duration)}\nИтого: ${rub(x.total)}`
  const enc=v=>encodeURIComponent(String(v??''))
  return `intent:#Intent;action=android.intent.action.INSERT;type=vnd.android.cursor.item/event;S.title=${enc(title)};S.eventLocation=${enc(c.address||'')};S.description=${enc(desc)};l.beginTime=${startMs};l.endTime=${endMs};end`
}
export function googleCalendarUrl(c,x,demo=false){
  const startMs=localToUtcMs(x.from,c.timezone), endMs=localToUtcMs(x.end,c.timezone)
  const title=(demo?'Демо · ':'')+c.name+' · '+x.roomName
  const desc=`Бронь № ${x.id}\nГости: ${guests(x.people)} · ${hours(x.duration)}\nИтого: ${rub(x.total)}`
  const sp=new URLSearchParams({action:'TEMPLATE',text:title,dates:utcStamp(startMs)+'/'+utcStamp(endMs),location:c.address||'',details:desc})
  return 'https://calendar.google.com/calendar/render?'+sp.toString()
}
export function encodeCalPayload(c,list,demo=false){
  const items=(Array.isArray(list)?list:[list]).filter(Boolean).slice(0,20).map(x=>({
    id:String(x.id||'').slice(0,24),
    date:String(x.date||'').slice(0,10),
    roomName:String(x.roomName||'').slice(0,40),
    from:Math.round(Number(x.from)||0),
    end:Math.round(Number(x.end)||0),
    people:Math.round(Number(x.people)||1),
    duration:Math.round(Number(x.duration)||1),
    total:Math.round(Number(x.total)||0)
  }))
  const obj={n:String(c.name||'Хвоя').slice(0,40),a:String(c.address||'').slice(0,150),tz:zones.includes(c.timezone)?c.timezone:'Europe/Moscow',d:demo?1:0,i:items}
  const bytes=new TextEncoder().encode(JSON.stringify(obj))
  let bin=''; for(const b of bytes)bin+=String.fromCharCode(b)
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
export function decodeCalPayload(token){
  if(!token||typeof token!=='string'||token.length>6000||!/^[A-Za-z0-9_-]+$/.test(token))return null
  try{
    const norm=token.replace(/-/g,'+').replace(/_/g,'/')
    const pad=norm.length%4?'='.repeat(4-(norm.length%4)):''
    const bin=atob(norm+pad)
    const bytes=new Uint8Array(bin.length)
    for(let k=0;k<bin.length;k++)bytes[k]=bin.charCodeAt(k)
    const raw=JSON.parse(new TextDecoder().decode(bytes))
    if(!raw||!Array.isArray(raw.i)||!raw.i.length)return null
    const tz=zones.includes(raw.tz)?raw.tz:'Europe/Moscow'
    const c={name:String(raw.n||'Хвоя').slice(0,40),address:String(raw.a||'').slice(0,150),timezone:tz}
    const items=raw.i.slice(0,20).filter(x=>Number.isFinite(x?.from)&&Number.isFinite(x?.end)&&x.end>x.from).map(x=>({
      id:String(x.id||'HVOYA').slice(0,24),
      date:String(x.date||dateOf(x.from)).slice(0,10),
      roomName:String(x.roomName||'Баня').slice(0,40),
      from:Math.round(Number(x.from)),
      end:Math.round(Number(x.end)),
      people:Math.max(1,Math.round(Number(x.people)||2)),
      duration:Math.max(1,Math.round(Number(x.duration)||1)),
      total:Math.max(0,Math.round(Number(x.total)||0))
    }))
    if(!items.length)return null
    return {config:c,items,demo:Boolean(raw.d)}
  }catch{return null}
}

export function parseCoords(raw){
  if(Array.isArray(raw)&&raw.length===2){
    const a=Number(raw[0]), b=Number(raw[1])
    if(Number.isFinite(a)&&Number.isFinite(b)&&a>=-90&&a<=90&&b>=-180&&b<=180)return [Math.round(a*1e6)/1e6,Math.round(b*1e6)/1e6]
  }
  const s=String(raw??'').trim()
  if(!s)return null
  const ll=s.match(/(?:ll|pt)=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i)
  if(ll){
    const lon=Number(ll[1]), lat=Number(ll[2])
    if(Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180)return [Math.round(lat*1e6)/1e6,Math.round(lon*1e6)/1e6]
  }
  const pair=s.match(/(-?\d{1,2}\.\d{3,8})\s*[,;\s]+\s*(-?\d{1,3}\.\d{3,8})/)
  if(pair){
    const lat=Number(pair[1]), lon=Number(pair[2])
    if(Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=-90&&lat<=90&&lon>=-180&&lon<=180)return [Math.round(lat*1e6)/1e6,Math.round(lon*1e6)/1e6]
  }
  return null
}
export function yandexMapLinks(c){
  const mapStr=String(c?.map||'').trim()
  const addr=String(c?.address||'').trim()
  const coords=parseCoords(c?.coords)||parseCoords(mapStr)
  const oidM=mapStr.match(/yandex\.(?:ru|com)\/maps\/(?:[^\s/?#]+\/)*?org\/(?:[^/?#\s"]+\/)?(\d{5,16})/i)
  const oid=oidM?oidM[1]:''
  const lat=coords?coords[0]:null, lon=coords?coords[1]:null
  let widgetUrl=''
  if(coords&&oid){
    widgetUrl=`https://yandex.ru/map-widget/v1/?ll=${lon}%2C${lat}&z=15&mode=poi&poi%5Bpoint%5D=${lon}%2C${lat}&poi%5Buri%5D=ymapsbm1%3A%2F%2Forg%3Foid%3D${oid}`
  }else if(coords){
    widgetUrl=`https://yandex.ru/map-widget/v1/?ll=${lon}%2C${lat}&z=15&pt=${lon}%2C${lat}%2Cpm2rdm&mode=whatshere&whatshere%5Bpoint%5D=${lon}%2C${lat}&whatshere%5Bzoom%5D=15`
  }else if(addr){
    widgetUrl=`https://yandex.ru/map-widget/v1/?mode=search&text=${encodeURIComponent(addr)}&z=14`
  }
  let routeUrl=''
  if(coords){
    routeUrl=`https://yandex.ru/maps/?rtext=~${lat}%2C${lon}&rtt=auto`
  }else if(addr){
    routeUrl=`https://yandex.ru/maps/?mode=routes&rtext=~${encodeURIComponent(addr)}&rtt=auto`
  }else if(mapStr){
    routeUrl=mapStr
  }
  let pointUrl=''
  if(mapStr&&/^https:\/\//i.test(mapStr)){
    pointUrl=mapStr
  }else if(coords){
    pointUrl=`https://yandex.ru/maps/?ll=${lon}%2C${lat}&z=16&pt=${lon}%2C${lat}%2Cpm2rdm`
  }else if(addr){
    pointUrl=`https://yandex.ru/maps/?text=${encodeURIComponent(addr)}`
  }
  return {hasCoords:Boolean(coords),lat,lon,oid,widgetUrl,routeUrl,pointUrl}
}

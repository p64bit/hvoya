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
export function quote(c,choice){
  const {room,date,start,people,duration,extras={},promo=''}=choice, r=roomOf(c,room)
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
  if(applied){
    const discount=Math.min(subtotal-1,Math.round(subtotal*applied.percent/100))
    if(discount>0)lines.push({name:`Промокод ${applied.code} (−${applied.percent}%)`,amount:-discount,discount:true})
    return {lines,total:lines.reduce((s,l)=>s+l.amount,0),promo:applied.code,discount}
  }
  return {lines,total:subtotal}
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
  const billing=quote(c,{...choice,promo:rawPromo})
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

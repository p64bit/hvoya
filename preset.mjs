// Instant personalization via ?p=<base64url>, Telegram startapp=<base64url>, or ?club=...
const enc=new TextEncoder(), dec=new TextDecoder()

function toB64Url(bytes){
  let bin=''
  for(const b of bytes)bin+=String.fromCharCode(b)
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function fromB64Url(str){
  const norm=String(str||'').replace(/-/g,'+').replace(/_/g,'/')
  const pad=norm.length%4?'='.repeat(4-(norm.length%4)):''
  const bin=atob(norm+pad)
  const out=new Uint8Array(bin.length)
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i)
  return out
}

export function encodePreset(obj){
  const clean={}
  const str=(k,max)=>{const v=String(obj?.[k]??'').trim();if(v)clean[k]=v.slice(0,max)}
  const num=(k,lo,hi)=>{const n=Math.round(Number(obj?.[k]));if(Number.isFinite(n)&&n>=lo&&n<=hi)clean[k]=n}
  str('n',40)
  str('h',65)
  str('a',140)
  str('ph',32)
  str('m',250)
  str('r1',30); num('p1',300,200000)
  str('r2',30); num('p2',300,200000)
  str('r3',30); num('p3',300,200000)
  num('ht',0,100000)
  str('pc',20); num('pp',1,50)
  const rtVal=Math.round(Number(obj?.rt)*10)/10;if(Number.isFinite(rtVal)&&rtVal>=1&&rtVal<=5)clean.rt=rtVal
  num('rc',0,100000)
  if(obj?.t===0||obj?.t===false)clean.t=0
  if(!Object.keys(clean).length)return ''
  return toB64Url(enc.encode(JSON.stringify(clean)))
}

export function decodePreset(token){
  if(!token||typeof token!=='string'||token.length>1200)return null
  if(!/^[A-Za-z0-9_-]+$/.test(token))return null
  try{
    const obj=JSON.parse(dec.decode(fromB64Url(token)))
    if(!obj||typeof obj!=='object'||Array.isArray(obj))return null
    return obj
  }catch{return null}
}

export function readPresetFromEnv(search=globalThis.location?.search||'',tgStartParam=''){
  const sp=new URLSearchParams(search)
  const token=sp.get('p')||sp.get('tgWebAppStartParam')||tgStartParam||''
  const decoded=decodePreset(token)
  if(decoded)return {token,data:decoded}
  const club=sp.get('club')||sp.get('name')
  if(!club)return {token:'',data:null}
  const obj={
    n:club,
    h:sp.get('headline')||'',
    a:sp.get('address')||sp.get('city')||'',
    ph:sp.get('phone')||'',
    m:sp.get('map')||'',
    r1:sp.get('r1')||'', p1:sp.get('p1'),
    r2:sp.get('r2')||'', p2:sp.get('p2'),
    r3:sp.get('r3')||'', p3:sp.get('p3'),
    ht:sp.get('hot'),
    pc:sp.get('promo')||'', pp:sp.get('disc'),
    rt:sp.get('rating'), rc:sp.get('reviews'),
    t:sp.get('tour')==='0'?0:1
  }
  const encTok=encodePreset(obj)
  return {token:encTok,data:decodePreset(encTok)}
}

export function applyPreset(baseConfig,preset){
  const c=structuredClone(baseConfig)
  if(!preset)return c
  if(preset.n)c.name=String(preset.n).trim().slice(0,40)
  if(preset.h)c.headline=String(preset.h).trim().slice(0,65)
  if(preset.a)c.address=String(preset.a).trim().slice(0,150)
  if(preset.ph){
    let d=String(preset.ph).replace(/[()\s+-]/g,'')
    if(/^\d{10}$/.test(d))d='7'+d
    if(/^8\d{10}$/.test(d))d='7'+d.slice(1)
    if(/^7\d{10}$/.test(d))c.phone='+'+d
  }
  if(preset.m&&/^https:\/\//i.test(preset.m))c.map=String(preset.m).slice(0,550)
  if(preset.n){
    c.locationNote=`Персональное демо для «${c.name}». Тарифы, фото и график настраиваются в кабинете владельца.`
  }
  const roomUpdates=[[0,preset.r1,preset.p1],[1,preset.r2,preset.p2],[2,preset.r3,preset.p3]]
  for(const [idx,rName,basePrice] of roomUpdates){
    const r=c.rooms[idx]
    if(!r)continue
    if(rName)r.name=String(rName).trim().slice(0,35)
    const p=Math.round(Number(basePrice))
    if(Number.isFinite(p)&&p>=300&&p<=200000){
      r.weekday=p
      r.eveningRate=Math.round(p*1.15/50)*50
      r.weekend=Math.round(p*1.3/50)*50
    }
  }
  if(preset.ht!==undefined){
    const ht=Math.round(Number(preset.ht))
    const hotExtra=c.extras.find(e=>e.id==='hot')
    if(hotExtra&&Number.isFinite(ht)&&ht>=0&&ht<=100000)hotExtra.price=ht
  }
  if(preset.pc){
    const code=String(preset.pc).trim().toUpperCase().replace(/[^A-ZА-ЯЁ0-9_-]/g,'').slice(0,20)
    const pct=Math.max(1,Math.min(50,Math.round(Number(preset.pp||10))||10))
    if(code.length>=2)c.promo={enabled:true,code,percent:pct,label:`Скидка ${pct}% на первый визит`}
  }
  if(preset.rt!==undefined||preset.rc!==undefined){
    const rtVal=Math.round(Number(preset.rt)*10)/10
    const rcVal=Math.round(Number(preset.rc))
    c.reviews={
      ...(c.reviews||{enabled:true,rating:4.9,count:84,source:'Яндекс Карты и 2ГИС',items:[]}),
      enabled:true,
      ...(Number.isFinite(rtVal)&&rtVal>=1&&rtVal<=5?{rating:rtVal}:{}),
      ...(Number.isFinite(rcVal)&&rcVal>=0&&rcVal<=100000?{count:rcVal}:{})
    }
  }
  if(preset.t===0&&c.rooms[0])c.rooms[0].tour=false
  return c
}

export function presetHash(token){
  if(!token)return 'default'
  let h=2166136261
  for(let i=0;i<token.length;i++){h^=token.charCodeAt(i);h=Math.imul(h,16777619)}
  return 'p-'+(h>>>0).toString(36)
}

import {icon} from './icons.mjs'
import {dayOf,plusDay,dateLabel,dateOf,weekDay,rub,hhmm,guests,hours} from './domain.mjs'
export const rootPath=new URL('./',import.meta.url).pathname
export const urlOf=p=>rootPath+String(p).replace(/^\/+/,'')
export function pageHref(p=''){
  const base=p?urlOf(p):rootPath
  const sp=new URLSearchParams(globalThis.location?.search||'')
  const slug=globalThis.__HVOYA_CLUB_SLUG__||sp.get('c')||''
  if(slug)return base+'?c='+encodeURIComponent(slug)
  const tok=globalThis.__HVOYA_PRESET_TOKEN__||sp.get('p')||''
  return tok?base+'?p='+encodeURIComponent(tok):base
}
export function mediaUrl(slot,ver,original=false){
  const s=String(slot||'')
  if(!original&&globalThis.__HVOYA_PHOTO__){
    const custom=globalThis.__HVOYA_PHOTO__(s)
    if(custom)return custom
  }
  if(/^(?:data:|https?:\/\/|\/)/i.test(s))return s
  if(s.startsWith('./')){
    const q=ver&&!s.includes('?')?'?v='+ver:''
    return urlOf(s.slice(2))+q
  }
  const q=original?'?original=1':(ver?'?v='+ver:'')
  return urlOf('assets/'+s+'.webp')+q
}
export const $=(s,el=document)=>el.querySelector(s)
export const $$=(s,el=document)=>[...el.querySelectorAll(s)]
export function esc(s){return String(s??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])}
export const button=(act,html,css='',attr='')=>`<button type="button" class="${css}" data-act="${act}" ${attr}>${html}</button>`
export const iconBtn=(act,name,title,css='',attr='')=>button(act,icon(name,21),'round '+css,`aria-label="${esc(title)}" title="${esc(title)}" ${attr}`)
export function brand(c,{act='',href=pageHref(),label=''}={}){const aria=esc(label||`${c.name} · На главную`),mark=c?.logo?`<img class="brandLogo" src="${esc(mediaUrl(c.logo))}" width="32" height="32" alt="">`:icon('brand',40),inner=`${mark}<span>${esc(c.name)}</span>`;return act?`<button type="button" class="brand" data-act="${esc(act)}" aria-label="${aria}">${inner}</button>`:`<a class="brand" href="${href}" aria-label="${aria}">${inner}</a>`}
export const money=n=>rub(n)
export const when=(date,today)=>date===today?'Сегодня':date===plusDay(today,1)?'Завтра':dateLabel(date,{weekday:'short'})
export const shortDate=d=>dateLabel(d,{day:'numeric',month:'short'}).replace(/\.$/,'')
export const prettyPhone=s=>s?.replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/,'+7 ($1) $2-$3-$4')||''
export const escapeSelector=s=>CSS.escape(String(s))
export async function api(route,body){
  if(globalThis.__HVOYA_API__)return globalThis.__HVOYA_API__(route,body)
  let res,data
  try{
    res=await fetch(urlOf('api/'+route),{cache:'no-store',signal:AbortSignal.timeout(12000),...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})})
    data=await res.json()
  }catch{throw new Error('Нет связи с приложением. Проверьте подключение и повторите.')}
  if(!res.ok){const e=new Error(data?.error||'Не удалось выполнить действие');e.status=res.status;throw e}
  return data
}
let timer,lastFocus,cleanup,dialogHook
export function setDialogHook(fn){dialogHook=fn}
export function toast(message){const t=$('#toast');clearTimeout(timer);t.textContent=message;t.classList.add('visible');timer=setTimeout(()=>t.classList.remove('visible'),3800)}
export const dlg=$('#dialog')
export function show(html,cls='',exit){
  if(!dlg.open)lastFocus=document.activeElement
  if(cleanup)cleanup()
  cleanup=exit
  dlg.className=cls
  dlg.innerHTML=html
  if(!dlg.open)dlg.showModal()
  dialogHook?.(true)
  dlg.scrollTop=0
  const head=$('#modal-title',dlg)
  if(head){head.tabIndex=-1;head.focus({preventScroll:true})}
}
export function close(){
  if(!dlg.open)return
  if(cleanup)cleanup()
  cleanup=null
  dlg.close()
  dlg.innerHTML=''
  dialogHook?.(false)
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true})
}
dlg?.addEventListener('cancel',e=>{e.preventDefault();const lb=$('.photoLightbox',dlg);if(lb){lb.remove();return}close()})
dlg?.addEventListener('click',e=>{
  if(e.target.closest('[data-act="close"]')){close();return}
  if(e.target!==dlg)return
  const b=dlg.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()
})
export const titleBar=(s,back='')=>`<div class="bar">${back?iconBtn(back,'back','Назад'):''}<h2 id="modal-title">${esc(s)}</h2>${iconBtn('close','close','Закрыть')}</div>`
export const stamp=(date,from,end)=>{const d=dayOf(date);return dateLabel(date)+' · '+hhmm(from-d)+'–'+hhmm(end-d)}
export function lineItems(rows,total){
  return `<div class="bill">${rows.map(l=>`<div class="${l.discount||l.amount<0?'discount':''}"><span>${esc(l.name)}</span><strong>${rub(l.amount)}</strong></div>`).join('')}<div class="sum"><span>Итого</span><strong>${rub(total)}</strong></div></div>`
}
export function stepper(id,n,min,max,label=''){
  return `<div class="stepper">${iconBtn('step','minus','Уменьшить '+label,'',`data-id="${id}" data-step="-1" ${n<=min?'disabled':''}`)}<span aria-live="polite">${n}</span>${iconBtn('step','plus','Увеличить '+label,'',`data-id="${id}" data-step="1" ${n>=max?'disabled':''}`)}</div>`
}
export const addMonth=(date,by)=>{
  const d=new Date(dayOf(date)*60000)
  d.setUTCMonth(d.getUTCMonth()+by,1)
  return d.toISOString().slice(0,10)
}
export function calendar(month,selected,low,high,closed=[],statusOf=null,markedOf=null){
  const first=month.slice(0,7)+'-01',before=weekDay(first),next=addMonth(first,1)
  const days=(dayOf(next)-dayOf(first))/1440
  const prefix=Array.from({length:before},()=>'<i></i>').join('')
  const grid=Array.from({length:days},(_,n)=>{
    const date=plusDay(first,n), disabled=date<low||date>high||closed.includes(weekDay(date))
    const st=!disabled&&typeof statusOf==='function'?statusOf(date):''
    const markH=!disabled&&typeof markedOf==='function'?markedOf(date):0
    const cls=[date===selected?'on':date===low?'today':'',st?'st-'+st:'',markH?'hasSel':''].filter(Boolean).join(' ')
    const dot=markH?`<em class="calHours">${markH}ч</em>`:(st?`<i class="calDot ${st}" aria-hidden="true"></i>`:'')
    const stText=(markH?`, выбрано ${hours(markH)}`:'')+(st==='free'?', свободно':st==='few'?', мало окон':st==='busy'?', нет свободных окон':'')
    return button('day',`<span>${n+1}</span>${dot}`,cls,`data-value="${date}" aria-label="${dateLabel(date)}${stText}" aria-pressed="${date===selected}" ${disabled?'disabled':''}`)
  }).join('')
  const legend=typeof statusOf==='function'?`<div class="calLegend" aria-label="Обозначения доступности"><span class="calLegendItem"><i class="calSample st-free" aria-hidden="true"><b>12</b><em class="calDot free"></em></i><span>Свободно</span></span><span class="calLegendItem"><i class="calSample st-few" aria-hidden="true"><b>18</b><em class="calDot few"></em></i><span>Мало окон</span></span><span class="calLegendItem"><i class="calSample st-busy" aria-hidden="true"><b>19</b><em class="calDot busy"></em></i><span>Занято</span></span></div>`:''
  return `<div class="cal"><div class="calH">${iconBtn('month','left','Предыдущий месяц','',`data-step="-1" ${first<=low?'disabled':''}`)}<strong>${dateLabel(first,{month:'long',year:'numeric'}).replace(' г.','')}</strong>${iconBtn('month','right','Следующий месяц','',`data-step="1" ${next>high?'disabled':''}`)}</div><div class="calG">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>'<span>'+d+'</span>').join('')}${prefix}${grid}</div>${legend}</div>`
}
export function receipt(x){
  return `<div class="receipt"><h3>${esc(x.roomName)}</h3><div>${icon('calendar',19)} ${stamp(x.date,x.from,x.end)}</div><div>${icon('guests',19)} ${guests(x.people)} · ${hours(x.duration)}</div></div>`
}
export const onAction=fn=>document.addEventListener('click',event=>{
  const btn=event.target.closest('[data-act]')
  if(!btn||btn.disabled||btn.dataset.act==='close')return
  const job=fn(btn.dataset.act,btn,event)
  job?.catch?.(e=>toast(e.message))
})
export function errorPage(e){
  $('#app').innerHTML=`<div class="boot"><img src="${urlOf('mark.svg')}" width="48" alt=""><h2>Расписание недоступно</h2><p>${esc(e.message)}</p><a class="solid" href="${esc(location.pathname)}">Проверить ещё раз</a></div>`
}
export function autofocusField(id){
  const el=document.getElementById(id)
  if(el)el.focus({preventScroll:true})
}
export function formError(form,msg){
  const cell=$('.error',form)
  if(!cell)return toast(msg)
  cell.textContent=msg
  cell.scrollIntoView({block:'nearest'})
}
export function changeLabel(btn,s){
  if(s){btn.dataset.prior=btn.innerHTML;btn.disabled=true;btn.textContent=s}
  else if(btn.dataset.prior){btn.innerHTML=btn.dataset.prior;btn.disabled=false;delete btn.dataset.prior}
}

function legacyCopy(str){
  try{
    const prev=document.activeElement
    const ta=document.createElement('textarea')
    ta.value=str
    ta.setAttribute('readonly','')
    ta.style.cssText='position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none'
    const host=dlg?.open?dlg:document.body
    host.appendChild(ta)
    ta.focus({preventScroll:true})
    ta.select()
    ta.setSelectionRange(0,str.length)
    const ok=Boolean(document.execCommand('copy'))
    ta.remove()
    if(prev?.isConnected&&prev!==document.body)prev.focus({preventScroll:true})
    return ok
  }catch{return false}
}
export async function copyText(text,okMsg='Скопировано',fallbackMsg=''){
  const str=String(text??'')
  if(!str)return false
  if(!globalThis.isSecureContext||!navigator.clipboard?.writeText){
    const ok=legacyCopy(str)
    toast(ok?okMsg:(fallbackMsg||str))
    return ok
  }
  let ok=false
  try{await navigator.clipboard.writeText(str);ok=true}catch{}
  if(!ok)ok=legacyCopy(str)
  toast(ok?okMsg:(fallbackMsg||str))
  return ok
}

import {$,esc,stamp,shortDate,urlOf,pageHref} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {decodeCalPayload,buildIcsMulti,androidCalendarIntent,googleCalendarUrl,hours,guests,rub} from './domain.mjs'
import {initTheme} from './tma.mjs'

initTheme()

const app=$('#calApp')
const ua=navigator.userAgent||''
const isIos=/iPad|iPhone|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const isAndroid=/Android/i.test(ua)
const token=(location.hash||'').replace(/^#/,'')||new URLSearchParams(location.search).get('d')||''
const parsed=decodeCalPayload(token)

function triggerIcsDownload(ics,id){
  const blob=new Blob([ics],{type:'text/calendar;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=`hvoya-${id||'visit'}.ics`
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}

if(!parsed){
  app.innerHTML=`<div class="calCard">
    <div class="calCardTop"><img src="${urlOf('mark.svg')}" width="34" height="34" alt=""><h1>Событие не найдено</h1></div>
    <p class="sub">Откройте раздел «Мои брони» в приложении и нажмите «В календарь» ещё раз.</p>
    <a class="solid wide" href="${pageHref()}">Вернуться к «Хвое»</a>
  </div>`
}else{
  const {config:c,items,demo}=parsed
  const ics=buildIcsMulti(c,items,demo)
  const isStaticDemo=location.hostname.endsWith('.github.io')||Boolean(globalThis.__HVOYA_API__)
  const iosCalHref=isStaticDemo?('data:text/calendar;charset=utf-8,'+encodeURIComponent(ics)):(urlOf('api/cal.ics')+'?d='+encodeURIComponent(token))
  const multi=items.length>1
  const first=items[0]
  const totalSum=items.reduce((s,x)=>s+x.total,0)
  const totalH=items.reduce((s,x)=>s+x.duration,0)
  const gUrl=googleCalendarUrl(c,first,demo)
  const androidUrl=androidCalendarIntent(c,first,demo)
  const platformTitle=isIos?'Календарь iPhone (Apple)':isAndroid?'Календарь телефона (Android)':'Добавить в календарь'

  const rowsHtml=items.map((x,idx)=>`<div>${i('calendar',18)} ${multi?`Сеанс ${idx+1}: `:''}${stamp(x.date,x.from,x.end)} (${hours(x.duration)})</div>`).join('')

  let actionsHtml=''
  if(isIos){
    actionsHtml=`
      <a class="solid wide" id="primaryCalBtn" href="${iosCalHref}" download="hvoya-${esc(first.id)}.ics">${i('calendar',18)} Открыть в Календаре iPhone</a>
      <a class="outline wide" href="${esc(gUrl)}" target="_blank" rel="noopener noreferrer">${i('ext',16)} Google Календарь</a>`
  }else if(isAndroid){
    const sessionBtns=multi
      ?items.map((x,idx)=>`<a class="solid wide calSessionBtn" href="${esc(androidCalendarIntent(c,x,demo))}"><span>${shortDate(x.date)} · ${hours(x.duration)}</span><span>В календарь ${i('ext',15)}</span></a>`).join('')
      :`<a class="solid wide" id="primaryCalBtn" href="${esc(androidUrl)}">${i('calendar',18)} Открыть в календаре телефона</a>`
    actionsHtml=`
      ${sessionBtns}
      <button type="button" class="outline wide" id="dlIcsBtn">${i('download',17)} ${multi?'Скачать все сеансы (.ics)':'Скачать файл .ics'}</button>
      <a class="light wide" href="${esc(gUrl)}" target="_blank" rel="noopener noreferrer">${i('ext',16)} Google Календарь</a>`
  }else{
    actionsHtml=`
      <button type="button" class="solid wide" id="dlIcsBtn">${i('download',17)} Скачать файл календаря (.ics)</button>
      <a class="outline wide" href="${esc(gUrl)}" target="_blank" rel="noopener noreferrer">${i('ext',16)} Открыть в Google Календаре</a>`
  }

  app.innerHTML=`<div class="calCard">
    <div class="calCardTop"><img src="${urlOf('mark.svg')}" width="34" height="34" alt=""><div><h1>${esc(platformTitle)}</h1><span class="dim">${esc(c.name)}</span></div></div>
    <div class="receipt">
      <h3>${esc(first.roomName)}</h3>
      ${rowsHtml}
      <div>${i('guests',18)} ${guests(first.people)} · ${hours(totalH)} · ${rub(totalSum)}</div>
    </div>
    <div class="calActs">${actionsHtml}</div>
    <p class="dim">${isIos?'Если Календарь не открылся автоматически, нажмите кнопку выше. iPhone предложит сохранить событие.':isAndroid?'Откроется ваш стандартный календарь (Xiaomi, Samsung, Google и др.) с уже заполненными датой, временем и адресом.':'Файл .ics откроется в вашем системном календаре (Apple Calendar, Outlook, Google).'}</p>
    <div class="calFoot"><span class="dim">№ ${esc(items.map(x=>x.id).join(', '))}</span><a class="textLink" href="${pageHref()}">К приложению</a></div>
  </div>`

  const dlBtn=$('#dlIcsBtn')
  if(dlBtn)dlBtn.onclick=()=>triggerIcsDownload(ics,first.id)

  if(!new URLSearchParams(location.search).has('noauto')){
    if(isIos){
      setTimeout(()=>{try{location.href=iosCalHref}catch{}},180)
    }else if(isAndroid&&!multi){
      setTimeout(()=>{try{location.href=androidUrl}catch{}},180)
    }
  }
}

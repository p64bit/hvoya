import {$,$$,esc,toast,copyText as uiCopyText,show,titleBar,dlg} from './ui.mjs'
import {qrSvg} from './qr.mjs'
import {encodePreset} from './preset.mjs'
import {initTma,haptic,currentTheme,toggleTheme,onThemeChange} from './tma.mjs'
import {icon} from './icons.mjs'

initTma()
const tBtn=$('#themeToggle')
function syncThemeBtn(){
  if(!tBtn)return
  const dark=currentTheme()==='dark'
  tBtn.innerHTML=icon(dark?'sun':'moon',20)
  tBtn.setAttribute('aria-label',dark?'Светлая тема':'Тёмная тема')
}
function syncPreviewTheme(theme=currentTheme()){
  try{$('#livePreview')?.contentWindow?.postMessage({type:'hvoya-theme',theme},location.origin)}catch{}
}
onThemeChange(next=>{syncThemeBtn();syncPreviewTheme(next)})
$('#livePreview')?.addEventListener('load',()=>syncPreviewTheme())
if(tBtn){
  syncThemeBtn()
  tBtn.onclick=()=>{const next=toggleTheme();toast(next==='dark'?'Включена тёмная тема':'Включена светлая тема')}
}

const form=$('#builderForm')
const BOT='hvoya_banya_bot'
const PUBLIC_WEB='https://p64bit.github.io/hvoya/'
const TG_ROOT='https://t.me/'

const SAMPLES={
  kedr:{n:'Бани «Кедр»',h:'Бани на дровах с чаном',a:'Казань, ул. Лесная, 14',ph:'+7 (917) 000-00-00',ht:3500,m:'',r1:'Сруб с чаном',p1:2800,r2:'Семейная',p2:2000,r3:'Большая',p3:3600,pc:'KEDR10',pp:10,rt:4.9,rc:124,tour:true},
  les:{n:'Банька у леса',h:'Тихие срубы с горячей купелью',a:'Екатеринбург, Чусовской тракт, 7 км',ph:'+7 (922) 000-00-00',ht:4000,m:'',r1:'Панорамная',p1:3200,r2:'Берёзовая',p2:2200,r3:'Усадьба',p3:4500,pc:'LES15',pp:15,rt:4.8,rc:96,tour:true},
  hutor:{n:'Хутор Пар',h:'Сибирская парная и чан на травах',a:'Новосибирск, Заельцовский бор, 3',ph:'+7 (913) 000-00-00',ht:3000,m:'',r1:'Кедровый зал',p1:2600,r2:'Охотничья',p2:2100,r3:'Большой сруб',p3:3800,pc:'PAR10',pp:10,rt:5.0,rc:62,tour:true}
}

const BATCH_SAMPLE=[
  'Бани «Кедр» ; Казань, ул. Лесная, 14 ; +7 917 000-00-01 ; 2800 ; 3500',
  'Банька у леса ; Екатеринбург, Чусовской тракт, 7 км ; +7 922 000-00-02 ; 3200 ; 4000',
  'Хутор Пар ; Новосибирск, Заельцовский бор, 3 ; +7 913 000-00-03 ; 2600 ; 3000',
  'Сосновый берег ; Нижний Новгород, Гребной канал, 12 ; +7 910 000-00-04 ; 3000 ; 3500',
  'Таёжный сруб ; Самара, 9-я просека, 44 ; +7 927 000-00-05 ; 2400 ; 3000'
].join('\n')

function currentWebBase(){
  if(location.origin==='https://p64bit.github.io')return new URL('./',location.href).href
  return location.hostname==='127.0.0.1'||location.hostname==='localhost'?new URL('./',location.href).href:PUBLIC_WEB
}

function makePitch(club,tgLink,webLink){
  return `Добрый день! Нашёл «${club}» на картах · увидел, что сейчас записаться можно в основном через звонок или переписку.\n\nЯ собрал для вас рабочий пример мини-приложения под ваше название с онлайн-записью, калькулятором стоимости, умным помощником по расписанию и кабинетом владельца:\n• В Telegram: ${tgLink}\n• По обычной ссылке: ${webLink}\n\nГость сам видит свободные часы и цену до подтверждения, а вы управляете расписанием и тарифами с телефона без программиста. Если интересно, могу перенести на ваши реальные фото и прайс за 3 500 ₽ · посмотрите?`
}

function update(){
  const fd=new FormData(form)
  const payload={
    n:fd.get('n'),
    h:fd.get('h'),
    a:fd.get('a'),
    ph:fd.get('ph'),
    m:fd.get('m'),
    r1:fd.get('r1'), p1:fd.get('p1'),
    r2:fd.get('r2'), p2:fd.get('p2'),
    r3:fd.get('r3'), p3:fd.get('p3'),
    ht:fd.get('ht'),
    pc:fd.get('pc'), pp:fd.get('pp'),
    rt:fd.get('rt'), rc:fd.get('rc'),
    t:fd.has('tour')?1:0
  }
  const token=encodePreset(payload)
  const webBase=currentWebBase()
  const webLink=PUBLIC_WEB+(token?'?p='+token:'')
  const previewLink=webBase+(token?'?p='+token:'')
  const ownerLink=webBase+'owner'+(token?'?p='+token:'')
  const tgLink=TG_ROOT+BOT+'/app'+(token?'?startapp='+token:'')
  const club=String(fd.get('n')||'вашей бани').trim()

  $('#tgUrl').textContent=tgLink
  $('#tgLen').textContent=`${token.length} / 512`
  $('#tgWarn').hidden=token.length<=512
  $('#openTg').href=tgLink

  $('#webUrl').textContent=webLink
  $('#openWeb').href=previewLink
  $('#openOwner').href=ownerLink
  $('#pitchText').textContent=makePitch(club,tgLink,webLink)
  lastPreviewLinks={guest:previewLink,owner:ownerLink,club}
  refreshPreviewFrame(false)
}
let previewMode='guest', lastPreviewLinks={guest:'',owner:'',club:'Хвоя'}
let previewTimer=null, lastPreview=''
function refreshPreviewFrame(immediate=false){
  const url=previewMode==='owner'?lastPreviewLinks.owner:lastPreviewLinks.guest
  $('#previewTitle').textContent=(previewMode==='owner'?'Кабинет · ':'Telegram Mini App · ')+lastPreviewLinks.club
  schedulePreview(url,immediate)
}
function setPreviewMode(mode){
  previewMode=mode
  $('#pvGuest')?.classList.toggle('on',mode==='guest')
  $('#pvOwner')?.classList.toggle('on',mode==='owner')
  $('#pvGuest')?.setAttribute('aria-selected',String(mode==='guest'))
  $('#pvOwner')?.setAttribute('aria-selected',String(mode==='owner'))
  haptic('light')
  refreshPreviewFrame(true)
}
if($('#pvGuest'))$('#pvGuest').onclick=()=>setPreviewMode('guest')
if($('#pvOwner'))$('#pvOwner').onclick=()=>setPreviewMode('owner')
function schedulePreview(url,immediate=false){
  if(!url||url===lastPreview)return
  clearTimeout(previewTimer)
  previewTimer=setTimeout(()=>{
    const frame=$('#livePreview')
    if(frame&&url!==lastPreview){lastPreview=url;frame.src=url}
  },immediate||!lastPreview?10:420)
}

async function copyText(text,label){
  haptic('light')
  return uiCopyText(text,label,'Выделите и скопируйте текст вручную')
}

// Mode switching
function setMode(batch){
  $('#tabSingle').classList.toggle('on',!batch)
  $('#tabBatch').classList.toggle('on',batch)
  $('#tabSingle').setAttribute('aria-selected',String(!batch))
  $('#tabBatch').setAttribute('aria-selected',String(batch))
  $('#singlePane').hidden=batch
  $('#batchPane').hidden=!batch
}
$('#tabSingle').onclick=()=>setMode(false)
$('#tabBatch').onclick=()=>setMode(true)

// Batch parser & generator (debounced + progressive DOM rendering for 100-500+ rows)
const BATCH_PAGE=30
let batchRows=[], batchVisible=BATCH_PAGE, batchTimer=null
const cleanCell=s=>String(s??'').replace(/^\uFEFF/,'').trim().replace(/^"(.*)"$/,'$1').replaceAll('""','"').trim()
function renderBatchList(){
  const slice=batchRows.slice(0,batchVisible)
  const rem=batchRows.length-slice.length
  $('#batchList').innerHTML=slice.map((r,idx)=>`<article class="batchItem ${r.dupReason?'isDup':''}">
    <div class="batchHead">
      <strong>${idx+1}. ${esc(r.n)}</strong>
      <div class="inline">${r.dupReason?`<span class="dupPill">Дубль ${r.dupReason}</span>`:''}<span class="${r.token.length<=512?'okPill':'badPill'}">TG ${r.token.length}/512</span></div>
    </div>
    <div class="dim">${esc([r.a,r.ph,r.p1?r.p1+' ₽/ч':''].filter(Boolean).join(' · '))}</div>
    <div class="btnRow">
      <button type="button" class="solid" data-bcopy="pitch" data-idx="${idx}">Копировать сообщение</button>
      <button type="button" class="light" data-bcopy="tg" data-idx="${idx}">TG-ссылка</button>
      <a class="outline" href="${esc(r.previewLink)}" target="_blank" rel="noopener">Открыть демо</a>
    </div>
  </article>`).join('')+(rem>0?`<button type="button" class="outline wide" data-bmore="1">Показать ещё ${Math.min(BATCH_PAGE,rem)} (осталось ${rem})</button>`:'')
}
function parseBatch(){
  clearTimeout(batchTimer)
  const lines=$('#batchInput').value.replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  const webBase=currentWebBase()
  const seenNames=new Set(), seenPhones=new Set()
  batchRows=[]
  batchVisible=BATCH_PAGE
  let dupCount=0
  for(const line of lines){
    const parts=line.includes('\t')?line.split('\t'):line.split(';')
    const n=cleanCell(parts[0])
    if(!n||/^название$/i.test(n))continue
    const a=cleanCell(parts[1])
    const ph=cleanCell(parts[2])
    const p1=Math.round(Number(cleanCell(parts[3]).replace(/[^\d]/g,'')))||undefined
    const ht=Math.round(Number(cleanCell(parts[4]).replace(/[^\d]/g,'')))||undefined
    const normName=n.toLowerCase().replace(/[^a-zа-яё0-9]/gi,'')
    const normPhone=ph.replace(/\D/g,'').slice(-10)
    const dupReason=(normName&&seenNames.has(normName))?'по названию':(normPhone.length===10&&seenPhones.has(normPhone))?'по телефону':''
    if(dupReason)dupCount++
    if(normName)seenNames.add(normName)
    if(normPhone.length===10)seenPhones.add(normPhone)
    const payload={n,a,ph,p1,p2:p1?Math.max(500,Math.round(p1*0.8/100)*100):undefined,p3:p1?Math.round(p1*1.3/100)*100:undefined,ht}
    const token=encodePreset(payload)
    const tgLink=TG_ROOT+BOT+'/app?startapp='+token
    const webLink=PUBLIC_WEB+'?p='+token
    const previewLink=webBase+'?p='+token
    const pitch=makePitch(n,tgLink,webLink)
    batchRows.push({line,n,a,ph,p1,ht,token,tgLink,webLink,previewLink,pitch,dupReason})
  }
  const uniqueCount=batchRows.length-dupCount
  $('#downloadBatchCsv').disabled=uniqueCount===0
  const ddBtn=$('#dedupeBatch')
  if(ddBtn){ddBtn.hidden=dupCount===0;ddBtn.textContent=`Убрать дубли (${dupCount})`}
  $('#batchSummary').textContent=batchRows.length
    ?`Всего строк: ${batchRows.length} · Уникальных: ${uniqueCount}${dupCount?' · Дублей: '+dupCount:''}`
    :'Вставьте строки выше или нажмите «Загрузить пример (5 бань)».'
  renderBatchList()
}
function scheduleBatch(){
  clearTimeout(batchTimer)
  batchTimer=setTimeout(parseBatch,160)
}
if($('#dedupeBatch'))$('#dedupeBatch').onclick=()=>{
  const uniqueLines=batchRows.filter(r=>!r.dupReason).map(r=>r.line)
  const removed=batchRows.length-uniqueLines.length
  $('#batchInput').value=uniqueLines.join('\n')
  parseBatch()
  toast('Удалено дублей: '+removed)
}

$('#batchList').addEventListener('click',e=>{
  if(e.target.closest('[data-bmore]')){
    batchVisible+=BATCH_PAGE
    renderBatchList()
    return
  }
  const btn=e.target.closest('[data-bcopy]')
  if(!btn)return
  const r=batchRows[+btn.dataset.idx]
  if(!r)return
  if(btn.dataset.bcopy==='pitch')copyText(r.pitch,'Сообщение для «'+r.n+'» скопировано')
  else copyText(r.tgLink,'TG-ссылка для «'+r.n+'» скопирована')
})

$('#loadBatchSample').onclick=()=>{
  $('#batchInput').value=BATCH_SAMPLE
  parseBatch()
  toast('Загружены 5 примеров бань')
}
$('#batchInput').addEventListener('input',scheduleBatch)
$('#downloadBatchCsv').onclick=()=>{
  if(!batchRows.length)return
  const escCsv=v=>'"'+String(v??'').replaceAll('"','""')+'"'
  const lines=[['Название','Адрес','Телефон','Тариф ₽/ч','Telegram Mini App','Веб-ссылка','Первое сообщение'].map(escCsv).join(';')]
  const uniqueRows=batchRows.filter(x=>!x.dupReason)
  for(const r of uniqueRows){
    lines.push([r.n,r.a,r.ph,r.p1||'',r.tgLink,r.webLink,r.pitch].map(escCsv).join(';'))
  }
  const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='hvoya-batch-demos.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  toast('CSV сохранён ('+uniqueRows.length+' клубов)')
}

for(const btn of $$('[data-sample]')){
  btn.onclick=()=>{
    const s=SAMPLES[btn.dataset.sample]
    if(!s)return
    haptic('light')
    for(const [k,v] of Object.entries(s)){
      const el=form.elements.namedItem(k)
      if(!el)continue
      if(el.type==='checkbox')el.checked=Boolean(v)
      else el.value=String(v)
    }
    update()
    toast('Подставлен пример: '+s.n)
  }
}

form.addEventListener('input',update)
form.addEventListener('change',update)
$('#copyTg').onclick=()=>copyText($('#tgUrl').textContent,'Telegram-ссылка скопирована')
$('#copyWeb').onclick=()=>copyText($('#webUrl').textContent,'Веб-ссылка скопирована')
$('#copyPitch').onclick=()=>copyText($('#pitchText').textContent,'Сообщение скопировано')
update()
parseBatch()

if($('#showBuilderQr'))$('#showBuilderQr').onclick=()=>{
  const url=$('#tgUrl').textContent
  const club=String(form.elements.namedItem('n')?.value||'клуба').trim()
  const svg=qrSvg(url,{fg:'#141518',bg:'#ffffff',margin:4})
  show(titleBar('QR-код · '+club)+`<div class="pad flow" style="text-align:center"><div style="background:#fff;padding:14px;border-radius:18px;width:min(240px,100%);margin:0 auto">${svg}</div><p class="sub">Наведите камеру телефона · откроется персональный Telegram Mini App для «${esc(club)}».</p></div>`,'smallDialog')
}

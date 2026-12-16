import {$,toast} from './ui.mjs'
import {encodePreset} from './preset.mjs'
import {initTma} from './tma.mjs'

initTma()
const form=$('#builderForm')
const BOT='hvoya_banya_bot'
const PUBLIC_WEB='https://p64bit.github.io/hvoya/'
const TG_ROOT='https://t.me/'

function currentWebBase(){
  if(location.origin==='https://p64bit.github.io')return new URL('./',location.href).href
  return location.hostname==='127.0.0.1'||location.hostname==='localhost'?new URL('./',location.href).href:PUBLIC_WEB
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

  const pitch=`Добрый день! Нашёл «${club}» на картах — увидел, что сейчас записаться можно в основном через звонок или переписку.\n\nЯ собрал для вас рабочий пример мини-приложения под ваше название с онлайн-записью, калькулятором стоимости, ИИ-помощником и кабинетом владельца:\n• В Telegram: ${tgLink}\n• По обычной ссылке: ${webLink}\n\nГость сам видит свободные часы и цену до подтверждения, а вы управляете расписанием и тарифами с телефона без программиста. Если интересно, могу перенести на ваши реальные фото и прайс за 3 500 ₽ — посмотрите?`
  $('#pitchText').textContent=pitch
}

async function copyText(text,label){
  try{await navigator.clipboard.writeText(text);toast(label)}
  catch{toast('Выделите и скопируйте текст вручную')}
}

form.addEventListener('input',update)
form.addEventListener('change',update)
$('#copyTg').onclick=()=>copyText($('#tgUrl').textContent,'Telegram-ссылка скопирована')
$('#copyWeb').onclick=()=>copyText($('#webUrl').textContent,'Веб-ссылка скопирована')
$('#copyPitch').onclick=()=>copyText($('#pitchText').textContent,'Сообщение скопировано')
update()

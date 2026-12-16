import {$,$$,toast} from './ui.mjs'
import {encodePreset} from './preset.mjs'
import {initTma,haptic} from './tma.mjs'

initTma()
const form=$('#builderForm')
const BOT='hvoya_banya_bot'
const PUBLIC_WEB='https://p64bit.github.io/hvoya/'
const TG_ROOT='https://t.me/'

const SAMPLES={
  kedr:{n:'Бани «Кедр»',h:'Бани на дровах с чаном',a:'Казань, ул. Лесная, 14',ph:'+7 (917) 000-00-00',ht:3500,m:'',r1:'Сруб с чаном',p1:2800,r2:'Семейная',p2:2000,r3:'Большая',p3:3600,tour:true},
  les:{n:'Банька у леса',h:'Тихие срубы с горячей купелью',a:'Екатеринбург, Чусовской тракт, 7 км',ph:'+7 (922) 000-00-00',ht:4000,m:'',r1:'Панорамная',p1:3200,r2:'Берёзовая',p2:2200,r3:'Усадьба',p3:4500,tour:true},
  hutor:{n:'Хутор Пар',h:'Сибирская парная и чан на травах',a:'Новосибирск, Заельцовский бор, 3',ph:'+7 (913) 000-00-00',ht:3000,m:'',r1:'Кедровый зал',p1:2600,r2:'Охотничья',p2:2100,r3:'Большой сруб',p3:3800,tour:true}
}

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
  haptic('light')
  try{await navigator.clipboard.writeText(text);toast(label)}
  catch{toast('Выделите и скопируйте текст вручную')}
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

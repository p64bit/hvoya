import {$,$$,esc,button as b,iconBtn,show,dlg,titleBar,urlOf} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {roomOf,rub} from './domain.mjs'
import {haptic} from './tma.mjs'

const closed=urlOf('assets/cabin-closed.webp'),open=urlOf('assets/cabin-open.webp')

export function openTour(ctx,book){
  const c=ctx.data().config,r=roomOf(c,'lake')
  if(!r?.enabled)return
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  let end=false,anim,points=[],playing=false,manual=reduce,disposed=false,selected='steam',dynamic=false
  const zones={
    steam:['Парная','Печь с камнями и два уровня полков. Из парной видно озеро.'],
    lounge:['Гостиная','Стол для чаепития, диван и место для отдыха между заходами.'],
    tub:['Чан',r.allowsHot?'Можно добавить при записи. '+rub(c.extras[0].price)+' за сеанс, подготовка от '+Math.max(c.lead,c.hotLead)+' мин.':'Сейчас недоступен для заказа.'],
    pier:['Пирс','С террасы можно спуститься к воде по лестнице.']
  }
  const names=Object.keys(zones)
  show(titleBar(r.name+' в 3D')+`<div class="tourContent">
    <div class="modelStage">
      <video playsinline muted preload="none" poster="${reduce?open:closed}" aria-label="3D-разрез бани от фасада к интерьеру"></video>
      <img class="manualCover" src="${reduce?open:closed}" alt="Баня на пирсе" hidden>
      <span class="tourState" id="tourState">Снаружи · 0%</span>
      <span class="tourHint" id="tourHint">Потяните по бане или выберите зону</span>
      <div class="pins" hidden>${names.map(pin=>`<button aria-label="На плане · ${zones[pin][0]}" data-pin="${pin}"><span></span></button>`).join('')}</div>
    </div>
    <div class="tourPad">
      <div class="transport"><button type="button" class="round" id="playModel" aria-label="Старт">${i('play',17)}</button><input id="modelTime" type="range" min="0" max="149" step="1" value="0" aria-label="Положение крыши"><button id="unfold" type="button" class="textLink">Внутри</button></div>
      <div class="zoneTabs">${names.map(pin=>`<button data-pin="${pin}">${zones[pin][0]}</button>`).join('')}</div>
      <p class="zoneNote" aria-live="polite"></p>
      <div class="tourActions">${b('tourSelect','Выбрать время '+i('arrow',18),'solid wide')}</div>
    </div>
  </div>`,'tour',()=>{
    disposed=true;cancelAnimationFrame(anim)
    const v=$('video',dlg)
    if(v){v.pause();v.removeAttribute('src');v.load()}
  })
  const v=$('video',dlg),still=$('.manualCover',dlg),cover=$('.pins',dlg),slider=$('#modelTime',dlg),play=$('#playModel',dlg),unfold=$('#unfold',dlg)
  const stage=$('.modelStage',dlg),hint=$('#tourHint',dlg),statePill=$('#tourState',dlg)

  function display(frame){
    const f=Math.max(0,Math.min(149,Math.round(frame)))
    slider.value=String(f)
    end=f>108
    unfold.textContent=end?'Снаружи':'Внутри'
    if(statePill){
      const pct=Math.round(f*100/149)
      statePill.textContent=(f<15?'Снаружи':f>115?'Внутри':'Разрез')+' · '+pct+'%'
    }
    play.setAttribute('aria-label',playing?'Пауза':f>146?'Повторить':'Воспроизвести')
    cover.hidden=!points[f]||playing
    if(!cover.hidden)for(const el of $$('button',cover)){
      const key=el.dataset.pin
      el.hidden=f<83&&['steam','lounge'].includes(key)
      const [x,y]=points[f][key]
      el.style.left=x*100+'%';el.style.top=y*100+'%'
    }
  }
  function choose(pin){
    selected=pin
    $$('[data-pin]',dlg).forEach(btn=>{btn.classList.toggle('on',btn.dataset.pin===selected);btn.setAttribute('aria-pressed',String(btn.dataset.pin===selected))})
    $('.zoneNote',dlg).textContent=zones[pin][1]
  }
  function staticFrame(last){
    manual=true;playing=false;cancelAnimationFrame(anim)
    v.pause();v.hidden=true;still.hidden=false;still.src=last?open:closed
    display(last?149:0)
    play.innerHTML=i('play',17)
  }
  function move(f){
    cancelAnimationFrame(anim);playing=false
    v.pause();play.innerHTML=i('play',17)
    if(!dynamic||manual){staticFrame(f>=75);return}
    v.currentTime=f/30
    display(f)
  }
  function tick(){
    if(!playing||disposed)return
    display(v.currentTime*30)
    anim=requestAnimationFrame(tick)
  }
  function start(){
    if(disposed)return
    manual=false
    if(!v.getAttribute('src'))v.src=urlOf('assets/cabin.mp4')
    if(v.ended||Number(slider.value)>146)v.currentTime=0
    v.muted=true
    v.play().then(()=>{if(disposed||manual)return;v.hidden=false;still.hidden=true;play.innerHTML=i('pause',17);playing=true;tick()}).catch(()=>{if(!disposed)staticFrame(true)})
  }
  v.addEventListener('waiting',()=>{if(statePill&&!disposed)statePill.textContent='Загружаем 3D…'})
  v.addEventListener('loadedmetadata',()=>dynamic=true)
  v.addEventListener('canplay',()=>{if(!disposed)display(Number(slider.value))})
  v.addEventListener('error',()=>{if(!disposed){staticFrame(true);play.hidden=true;slider.hidden=true}})
  v.addEventListener('ended',()=>{playing=false;play.innerHTML=i('refresh',17);display(149)})
  v.addEventListener('pause',()=>{if(!disposed&&playing){playing=false;play.innerHTML=i('play',17);display(v.currentTime*30)}})
  play.onclick=()=>{if(hint)hint.hidden=true;playing?move(Math.round(v.currentTime*30)):start()}
  unfold.onclick=()=>{if(hint)hint.hidden=true;move(end?0:149)}
  slider.oninput=()=>{if(hint)hint.hidden=true;move(Number(slider.value))}

  // Direct horizontal drag/swipe scrubbing across the 3D cabin
  let drag=null
  stage.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return
    drag={x:e.clientX,frame:Number(slider.value),moved:false}
    stage.setPointerCapture?.(e.pointerId)
  })
  stage.addEventListener('pointermove',e=>{
    if(!drag)return
    const dx=e.clientX-drag.x
    if(!drag.moved&&Math.abs(dx)<8)return
    drag.moved=true
    if(hint)hint.hidden=true
    const width=Math.max(160,stage.getBoundingClientRect().width)
    const next=Math.max(0,Math.min(149,Math.round(drag.frame+(dx/width)*149)))
    if(!v.getAttribute('src'))v.src=urlOf('assets/cabin.mp4')
    move(next)
  })
  const stopDrag=()=>{drag=null}
  stage.addEventListener('pointerup',stopDrag)
  stage.addEventListener('pointercancel',stopDrag)

  $$('[data-pin]',dlg).forEach(btn=>btn.onclick=()=>{haptic('light');if(hint)hint.hidden=true;choose(btn.dataset.pin);move(149)})
  $('[data-act="tourSelect"]',dlg).onclick=()=>book.start('lake').catch(e=>{if($('.zoneNote',dlg))$('.zoneNote',dlg).textContent=e.message})
  fetch(urlOf('assets/pins.json')).then(r=>r.json()).then(p=>{if(!disposed){points=p;display(Number(slider.value))}}).catch(()=>{})
  choose('steam')
  if(reduce)staticFrame(true);else start()
}

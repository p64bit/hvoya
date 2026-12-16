import {$,$$,esc,button as b,show,dlg,titleBar,urlOf} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {roomOf,rub} from './domain.mjs'
import {haptic} from './tma.mjs'

const TOTAL=150, LAST=TOTAL-1
const closed=()=>urlOf('assets/cabin-closed.webp')
const open=()=>urlOf('assets/cabin-open.webp')

export function openTour(ctx,book){
  const c=ctx.data().config, r=roomOf(c,'lake')
  if(!r?.enabled)return
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  let anim, playing=false, manual=reduce, disposed=false, dynamic=false, selected='front'

  const angles={
    front:['Чан и фасад',0,'Тёмный скандинавский брус, терраса из лиственницы и сибирский чан.'+(r.allowsHot?' Чан добавляется при записи (+'+rub(c.extras[0].price)+').':'')],
    window:['Парная',22,'Панорамное остекление парной с видом на озеро и тёплая внутренняя отделка.'],
    side:['Терраса',56,'Боковой ракурс на кровельный вынос, печную трубу и зону отдыха на настиле.'],
    back:['Круговой вид',106,'Архитектура сруба со стороны хвойного леса. Потяните экран, чтобы покрутить модель на 360°.']
  }
  const keys=Object.keys(angles)

  show(titleBar(r.name+' · 3D')+`<div class="tourContent">
    <div class="modelStage">
      <video playsinline muted loop preload="auto" poster="${closed()}" aria-label="Интерактивный 3D-облёт бани на 360 градусов"></video>
      <img class="manualCover" src="${closed()}" alt="3D-модель бани ${esc(r.name)}" hidden>
      <span class="tourState" id="tourState">360° · 0°</span>
      <span class="tourHint" id="tourHint">Потяните пальцем, чтобы покрутить баню</span>
    </div>
    <div class="tourPad">
      <div class="transport">
        <button type="button" class="round" id="playModel" aria-label="Вращать">${i('play',16)}</button>
        <input id="modelTime" type="range" min="0" max="${LAST}" step="1" value="0" aria-label="Угол обзора 3D-модели">
        <button id="resetAngle" type="button" class="textLink">0°</button>
      </div>
      <div class="zoneTabs">${keys.map(k=>`<button type="button" data-angle="${k}">${angles[k][0]}</button>`).join('')}</div>
      <p class="zoneNote" aria-live="polite"></p>
      <div class="tourActions">${b('tourSelect','Перейти к записи '+i('arrow',17),'solid wide')}</div>
    </div>
  </div>`,'tour',()=>{
    disposed=true;cancelAnimationFrame(anim)
    const v=$('video',dlg)
    if(v){v.pause();v.removeAttribute('src');v.load()}
  })

  const v=$('video',dlg), still=$('.manualCover',dlg), slider=$('#modelTime',dlg), play=$('#playModel',dlg), resetBtn=$('#resetAngle',dlg)
  const stage=$('.modelStage',dlg), hint=$('#tourHint',dlg), statePill=$('#tourState',dlg)

  function closestKey(f){
    let best=keys[0], dist=999
    for(const k of keys){
      const d=Math.min(Math.abs(f-angles[k][1]),TOTAL-Math.abs(f-angles[k][1]))
      if(d<dist){dist=d;best=k}
    }
    return best
  }

  function highlight(k){
    selected=k
    $$('[data-angle]',dlg).forEach(btn=>{
      const on=btn.dataset.angle===k
      btn.classList.toggle('on',on)
      btn.setAttribute('aria-pressed',String(on))
    })
    const note=$('.zoneNote',dlg)
    if(note)note.textContent=angles[k][2]
  }

  function display(frame){
    const f=((Math.round(frame)%TOTAL)+TOTAL)%TOTAL
    slider.value=String(f)
    const deg=Math.round(f*360/TOTAL)%360
    if(statePill)statePill.textContent=`360° · ${deg}°`
    play.setAttribute('aria-label',playing?'Пауза':'Вращать 3D')
    const k=closestKey(f)
    if(k!==selected)highlight(k)
  }

  function staticFrame(altView){
    manual=true;playing=false;cancelAnimationFrame(anim)
    v.pause();v.hidden=true;still.hidden=false;still.src=altView?open():closed()
    display(altView?22:0)
    play.innerHTML=i('play',16)
  }

  function move(f){
    const wrapped=((Math.round(f)%TOTAL)+TOTAL)%TOTAL
    cancelAnimationFrame(anim);playing=false
    v.pause();play.innerHTML=i('play',16)
    if(!dynamic||manual){staticFrame(wrapped>=12&&wrapped<=45);return}
    v.currentTime=wrapped/30
    display(wrapped)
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
    v.muted=true
    v.play().then(()=>{
      if(disposed||manual)return
      v.hidden=false;still.hidden=true
      play.innerHTML=i('pause',16)
      playing=true;tick()
    }).catch(()=>{if(!disposed)staticFrame(false)})
  }

  v.addEventListener('waiting',()=>{if(statePill&&!disposed)statePill.textContent='Загрузка 3D…'})
  v.addEventListener('loadedmetadata',()=>{dynamic=true})
  v.addEventListener('canplay',()=>{if(!disposed)display(Number(slider.value))})
  v.addEventListener('error',()=>{if(!disposed){staticFrame(false);play.hidden=true;slider.hidden=true}})
  v.addEventListener('pause',()=>{if(!disposed&&playing){playing=false;play.innerHTML=i('play',16);display(v.currentTime*30)}})

  play.onclick=()=>{if(hint)hint.hidden=true;playing?move(Math.round(v.currentTime*30)):start()}
  resetBtn.onclick=()=>{if(hint)hint.hidden=true;move(0)}
  slider.oninput=()=>{if(hint)hint.hidden=true;move(Number(slider.value))}

  // Smooth 360-degree wrap-around finger drag/swipe
  let drag=null
  stage.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return
    drag={x:e.clientX,frame:Number(slider.value),moved:false}
    stage.setPointerCapture?.(e.pointerId)
  })
  stage.addEventListener('pointermove',e=>{
    if(!drag)return
    const dx=e.clientX-drag.x
    if(!drag.moved&&Math.abs(dx)<6)return
    drag.moved=true
    if(hint)hint.hidden=true
    const width=Math.max(180,stage.getBoundingClientRect().width)
    const next=drag.frame+(dx/width)*TOTAL
    if(!v.getAttribute('src'))v.src=urlOf('assets/cabin.mp4')
    move(next)
  })
  const stopDrag=()=>{drag=null}
  stage.addEventListener('pointerup',stopDrag)
  stage.addEventListener('pointercancel',stopDrag)

  $$('[data-angle]',dlg).forEach(btn=>btn.onclick=()=>{
    haptic('light')
    if(hint)hint.hidden=true
    const k=btn.dataset.angle
    highlight(k)
    move(angles[k][1])
  })
  $('[data-act="tourSelect"]',dlg).onclick=()=>{
    haptic('light')
    dlg.close()
  }

  highlight('front')
  if(reduce)staticFrame(false);else start()
}

import {$,esc,button as b,iconBtn,api,toast,dlg,show,close,titleBar} from './ui.mjs'
import {icon as i} from './icons.mjs'
import {dateLabel,roomOf,rub,hhmm,hours} from './domain.mjs'
import {haptic} from './tma.mjs'

export function createChat(ctx,book){
  let history=[],previous={},pending=false,attempt=0
  const suggestions=['Завтра после 18 на четверых с чаном','Сколько стоит час?','Что входит в стоимость?','Как вас найти?']
  function messages(){
    const body=$('.chatHistory')
    if(!body)return
    const {config:c}=ctx.data()
    body.innerHTML=`<div class="reply introReply"><div class="botStamp">${i('mark',23)}</div><p>Помогу выбрать баню, найду свободное время и посчитаю стоимость. Когда хотите приехать и сколько вас будет?</p></div>
      ${history.map((h,k)=>h.user?`<p class="userText">${esc(h.text)}</p>`:`<div class="reply">
      <p>${esc(h.text)}</p>
      ${(h.picks||[]).map((p,j)=>{
        const exList=c.extras.filter(e=>p.extras?.[e.id]>0).map(e=>e.id==='hot'?'чан':esc(e.title)+(p.extras[e.id]>1?' × '+p.extras[e.id]:''))
        const exSuffix=exList.length?' · '+exList.join(' · '):''
        return b('chatPick',`<span><b>${esc(roomOf(c,p.room)?.name)} · ${hhmm(p.start)}</b><small>${dateLabel(p.date)} · ${hours(p.duration)} · ${p.people} чел.${exSuffix}</small></span><strong>${rub(p.total)}</strong>${i('right',16)}`,'slotLink',`data-k="${k}" data-j="${j}"`)
      }).join('')}
      ${h.action==='mine'?b('mine','Мои брони','textLink'):h.action==='contacts'?b('section','К контактам','textLink','data-value="contacts"'):''}
      ${h.retry?b('chatAsk',esc(h.retry),'textLink',`data-value="${esc(h.retry)}"`):''}</div>`).join('')}
      ${pending?'<p class="reply">Сверяюсь с расписанием…</p>':`<div class="suggestions">${history.length?b('chatClear','Начать заново','miniQ'):suggestions.map(v=>b('chatAsk',esc(v),'miniQ',`data-value="${esc(v)}"`)).join('')}</div>`}`
    body.scrollTop=body.scrollHeight
    $('.composer button').disabled=pending
  }
  async function ask(text){
    if(pending||!text.trim())return
    const turn=++attempt
    pending=true
    history.push({text,user:true})
    if($('#question'))$('#question').value=''
    messages()
    try{
      const answer=await api('assistant',{text,previous})
      if(turn!==attempt)return
      if(answer.query)previous=answer.query
      history.push(answer)
    }catch(error){history.push({text:error.message,retry:text})}
    finally{pending=false;messages()}
  }
  function open(initialPrompt=''){
    show(titleBar('Помощник по записи')+`<div class="chatHistory" aria-live="polite"></div><div class="chatBottom"><form class="composer"><input id="question" name="question" aria-label="Ваш вопрос" autocomplete="off" placeholder="Например, в субботу на двоих" required maxlength="500"><button class="round" type="submit" aria-label="Отправить">${i('send',20)}</button></form>
      <p class="dim">${ctx.data().ai?'Запрос обрабатывает ИИ. Не вводите личные данные.':'Контакты понадобятся только при подтверждении.'}</p></div>`,'chatDialog')
    messages()
    $('.composer').onsubmit=e=>{e.preventDefault();ask($('#question').value.trim())}
    if(initialPrompt){haptic('light');ask(initialPrompt)}
    else if(matchMedia('(min-width:800px)').matches)$('#question').focus()
  }
  function click(act,el){
    if(act==='chatAsk')return ask(el.dataset.value)
    if(act==='chatClear'){history=[];previous={};messages();return}
    if(act==='chatPick'){
      const p=history[+el.dataset.k]?.picks?.[+el.dataset.j]
      if(p)return book.start(p.room,{...p,extras:{...p.extras}},'assistant')
    }
  }
  return {open,click}
}

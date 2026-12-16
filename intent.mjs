// Small in-process Russian intent classifier. The model never reads reservation contacts.
const corpus={
  slots:['сниму парную на четверых вечером', 'хочу баню завтра после шести', 'будут ли окна в субботу', 'когда свободно', 'забронируйте на двоих', 'ищу время сегодня', 'хочется попариться в выходные', 'есть место на пятерых', 'получится на этой неделе', 'можно прийти днем', 'на пятницу с горячим чаном', 'покажи еще варианты', 'хочу баню с купелью', 'самая большая баня для компании', 'подбери недорого на вечер'],
  price:['цена на аренду', 'есть прайс', 'по чем час', 'сколько стоит на выходных', 'покажи тарифы', 'во сколько обойдется парная', 'что по ценам', 'сколько денег за час'],
  extras:['что можно заказать дополнительно','почем веник','есть веники','цена халата','сколько стоит чан','дополнительные услуги','что можно взять с собой'],
  place:['где находитесь','как вас найти','отправьте адрес','покажи на карте','телефон для связи','где вы','как проехать','как позвонить','связаться с администратором','контакты'],
  included:['что входит в стоимость','есть ли полотенца','тапочки будут','что взять с собой','что включено в аренду','что предоставляете','нужно ли брать чай'],
  rules:['какой режим работы','со скольки работаете','во сколько вы закрываетесь','когда открываетесь','за сколько времени нужно бронировать','график работы','время работы'],
  manage:['отменить бронь','мои бронирования','хочу перенести запись','как изменить время','отмена визита','история записи','какая у меня бронь']
}
export const norm=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\d.:,-]+/gu,' ').trim().replace(/\s+/g,' ')
function features(q){
  const words=norm(q).split(/\s+/)
  return words.flatMap(w=>{
    const f=['^'+w]
    for(let i=0;i<w.length-2;i++)f.push(w.slice(i,i+3))
    return f
  })
}
const docs=Object.entries(corpus).map(([label,rows])=>{
  const counts=new Map()
  for(const sentence of rows)for(const f of new Set(features(sentence)))counts.set(f,(counts.get(f)||0)+1)
  return {label,counts}
})
const vectors=xs=>[...new Set(xs)].map(f=>[f,Math.log((1+docs.length)/(1+docs.filter(d=>d.counts.has(f)).length))+1])
export function predict(q){
  const input=vectors(features(q))
  if(!input.length)return null
  let best=null,high=0
  for(const {label,counts} of docs){
    let matched=0,s=0
    for(const [f,w] of input)if(counts.has(f)){
      matched++
      s+=w*(f.startsWith('^')?1.6:1)*(1+Math.log(counts.get(f))*.22)
    }
    const value=s/Math.sqrt(counts.size)
    if(matched/input.length>=0.39&&s>=6.8&&value>high){high=value;best=label}
  }
  return best
}

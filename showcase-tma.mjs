import {initTma,currentTheme,toggleTheme} from './tma.mjs'
initTma()
const btn=document.getElementById('themeToggle')
const sync=()=>{
  if(!btn)return
  const dark=currentTheme()==='dark'
  btn.textContent=dark?'☀':'☾'
  btn.setAttribute('aria-label',dark?'Светлая тема':'Тёмная тема')
}
sync()
if(btn)btn.onclick=()=>{toggleTheme();sync()}

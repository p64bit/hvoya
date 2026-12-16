import {initDemoApi} from './demo-api.mjs'
await initDemoApi()
await import('./owner.mjs')
const obs=new MutationObserver(()=>{const f=document.querySelector('#loginForm input[name=password]');if(f&&!f.dataset.hint){f.dataset.hint='1';f.placeholder='Демо-пароль: hvoya2026'}})
obs.observe(document.body,{childList:true,subtree:true})

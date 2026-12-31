const $=id=>document.getElementById(id)
const ref=location.hash.slice(1)
const seed=ref?JSON.parse(sessionStorage.getItem('qtfl-seed24-'+ref)):{
 issue:'教师稿 1',quote:'如果接车人只签了整车，我们怎么知道 0716 也在里面？',
 name:'青禾',copy:true,saved:null,text:'先核对 0716 的接收记录。'
}
if(seed)start(seed)
else $('page').textContent='请从教师稿重新打开。'

function start(input){
 const key='qtfl-continuity24-'+(ref||'example')
 const devices=['电脑','手机']
 const state=JSON.parse(sessionStorage.getItem(key))||{
   source:input,live:true,role:0,history:[{by:'起稿',text:input.text}],
   devices:devices.map(()=>({
     online:true,live:true,saved:input.saved,pending:false,base:0,seen:0,
     text:input.text,range:[0,0],merge:null
   }))
 }
 const {history,source}=state
 const save=()=>sessionStorage.setItem(key,JSON.stringify(state))
 const local=()=>state.devices[state.role]
 const version=i=>'第 '+(i+1)+' 版'
 const head=()=>history.length-1
 const note=$('note'),result=$('result')
 $('takeout').onclick=()=>{
   const folio=buildFolio(state,devices[state.role])
   sessionStorage.setItem('qtfl-folio25',JSON.stringify(folio))
   location.href='takeout-25.html?device'+location.hash
 }
 if(ref)$('back').href='citation.html'+(ref.startsWith('example-')?'':'#'+ref.slice(0,ref.lastIndexOf('-')))

 function reference(){
   const d=local()
   const live=d?d.live:state.live
   const saved=d?.saved
   const visible=saved||(live&&(!d||d.online)?source:null)
   let label=source.issue
   if(!live)label+=' · 已撤回'
   else if(d&&!d.online&&!saved)label+=' · 联网后查看原文'
   if(saved)label+=' · 已另存的摘句'
   if(d?.denied)label+=' · 未另存'
   $('sourceState').textContent=label
   $('sourceState').dataset.stopped=String(!live)
   $('quotation').hidden=!visible
   $('quotation').textContent=visible?.quote||''
   $('attribution').textContent=visible?.name||''
   $('attribution').hidden=!visible?.name
   $('stop').hidden=!!d||!live
   $('clip').hidden=!d||!live||!source.copy||!!saved
   if(d)$('clip').textContent=d.pending?'取消另存请求':d.online?'另存引文和署名':'联网时申请另存'
 }
 function checkSource(d){
   d.live=state.live
   if(d.pending){
     d.pending=false
     if(d.live&&source.copy)d.saved={quote:source.quote,name:source.name}
     else d.denied=true
   }
 }
 $('clip').onclick=()=>{
   const d=local()
   d.pending=!d.pending
   if(d.online)checkSource(d)
   save()
   reference()
 }
 $('stop').onclick=()=>{
   state.live=false
   save()
   reference()
 }

 function listHistory(d){
   const log=$('log')
   log.replaceChildren()
   for(let i=d.seen;i>=0;i--){
     const row=history[i]
     const entry=put(log,'div','')
     put(entry,'small',version(i)+' · '+row.by)
     put(entry,'p',row.text||'（空白）')
     if(row.before){
       const old=put(entry,'details','')
       put(old,'summary','整理前的本机稿')
       put(old,'p',row.before.text||'（空白）')
     }
   }
 }
 function status(){
   const d=local()
   const changed=d.text!==history[d.base].text
   $('status').textContent=d.merge?(d.merge.open?'':'待整理'):changed?'已存'+devices[state.role]:'个人库 · '+version(d.base)
   const row=history[d.base]
   $('resume').hidden=changed||!!d.merge||!row.device||row.device===devices[state.role]
   if(!$('resume').hidden)$('resume').textContent='接着'+row.device+'的位置写'
   $('hint').textContent=d.online?'':'未联网'
   $('sync').hidden=!!d.merge?.open
   $('sync').disabled=!d.online&&!d.merge
   $('sync').textContent=d.merge?'继续整理':'同步笔记'
   $('commit').disabled=!d.online||!result.value.trim()
 }
 function compare(d){
   const m=d.merge
   const open=!!m?.open
   $('page').classList.toggle('wide',open)
   $('compare').hidden=$('merge').hidden=!open
   note.readOnly=open
   result.value=m?.text||''
   if(!open)return
   if(m.range)result.setSelectionRange(...m.range)
   const other=history[m.against]
   $('other').textContent=other.by+' · '+version(m.against)
   $('remote').textContent=other.text||'（空白）'
   $('baseTitle').textContent='共同起点 · '+version(d.base)
   $('start').textContent=history[d.base].text||'（空白）'
   $('earlier').hidden=m.previous===undefined
   if(m.previous!==undefined){
     $('oldTitle').textContent='刚才对照的'+version(m.previous)
     $('oldText').textContent=history[m.previous].text||'（空白）'
   }
   $('addLocal').textContent='插入'+devices[state.role]+'稿'
   $('addPeer').textContent='插入'+version(m.against)
   $('commit').textContent='存为'+version(m.against+1)
 }
 function draw(){
   const d=local()
   Array.from($('roles').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(state.role===i)))
   $('network').hidden=$('personal').hidden=!d
   $('title').textContent=d?'我的笔记':'我的引文'
   if(d?.online)checkSource(d)
   reference()
   $('log').replaceChildren()
   $('versions').open=$('base').open=$('earlier').open=false
   for(const id of ['remote','start','oldText'])$(id).textContent=''
   note.value=result.value=''
   if(d){
     $('network').textContent=d.online?'断开网络':'重新联网'
     $('label').textContent=devices[state.role]+'稿'
     note.value=d.text
     note.setSelectionRange(...d.range)
     compare(d)
     status()
   }
   save()
 }
 function adopt(d){
   const text=history[head()].text
   if(d.text!==text)d.range=[text.length,text.length]
   d.base=d.seen=head()
   d.text=text
   d.merge=null
 }
 function compareHead(d){
   const m=d.merge
   d.seen=head()
   if(!m)d.merge={against:head(),text:'',open:true}
   else if(m.against!==head()){
     m.previous=m.against
     m.against=head()
     m.open=true
   }
 }
 function sync(){
   const d=local()
   if(!d.online)return
   checkSource(d)
   if(d.merge)compareHead(d)
   else if(d.text===history[d.base].text||d.text===history[head()].text)adopt(d)
   else if(d.base!==head())compareHead(d)
   else{
     history.push({by:devices[state.role],text:d.text,device:devices[state.role],pos:d.range[1]})
     adopt(d)
   }
   draw()
 }
 $('sync').onclick=()=>{
   const d=local()
   if(d.merge){d.merge.open=true;draw()}
   else sync()
 }
 $('network').onclick=()=>{
   const d=local()
   d.online=!d.online
   if(d.online)sync()
   else draw()
 }
 $('later').onclick=()=>{local().merge.open=false;draw();note.focus()}
 $('resume').onclick=()=>{
   const pos=history[local().base].pos
   note.focus()
   note.setSelectionRange(pos,pos)
   remember()
 }
 $('commit').onclick=()=>{
   const d=local(),m=d.merge
   if(!d.online||!m.text.trim())return
   if(m.against!==head()){
     compareHead(d)
     draw()
     $('earlier').open=true
     $('hint').textContent='收到'+version(head())+'，整理稿已保留'
     return
   }
   const pos=m.range?.[1]??m.text.length
   history.push({by:devices[state.role]+'整理',device:devices[state.role],pos,text:m.text,before:{text:d.text,base:d.base}})
   adopt(d)
   d.range=[pos,pos]
   draw()
 }
 function remember(){
   const d=local()
   if(!d||note.readOnly)return
   d.range=[note.selectionStart,note.selectionEnd]
   save()
 }
 note.oninput=()=>{local().text=note.value;remember();status()}
 note.addEventListener('selectionchange',remember)
 function rememberMerge(){
   const m=local()?.merge
   if(!m?.open)return
   m.range=[result.selectionStart,result.selectionEnd]
   save()
 }
 result.addEventListener('selectionchange',rememberMerge)
 result.oninput=()=>{local().merge.text=result.value;rememberMerge();status()}
 function insert(text){
   const pos=result.selectionStart
   const prefix=pos&&!result.value.slice(0,pos).endsWith('\n')?'\n':''
   result.setRangeText(prefix+text,pos,result.selectionEnd,'end')
   result.oninput()
   result.focus()
 }
 $('addLocal').onclick=()=>insert(local().text)
 $('addPeer').onclick=()=>insert(history[local().merge.against].text)
 $('versions').ontoggle=()=>{if($('versions').open&&local())listHistory(local())}
 Array.from($('roles').children).forEach((b,i)=>{
   b.onclick=()=>{state.role=i;draw();window.scrollTo(0,0)}
 })
 draw()
}

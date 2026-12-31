const $=id=>document.getElementById(id)
const paper=$('paper')
const key='qtfl-paper20'
const state=JSON.parse(sessionStorage.getItem(key))||{pages:[],at:0}
const current=()=>state.pages[state.at]
const save=()=>sessionStorage.setItem(key,JSON.stringify(state))
const nameOf=i=>'第 '+(i+1)+' 稿'
const entry=JSON.parse(sessionStorage.getItem('qtfl-paper-input'))
function add(text,passages,origin=null){
 state.at=state.pages.push({text,passages,origin,start:text.length,end:text.length,scroll:0})-1
}
if(entry&&(entry.text.trim()||entry.passages.length)){
 const input=JSON.stringify(entry)
 const i=state.pages.findIndex(page=>page.input===input)
 if(i<0){
   add(entry.text,entry.passages)
   current().input=input
 }else if(current().input!==input&&current().root!==i)state.at=i
}else if(!current()){
 add('',entry?[]:[{id:'sheet',citation:'借阅台的一天 · 13 页',text:'册号 0716 那一行写着“三楼，第二车”，交接栏还是空白。签字通常在整车交完后才补上。'}])
}
sessionStorage.removeItem('qtfl-paper-input')
function actions(){
 const chosen=paper.value.slice(paper.selectionStart,paper.selectionEnd).trim()
 $('fork').hidden=!paper.value.trim()
 $('fork').textContent=chosen?'另写这一处':'另写一稿'
 $('extract').hidden=!chosen
 $('talk').hidden=!chosen
}
function remember(){
 const page=current()
 page.start=paper.selectionStart
 page.end=paper.selectionEnd
 page.scroll=paper.scrollTop
 save()
 actions()
}
function focusPaper(){
 paper.focus({preventScroll:true})
 paper.setSelectionRange(current().start,current().end)
 paper.scrollTop=current().scroll
}
function compare(show){
 const old=current().origin
 $('label').textContent=show?'当前手稿':old?'从'+nameOf(old.at)+'另写':'推演草稿'
 $('work').classList.toggle('pair',show)
 $('origin').hidden=!show
 $('compare').textContent=show?'收起':'对照'
 $('compare').setAttribute('aria-pressed',String(show))
 if(show){
   $('from').textContent=nameOf(old.at)+' · 当时的原稿'
   const focus=document.createElement('mark')
   focus.textContent=old.text.slice(old.start,old.end)
   $('prior').replaceChildren(old.text.slice(0,old.start),focus,old.text.slice(old.end))
   $('prior').scrollTop=focus.offsetTop-$('prior').offsetTop-42
 }
}
function openPage(at,focus=true){
 state.at=at
 const page=current()
 $('tabs').replaceChildren()
 $('tabs').hidden=state.pages.length===1
 state.pages.forEach((p,i)=>{
   const b=document.createElement('button')
   b.textContent=nameOf(i)
   b.title=p.text.trim().slice(0,40)
   if(i===at)b.setAttribute('aria-current','page')
   b.onclick=()=>openPage(i)
   $('tabs').append(b)
 })
 $('sources').replaceChildren()
 $('material').hidden=!page.passages.length
 for(const quote of page.passages){
   const block=document.createElement('blockquote')
   const link=document.createElement('a')
   link.href='reading-room.html#'+encodeURIComponent(quote.id)
   link.textContent=quote.citation
   block.append(quote.text,link)
   $('sources').append(block)
 }
 $('compare').hidden=!page.origin
 compare(false)
 paper.value=page.text
 paper.setSelectionRange(page.start,page.end)
 paper.scrollTop=page.scroll
 if(focus)focusPaper()
 actions()
 save()
}
function branch(old){
 const root=current().root??state.at
 add(old.text,current().passages,old)
 Object.assign(current(),{root,start:old.start,end:old.end,scroll:old.scroll})
 openPage(state.at)
}
paper.oninput=()=>{current().text=paper.value;remember()}
paper.onselect=remember
paper.onkeyup=remember
paper.onclick=remember
paper.onscroll=remember
paper.addEventListener('selectionchange',remember)
$('fork').onclick=()=>{
 remember()
 const {text,start,end,scroll}=current()
 branch({text,start,end,scroll,at:state.at})
}
$('blank').onclick=()=>{
 if(current().text.trim()){
   add('',current().passages)
   openPage(state.at)
 }else focusPaper()
}
$('compare').onclick=()=>compare($('origin').hidden)
$('restore').onclick=()=>branch(current().origin)
$('talk').onclick=()=>{
 const selected=paper.value.slice(paper.selectionStart,paper.selectionEnd)
 if(!selected.trim())return
 sessionStorage.setItem('qtfl-talk-selection',selected)
 location.href='talk.html'
}
$('extract').onclick=()=>{
 const selected=paper.value.slice(paper.selectionStart,paper.selectionEnd)
 if(!selected.trim())return
 sessionStorage.setItem('qtfl-paper-selection',selected)
 location.href='margin-notes.html#scratch'
}
document.addEventListener('keydown',e=>{
 if(!e.isComposing&&e.key==='Escape'&&!$('origin').hidden){
   compare(false)
   focusPaper()
 }
})
openPage(state.at,false)

const $=id=>document.getElementById(id)
const key='qtfl-talk21'
const state=JSON.parse(sessionStorage.getItem(key))||{works:[],at:0}
const work=()=>state.works[state.at]
const save=()=>sessionStorage.setItem(key,JSON.stringify(state))
const entry=sessionStorage.getItem('qtfl-talk-selection')
const rewrite=JSON.parse(sessionStorage.getItem('qtfl-rewrite22'))
function create(body='',title='',ledger=false){
 state.at=state.works.push({draft:{body,title,ledger},versions:[],questions:[]})-1
 save()
}
if(rewrite){
 const {draft,discussion,index}=rewrite
 create(draft.body,draft.title,draft.ledger)
 work().origin={discussion,index}
 save()
 sessionStorage.removeItem('qtfl-rewrite22')
}else if(entry){
 create(entry)
 sessionStorage.removeItem('qtfl-talk-selection')
}else if(!work()){
 create(exampleLecture.body,exampleLecture.title,exampleLecture.ledger)
}
function action(parent,text,handler){
 const el=put(parent,'button',text)
 el.onclick=handler
 return el
}
function fields(){
 const d=work().draft
 d.title=$('title').value
 d.body=$('body').value
 d.ledger=$('ledger').checked
 $('read').disabled=!d.body.trim()
 $('check').hidden=!d.ledger
 save()
}
function showLedger(){
 $('attachment').replaceChildren()
 if($('ledger').checked)attach($('attachment'))
}
function screen(reading){
 for(const id of ['author','edit','backPaper'])$(id).hidden=reading
 for(const id of ['reader','view','back'])$(id).hidden=!reading
 const sidebar=!reading&&work().versions.length>0
 $('history').hidden=!sidebar
 $('desk').classList.toggle('split',sidebar)
 window.scrollTo(0,0)
}
function edit(){
 dismiss()
 screen(false)
 const {draft,versions,questions}=work()
 $('title').value=draft.title
 $('body').value=draft.body
 $('ledger').checked=draft.ledger
 showLedger()
 fields()
 $('refs').replaceChildren()
 if(state.works.length>1){
   state.works.forEach(({draft},i)=>{
     const b=action($('refs'),'讲稿 '+(i+1),()=>{state.at=i;edit()})
     b.title=draft.title
     if(i===state.at)b.setAttribute('aria-current','page')
   })
 }
 if(work().origin){
   const {discussion,index}=work().origin
   const link=put($('refs'),'a','查看讨论')
   link.href='duo.html?entry='+index+(discussion?'#'+discussion:'')
 }
 const side=$('history')
 side.replaceChildren()
 versions.forEach((v,i)=>{
   action(side,'第 '+(i+1)+' 版',()=>preview(i))
   for(const item of questions.filter(q=>q.version===i)){
     const quote=action(side,item.passage,()=>{
       preview(i)
       const p=$('view').querySelectorAll('p')[item.index]
       p.querySelector('button').focus()
       p.scrollIntoView({block:'center'})
       p.style.boxShadow='-2px 0 var(--green)'
       p.style.paddingLeft='12px'
     })
     quote.className='quote'
     put(side,'p',item.question)
   }
 })
}
let active,anchor
function dismiss(){
 if(anchor){
   anchor.button.setAttribute('aria-expanded','false')
   const drafts=work().pending??={}
   drafts[anchor.id]=$('question').value
   save()
 }
 anchor=null
 $('ask').hidden=true
 document.body.append($('ask'))
}
function ask(paragraph,button,passage,index){
 if(anchor?.button===button){dismiss();return}
 dismiss()
 anchor={button,passage,index,id:active+'-'+index}
 button.setAttribute('aria-expanded','true')
 paragraph.after($('ask'))
 $('ask').hidden=false
 $('question').value=work().pending?.[anchor.id]||''
 $('question').focus()
}
function preview(i){
 active=i
 screen(true)
 $('version').textContent='第 '+(i+1)+' 版'
 const article=makeArticle(work().versions[i])
 for(const [index,p] of article.querySelectorAll('p').entries()){
   const passage=p.textContent
   const b=action(p,'追问',()=>ask(p,b,passage,index))
   b.setAttribute('aria-expanded','false')
 }
 $('view').replaceChildren(...article.childNodes)
}
$('read').onclick=()=>{
 const {draft,versions}=work()
 const prev=versions.at(-1)
 if(!prev||draft.body!==prev.body||draft.title!==prev.title||draft.ledger!==prev.ledger){
   versions.push({...draft})
   save()
 }
 preview(versions.length-1)
}
$('back').onclick=edit
$('title').oninput=$('body').oninput=fields
$('ledger').onchange=()=>{fields();showLedger()}
$('new').onclick=()=>{create();edit();$('title').focus()}
$('cancel').onclick=()=>{
 const button=anchor.button
 dismiss()
 button.focus()
}
$('ask').onsubmit=e=>{
 e.preventDefault()
 const question=$('question').value.trim()
 if(!question){$('question').focus();return}
 work().questions.push({version:active,index:anchor.index,passage:anchor.passage,question})
 $('question').value=''
 save()
 edit()
 $('body').focus()
}
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.key!=='Escape'||$('view').hidden)return
 if(anchor)$('cancel').click()
 else edit()
})
$('discuss').onclick=()=>{
 dismiss()
 const id=(state.at+1)+'-'+(active+1)
 sessionStorage.setItem('qtfl-handout-'+id,JSON.stringify(work().versions[active]))
 location.href='duo.html#'+id
}
$('download').onclick=()=>{
 const v=work().versions[active]
 const doc=document.implementation.createHTMLDocument(v.title||'讲义')
 doc.documentElement.lang='zh-CN'
 const meta=doc.createElement('meta')
 meta.setAttribute('charset','utf-8')
 doc.head.prepend(meta)
 const viewport=doc.createElement('meta')
 viewport.name='viewport'
 viewport.content='width=device-width,initial-scale=1'
 doc.head.append(viewport,$('print').cloneNode(true))
 doc.body.append(makeArticle(v))
 const file=new Blob(['<!doctype html>\n',doc.documentElement.outerHTML],{type:'text/html;charset=utf-8'})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file)
 a.download='讲稿'+(state.at+1)+'-第'+(active+1)+'版.html'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
edit()

const $=id=>document.getElementById(id)
const people=['甲','乙']
const id=location.hash.slice(1)
const entry=id?JSON.parse(sessionStorage.getItem('qtfl-handout-'+id)):exampleLecture
if(!entry){
 $('edition').textContent='这份讲义已关闭'
 $('work').hidden=true
}else start(entry)

function start(sheet){
 const key='qtfl-duo22-'+(id||'sample')
 const state=JSON.parse(sessionStorage.getItem(key))||{
   sheet,paragraph:0,first:'',items:[],draft:null,pending:{},practice:['','']
 }
 const save=()=>sessionStorage.setItem(key,JSON.stringify(state))
 const items=state.items
 const [work,version]=id.split('-')
 $('edition').textContent=id?'讲稿 '+work+' · 第 '+version+' 版':'第 1 版'
 const article=makeArticle(state.sheet)
 $('work').prepend(article)
 const paragraphs=Array.from(article.querySelectorAll('p'))
 function select(index){
   state.paragraph=index
   paragraphs.forEach((p,i)=>{
     p.classList.toggle('chosen',i===index)
     if(!items.length)p.setAttribute('aria-pressed',String(i===index))
   })
   save()
 }
 function lock(){
   for(const p of paragraphs){
     p.removeAttribute('role')
     p.removeAttribute('tabindex')
     p.removeAttribute('aria-pressed')
     p.onclick=p.onkeydown=null
   }
 }
 if(!items.length&&paragraphs.length>1){
   paragraphs.forEach((p,i)=>{
     p.tabIndex=0
     p.setAttribute('role','button')
     p.onclick=()=>select(i)
     p.onkeydown=e=>{
       if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i)}
     }
   })
 }
 select(state.paragraph)
 if(paragraphs.length===1)lock()
 function blind(){
   const next=items.length
   $('who').textContent=people[next]+'的判断与依据'
   $('opinion').value=state.first
   $('seal').textContent=next?'互看判断':'交给乙'
   $('seal').disabled=!state.first.trim()
   $('pass').hidden=!!state.first.trim()
 }
 $('opinion').oninput=()=>{
   state.first=$('opinion').value
   $('seal').disabled=!state.first.trim()
   $('pass').hidden=!!state.first.trim()
   save()
 }
 function seal(){
   items.push({by:items.length,kind:'判断',body:state.first.trim()})
   state.first=$('opinion').value=''
   save()
   lock()
   if(items.length===2)exchange()
   else blind()
   window.scrollTo(0,0)
 }
 $('first').onsubmit=e=>{e.preventDefault();if(state.first.trim())seal()}
 $('pass').onclick=seal

 function button(parent,label,handler){
   const b=put(parent,'button',label)
   b.type='button'
   b.onclick=handler
   return b
 }
 function reveal(el){
   el.focus({preventScroll:true})
   el.scrollIntoView({block:'nearest'})
 }
 function label(i){
   const item=items[i]
   return people[item.by]+'的'+(item.kind==='改写'?'第 '+item.number+' 稿':item.kind)
 }
 function begin(i,kind,by=1-items[i].by){
   const k=[i,kind,by].join('-')
   state.draft={target:i,by,kind,key:k,body:state.pending[k]||''}
   save()
   editor()
   reveal($('text'))
 }
 function takeBack(i){
   const draft={...state.sheet}
   let at=0
   draft.body=paragraphParts(draft.body).map(part=>
     part.trim()&&at++===state.paragraph?items[i].body:part).join('')
   sessionStorage.setItem('qtfl-rewrite22',JSON.stringify({draft,discussion:id,index:i}))
   location.href='talk.html'
 }
 function cite(i){
   const source=items[i]
   const ref=(id||'sample')+'-'+i
   sessionStorage.setItem('qtfl-source23-'+ref,JSON.stringify({
     author:people[source.by],editor:people[1-source.by],quote:source.body,
     edition:$('edition').textContent,discussion:id,index:i
   }))
   location.href='citation.html#'+ref
 }
 function render(item,i){
   const box=put(i<2?$('voices'):$('thread'),'div','')
   box.className='item'+(item.kind==='异议'?' doubt':item.kind==='改写'?' proposal':'')
   box.id='entry'+i
   box.tabIndex=-1
   const line=put(box,'div','')
   line.className='line'
   put(line,'h2',label(i))
   if(i>=2){
     button(line,'对照'+label(item.target),()=>reveal($('entry'+item.target))).className='ref'
   }
   if(item.body)put(box,'p',item.body)
   else put(box,'small','暂不判断')
   const nav=put(box,'nav','')
   button(nav,'回应',()=>begin(i,'回应'))
   button(nav,'另拟一句',()=>begin(i,'改写'))
   if(item.kind==='改写'){
     button(nav,'保留异议',()=>begin(i,'异议'))
     button(nav,'带回讲稿',()=>takeBack(i))
   }
   if(item.body&&item.kind!=='改写')button(nav,'引用到讲义',()=>cite(i))
 }
 function exchange(){
   $('first').hidden=true
   $('exchange').hidden=false
   $('transfer').hidden=!state.sheet.ledger
   $('voices').replaceChildren()
   $('thread').replaceChildren()
   items.forEach(render)
   editor()
 }
 function editor(){
   const d=state.draft
   $('compose').hidden=!d
   if(!d)return
   const names={回应:'回应',改写:'改写原段 · 据',异议:'质疑'}
   $('target').textContent=names[d.kind]+label(d.target)
   $('post').textContent={回应:'留下回应',改写:'提出改写',异议:'保留异议'}[d.kind]
   $('text').value=d.body
   $('post').disabled=!d.body.trim()
   Array.from($('switch').children).forEach((b,i)=>{
     b.setAttribute('aria-pressed',String(d.by===i))
     b.onclick=()=>begin(d.target,d.kind,i)
   })
 }
 $('text').oninput=()=>{
   state.draft.body=$('text').value
   state.pending[state.draft.key]=state.draft.body
   $('post').disabled=!state.draft.body.trim()
   save()
 }
 $('cancel').onclick=()=>{
   const index=state.draft.target
   state.draft=null
   save()
   editor()
   reveal($('entry'+index))
 }
 $('compose').onsubmit=e=>{
   e.preventDefault()
   const item=state.draft
   if(!item.body.trim())return
   delete state.pending[item.key]
   if(item.kind==='改写')item.number=items.filter(x=>x.kind==='改写'&&x.by===item.by).length+1
   items.push(item)
   state.draft=null
   save()
   exchange()
   reveal($('entry'+(items.length-1)))
 }
 function alone(i){
   $('work').hidden=$('transfer').hidden=true
   $('return').hidden=$('solo').hidden=false
   $('student').textContent=people[i]+'的判断与依据'
   $('case').textContent=[
     '戏院周五晚班排了小许，签到栏空着。经理问小许当晚有没有到岗，你会怎样答？',
     '相机维修单写着“已收件”，检测栏空着。顾客想知道检测有没有开始，还可以查哪条记录？'
   ][i]
   $('answer').value=state.practice[i]
   $('answer').oninput=()=>{state.practice[i]=$('answer').value;save()}
   window.scrollTo(0,0)
 }
 $('one').onclick=()=>alone(0)
 $('two').onclick=()=>alone(1)
 $('return').onclick=()=>{
   $('return').hidden=$('solo').hidden=true
   $('answer').value=''
   $('work').hidden=$('transfer').hidden=false
 }
 if(items.length<2)blind()
 else{
   exchange()
   const index=new URLSearchParams(location.search).get('entry')
   if(index!==null&&$('entry'+index))reveal($('entry'+index))
 }
}

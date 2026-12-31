const books=[
 {name:'借阅台的一天',parts:[
  ['desk',12,'书还了，架上怎么没有？','下午四点二十分，小林按索书号找到靠窗的第三排书架。《城南植物志》上下两册，架上只剩下册。半小时前，还书台明明给上册打过一张回执。'],
  ['ticket',12,'','他拿着回执去问值班员。值班员先把回执翻到印着条码的一面，问他：“你是想确认借书的人已经还清了，还是想找到这一本书？”'],
  ['copy',12,'同名的三本书','馆里有三本上册，书脊上的索书号都一样。每册条码末尾的四位数却各不相同。索书号把人带到同一排架子前，册条码才把一次借阅落在一本确定的书上。'],
  ['clear',12,'一张回执能说明什么','借书时，柜台在读者名下记入一册书。还书时，只有机器读到了这册书的条码，|并且读者名下对应的那笔借阅已经注销，回执上才会印出“已归还”。'],
  ['receipt',13,'','如果读者把书放在还书台上就走了，柜台还没来得及扫描，此时书已经离开他的手，借阅记录却还开着。反过来，读者拿到回执时，书也许还摞在柜台后面。'],
  ['cart',13,'跟着书车走一段','闭馆前有两趟书车。工作人员先按楼层分拣，再把每一摞按索书号理顺。送往三楼的书车要在二楼换一部电梯。小林从阅览室那头看不到等电梯的地方。'],
  ['sheet',13,'','值班员请他拿来当天的分拣簿。册号 0716 那一行写着“三楼，第二车”，交接栏还是空白。签字通常在整车交完后才补上。'],
  ['infer',13,'','现在把回执和分拣簿并排放在桌上。如果要判断上一位读者还欠不欠这一本书，两张纸里该先读哪一张？如果要替小林找书，又该往哪儿走？'],
  ['exception',14,'不经过书架的路','第二天，小林来得很早。他想，只要等到两车书都送完，架上总会有那本上册。值班员却请他先看一下分拣簿背面的预约表。'],
  ['hold',14,'','有人提前预约时，还书台会在书里夹上一张取书条。这些书跟车上楼，到阅览室门口就被挑出来，送进预约柜。上一位读者的归还时间照常登记。'],
  ['test',14,'','这张预约表只是一张空白样表，能说明馆里有这样一条路。要知道昨天的 0716 有没有走这条路，还得找到和这册书对应的取书条。'],
  ['close',14,'','小林把原来的问题划掉，换了一句：“哪一条记录能告诉我，它最后一次被人接手是在什么地方？”']
 ]},
 {name:'两馆之间的书',parts:[
  ['branch',38,'一本书，两次归还','星期五傍晚，读者把从总馆借来的《河岸地图》送到南馆。南馆给了他一张回执。星期一总馆拆开周转箱，又在交接簿里给这本书记了一次归还。'],
  ['account',38,'从读者手里接过来','读者在南馆交书，柜台按册条码销掉借阅记录。当天开出的回执以读者为对象，周末的运输时间不再算在他名下。'],
  ['relay',38,'','南馆在封箱前逐册登记，把箱号写到每一行后面。司机只在交接单上签收箱子。这张单上没有每本书的条码。'],
  ['lock',38,'箱子到了以后','星期一早上，司机把三个箱子送到总馆。收发室先点箱数，再把箱子移到验收台。跨馆交接簿中的“归还”要等到|验收员拆箱、核对清单，并逐册扫入总馆的接收记录后才能填写。'],
  ['ledger',39,'','总馆这次登记的对象是南馆交来的馆藏。登记之后，书可能去开架阅览室，也可能进修补室。两次登记都用同一个册条码。'],
  ['short',39,'少了一本的箱子','有一回，封箱清单写着二十册，验收台上只有十九册。司机出示了收发室盖过的交接单。那张单能说明三个箱子已到，能不能说明缺少的那一册也一定到了？'],
  ['fault',39,'','同事拿来南馆的封箱清单和总馆的逐册接收记录，一行一行对着看。两边都写着《河岸地图》，册条码末两位却分别是 27 和 72。'],
  ['end',39,'','如果只按书名合并两张表，这处差异就会消失。要追查的究竟是一次抄录、一次装错箱，还是一本书走到了另一条线路上？']
 ]}
]
const paths=[
 ['归还', [['clear','回执的条件'],['account','异地交书'],['lock','交接簿的条件'],['hold','预约书的去向']]],
 ['册条码',[['copy','同名书'],['sheet','分拣簿'],['relay','封箱清单'],['fault','两条记录']]],
 ['交接',[['sheet','交接栏空白'],['relay','司机签收'],['short','少了一册']]]
]
const $=id=>document.getElementById(id)
const key='qtfl-reader19'
const narrow=matchMedia('(max-width:960px)')
const state=JSON.parse(sessionStorage.getItem(key))||{
  pos:[null,null],stack:[],pair:false,active:0,marks:[],term:0,trace:false,
  writing:false,closed:false,text:'',recall:'',first:null,size:narrow.matches?17:19
}
const save=()=>sessionStorage.setItem(key,JSON.stringify(state))
const sections=new Map()
function item(parent,tag,text=''){
 const elem=document.createElement(tag)
 elem.textContent=text
 parent.append(elem)
 return elem
}
function button(parent,label,action){
 const b=item(parent,'button',label)
 b.onclick=action
 return b
}
function addBook(book,i){
 const col=item($('shelves'),'div')
 col.className='book'
 const nav=item(col,'nav')
 nav.setAttribute('aria-label',book.name+'页码')
 item(nav,'span',book.name)
 const sheet=item(col,'div')
 sheet.tabIndex=0
 sheet.className='paper'
 sheet.setAttribute('role','region')
 sheet.setAttribute('aria-label',book.name)
 const inner=item(sheet,'div')
 inner.className='chapters'
 const anchors=[]
 for(const [id,page,title,raw] of book.parts){
   const sec=item(inner,'section')
   sec.id=id
   if(title)item(sec,anchors.length?'h2':'h1',title)
   const p=item(sec,'p')
   const pieces=raw.split('|')
   if(!anchors.some(a=>a.page===page)){
     const folio=item(p,'span',String(page))
     folio.className='folio'
     folio.setAttribute('aria-hidden','true')
     anchors.push({page,at:sec})
   }
   p.append(pieces[0])
   if(pieces.length>1){
     const split=item(p,'span')
     split.className='split'
     split.dataset.page=page+1
     split.setAttribute('aria-label','第 '+(page+1)+' 页')
     anchors.push({page:page+1,at:split})
     p.append(pieces[1])
   }
   const citation=book.name+' · '+page+(pieces.length>1?'–'+(page+1):'')+' 页'
   const flag=button(p,'',()=>{
     if(state.marks.includes(id))state.marks=state.marks.filter(x=>x!==id)
     else state.marks.push(id)
     layout()
   })
   flag.className='flag'
   flag.innerHTML='<svg viewBox="0 0 16 20" aria-hidden="true"><path d="M2 2H14V18L8 14L2 18Z"/></svg>'
   sections.set(id,{i,p,sec,flag,citation,text:pieces.join('')})
   if(id==='ticket'||id==='account'){
     const fig=item(sec,'figure')
     const cells=id==='ticket'?[['还书台','本馆'],['册号','0716'],['时间','15:50'],['状态','已归还']]:
       [['交书处','南馆'],['所属馆','总馆'],['时间','周五 17:10'],['状态','已归还']]
     for(const [label,value] of cells){
       const cell=item(fig,'div')
       item(cell,'small',label)
       cell.append(value)
     }
   }
 }
 const buttons=anchors.map(({page,at})=>{
   const btn=button(nav,page,()=>jumpTo(i,at))
   btn.setAttribute('aria-label','第 '+page+' 页')
   return btn
 })
 const tab=button($('tabs'),book.name,()=>switchBook(i))
 col.addEventListener('focusin',()=>{state.active=i;save()})
 sheet.onscroll=()=>{
   if(!sheet.clientHeight)return
   locate(i)
   save()
 }
 return {col,sheet,anchors,buttons,tab}
}
const panes=books.map(addBook)
function offset(sheet,node){return node.getBoundingClientRect().top-sheet.getBoundingClientRect().top}
function locate(i){
 const {sheet,buttons,anchors}=panes[i]
 const active=anchors.findLastIndex(a=>offset(sheet,a.at.closest('section'))<50)
 buttons.forEach((b,j)=>b.setAttribute('aria-current',j===Math.max(0,active)?'page':'false'))
 const here=Array.from(sheet.querySelectorAll('section')).findLast(s=>offset(sheet,s)<=18)
 state.pos[i]=here?{id:here.id,fraction:-offset(sheet,here)/here.offsetHeight}:null
}
function restore(){
 panes.forEach(({sheet},i)=>{
   if(!sheet.clientHeight)return
   const pos=state.pos[i]
   if(pos){
     const el=$(pos.id)
     sheet.scrollTop+=offset(sheet,el)+pos.fraction*el.offsetHeight
   }else sheet.scrollTop=0
   locate(i)
 })
 save()
}
function clearFocus(){
 document.querySelectorAll('.landed').forEach(p=>p.classList.remove('landed'))
}
function jumpTo(i,at){
 const sheet=panes[i].sheet
 clearFocus()
 const section=at.closest('section')
 if(at!==section)at.closest('p').classList.add('landed')
 sheet.scrollTop+=offset(sheet,section)-14
 sheet.focus({preventScroll:true})
 locate(i)
 save()
}
function snapshot(){
 return {pos:state.pos.slice(),pair:state.pair,active:state.active}
}
function visit(id,history=true){
 const part=sections.get(id)
 if(history)state.stack.push(snapshot())
 if(part.i!==state.active)state.pair=true
 state.active=part.i
 state.trace=false
 layout()
 jumpTo(part.i,part.sec)
 part.p.classList.add('landed')
}
function back(){
 const point=state.stack.pop()
 if(!point)return
 Object.assign(state,point)
 clearFocus()
 state.trace=false
 layout()
 panes[state.active].sheet.focus({preventScroll:true})
}
function switchBook(i){
 state.active=i
 state.pair=true
 layout()
 panes[i].sheet.focus({preventScroll:true})
}
function toggle(id,pressed){$(id).setAttribute('aria-pressed',String(pressed))}
function trace(){
 $('terms').replaceChildren()
 $('paths').replaceChildren()
 paths.forEach(([word],i)=>{
   const b=button($('terms'),word,()=>{state.term=i;trace();restore()})
   b.setAttribute('aria-pressed',String(i===state.term))
 })
 for(const [id,role] of paths[state.term][1]){
   const part=sections.get(id)
   button($('paths'),part.citation+'　'+role,()=>visit(id))
 }
}
function quoteList(){
 $('quotes').replaceChildren()
 for(const id of state.marks){
   const part=sections.get(id)
   const samePage=state.marks.some(other=>other!==id&&sections.get(other).citation===part.citation)
   const b=button($('quotes'),part.citation+(samePage?'　'+part.text.slice(0,9)+'…':''),()=>visit(id))
   b.title=part.text
 }
 $('mark').textContent=state.marks.length?'摘记 '+state.marks.length:'摘记'
 $('send').hidden=!state.marks.length
}
function drafts(){
 $('before').hidden=state.closed||!state.first||state.first===state.text
 $('recent').hidden=state.closed||!state.recall||state.recall===state.text||state.recall===state.first
 $('send').disabled=!state.text.trim()||!state.marks.length
}
function layout(){
 const closed=state.closed
 document.documentElement.style.setProperty('--size',state.size+'px')
 $('top').hidden=$('shelves').hidden=closed
 $('pad').hidden=!closed&&!state.writing
 $('pad').classList.toggle('solo',closed)
 $('reopen').hidden=!closed
 $('quotes').hidden=$('file').hidden=closed
 drafts()
 $('draft').textContent=state.first||''
 $('last').textContent=state.recall||''
 $('trace').hidden=closed||!state.trace
 $('goBack').hidden=!state.stack.length
 $('tabs').hidden=!narrow.matches||!state.pair
 $('smaller').disabled=state.size<=15
 $('larger').disabled=state.size>=25
 toggle('pair',state.pair)
 toggle('mark',state.writing)
 toggle('follow',state.trace)
 panes.forEach(({col,tab},i)=>{
   col.hidden=(!state.pair||narrow.matches)&&state.active!==i
   tab.setAttribute('aria-pressed',String(i===state.active))
 })
 for(const [id,{flag,citation,text}] of sections){
   const marked=state.marks.includes(id)
   flag.setAttribute('aria-pressed',String(marked))
   flag.title=marked?'移出摘记':'摘下这段'
   flag.setAttribute('aria-label',flag.title+'　'+citation+'　'+text.slice(0,8))
 }
 quoteList()
 restore()
}
$('smaller').onclick=()=>{state.size--;layout()}
$('larger').onclick=()=>{state.size++;layout()}
$('goBack').onclick=back
$('follow').onclick=()=>{state.trace=!state.trace;layout()}
$('pair').onclick=()=>{state.pair=!state.pair;layout()}
$('mark').onclick=()=>{state.writing=!state.writing;state.trace=false;layout()}
$('shut').onclick=()=>{
 state.closed=true
 state.trace=false
 $('thought').value=state.recall||''
 $('before').open=$('recent').open=false
 layout()
 $('thought').focus()
}
function reopen(){
 if(state.recall?.trim()){
   if(state.first===null)state.first=state.recall
   if(!state.text.trim())state.text=state.recall
 }
 state.closed=false
 state.writing=true
 $('thought').value=state.text
 layout()
}
$('reopen').onclick=reopen
$('thought').value=state.closed?state.recall||'':state.text
$('thought').oninput=e=>{
 if(state.closed)state.recall=e.target.value
 else state.text=e.target.value
 drafts()
 save()
}
function excerpts(){
 return state.marks.map(id=>{
   const {citation,text}=sections.get(id)
   return {id,citation,text}
 })
}
$('scratch').onclick=()=>{
 sessionStorage.setItem('qtfl-paper-input',JSON.stringify({passages:excerpts(),text:state.text}))
}
$('send').onclick=()=>{
 sessionStorage.setItem('qtfl-clip17',JSON.stringify({
   by:'读书摘记',name:'阅览室的书',
   passages:excerpts(),thought:state.text
 }))
 location.href='margin-notes.html#clip'
}
document.addEventListener('keydown',e=>{
 if(e.isComposing)return
 if(e.key==='Escape'){
   if(state.closed)reopen()
   else if(state.trace){state.trace=false;layout()}
   else if(state.writing){state.writing=false;layout()}
   else if(state.stack.length)back()
   return
 }
 if(state.closed)return
 if(e.altKey&&['1','2'].includes(e.key)){e.preventDefault();switchBook(Number(e.key)-1)}
})
window.addEventListener('resize',layout)
window.addEventListener('pagehide',save)
if(location.search==='?from=search'&&history.length>1){
 $('from').textContent='返回查找'
 $('from').onclick=e=>{e.preventDefault();history.back()}
}
trace()
layout()
const target=location.hash.slice(1)
if(sections.has(target)){
 state.closed=false
 $('thought').value=state.text
 state.writing=false
 visit(target)
 history.replaceState(null,'',location.href.split('#')[0])
}

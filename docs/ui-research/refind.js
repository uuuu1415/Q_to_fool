// Read the notebook in place. A search result always refers to a field of a particular edition or source.
const refind=(()=>{
 const el=id=>document.getElementById(id)
 const finder=el('finder'),input=el('query'),list=el('matches'),reader=el('reading')
 const library={by:'归还记录',name:'阅览室的书',clock:'16:20',quote:'系统显示已归还，读者在书架上没找到书。',
   context:'归还登记在前，分拣车到书架还有一段路。'}
 const groups=[
   ['工单','派工单','维修单','报修单'],['补开','补单','再开一张','重开'],
   ['不用补','不必补','无需补','不用再开','不用重新开'],['查到','查出','找到'],
   ['台账','台帐','登记簿'],['报修','报休'],['有单','有工单','工单'],
   ['复发','又漏','再次漏水','又坏了'],['结案','已结','结单','旧单'],
   ['昨天','前一天','昨日'],['今天','当天','今日'],['分机','回电','电话'],
   ['接单人','接手人','谁接','谁接手','谁负责'],['空着','空白','空的','没填'],
   ['已派','派出去','派了'],['归还','还书','还了书'],['书架','架上']
 ]
 const labels={title:'题名',claim:'判断',objection:'异议'}
 const numbers=s=>s.match(/\d+/g)||[]
 const clean=s=>s.toLowerCase().replace(/[\s，。！？、：；“”「」]/g,'')
 const pairs=s=>Array.from({length:s.length-1},(_,i)=>s.slice(i,i+2))
 function matcher(query,exact){
   const q=clean(query),digits=numbers(query)
   const clues=groups.filter(group=>group.some(word=>q.includes(word)))
   const required=q.match(/\d+(?:室|楼|号)|必须|一定|也要|不能|不必|无需|不[用要]|没[有见]|未派/g)||[]
   const grams=[...new Set(pairs(q))]
   return text=>{
     if(!text||!digits.every(num=>numbers(text).includes(num)))return
     if(text.includes(query))return {weight:100,words:[query]}
     if(exact||!q)return
     const t=clean(text)
     if(t.includes(q))return {weight:90,words:[]}
     if(required.some(w=>!t.includes(w)&&!clues.some(g=>g.some(a=>a.includes(w))&&g.some(a=>t.includes(a)))))return
     if(q.includes('没有')&&!q.includes('有没有')&&!t.replaceAll('有没有','').includes('没有'))return
     const terms=clues.map(group=>group.find(word=>t.includes(word))).filter(Boolean)
     const shared=grams.filter(g=>t.includes(g))
     const single=clues.some(group=>group.includes(q))
     if(!terms.length&&!shared.length)return
     if(terms.length&&terms.length===clues.length&&(single||terms.length>=2||digits.length))
       return {weight:65+Math.min(15,shared.length),words:terms}
     if(shared.length>=2&&(shared.length/grams.length>=.35||terms.length>=2))
       return {weight:40+Math.min(15,shared.length),words:shared}
   }
 }
 const edition=v=>v?'第 '+v+' 版':'工作稿'
 let docs=[],hits=[],view
 function collect(){
   docs=[]
   const sources=new Set()
   notes.forEach((note,i)=>{
     function append(d,v){
       docs.push({i,v,title:title(d),tag:edition(v),old:v>0&&v<note.versions.length,
         rows:fields.map(field=>({field,label:labels[field],text:d[field]}))})
     }
     note.versions.forEach((d,j)=>append(d,j+1))
     if(revised(note)&&fields.some(f=>note.draft[f].trim()))append(note.draft,0)
     const src=note.source
     if(!src)return
     if(src.passages){
       for(const part of src.passages){
         const identity=JSON.stringify([part.id,part.text])
         if(sources.has(identity))continue
         sources.add(identity)
         docs.push({i,v:0,title:part.citation,tag:'教材',source:true,passage:part,
           rows:[{field:'text',text:part.text},{field:'citation',text:part.citation}]})
       }
       return
     }
     const rows=[['quote',src.by],['audio','录音'],['context','材料'],['line',src.from],['name','来源'],['clock','时间']]
     for(const [field,label] of rows){
       const identity=JSON.stringify([src.name,src.clock,label,field,src[field]])
       if(!src[field]||sources.has(identity))continue
       sources.add(identity)
       docs.push({i,v:0,title:src.name,tag:label,source:true,rows:[{field,label,text:src[field]}]})
     }
   })
 }
 function find(){
   const q=view.q.trim()
   const terms=view.exact?[q]:q.split(/\s+/)
   const queries=terms.map(term=>({term,test:matcher(term,view.exact)}))
   const found=[]
   for(const doc of docs){
     if(view.scope==='old'&&!doc.old||view.scope==='source'&&!doc.source)continue
     if(!q&&doc.source&&view.scope!=='source')continue
     // A remembered source or title can qualify a separate fragment, e.g. 西楼 315.
     // All remaining terms must be found in one field, never stitched across revisions.
     const context=[doc.title,notes[doc.i].source?.name,doc.tag]
     const fragments=queries.filter(({term})=>!context.some(value=>value?.includes(term)))
     const tests=fragments.length?fragments:queries
     let best
     for(const row of doc.rows){
       if(!row.text||!q&&row.field==='title'&&doc.rows.slice(1).some(r=>r.text))continue
       const scores=q?tests.map(({test})=>test(row.text)):[{weight:1,words:[]}]
       if(scores.some(m=>!m))continue
       const weight=Math.min(...scores.map(m=>m.weight))
       if(!best||weight>best.weight)best={...doc,...row,weight,words:scores.flatMap(m=>m.words)}
     }
     if(best)found.push(best)
   }
   // Reused passages take one place in the list. Prefer the latest saved wording.
   const unique=new Map()
   for(const hit of found){
     const k=JSON.stringify([hit.i,hit.source,hit.field,hit.text])
     if(!unique.has(k)||hit.v>unique.get(k).v)unique.set(k,hit)
   }
   return [...unique.values()].sort((a,b)=>b.weight-a.weight||b.v-a.v)
 }
 function marked(parent,text,words){
   const spans=words.map(w=>[text.indexOf(w),w.length]).filter(a=>a[0]>=0).sort((a,b)=>a[0]-b[0])
   let end=0
   for(const [start,len] of spans){
     if(start<end)continue
     parent.append(text.slice(end,start))
     put(parent,'mark',text.slice(start,start+len))
     end=start+len
   }
   parent.append(text.slice(end))
 }
 function remember(){
   history.replaceState({...history.state,find:view},'')
 }
 function open(i,version,excerpt){
   remember()
   go(i,version,excerpt)
 }
 function heading(parent,label,action,fn){
   const row=put(parent,'div','')
   row.className='meta'
   put(row,'small',label)
   if(action)button(row,action,fn)
 }
 function related(parent,hit){
   const box=put(parent,'div','')
   box.className='relations'
   const add=(label,i,v)=>button(box,label+'　'+title(current(i,v))+' · '+edition(v),()=>open(i,v)).className='ref'
   for(const r of current(hit.i,hit.v).refs)add('引用',r.id,r.v)
   if(hit.v)notes.forEach((note,i)=>note.versions.forEach((d,j)=>{
     if(d.refs.some(r=>r.id===hit.i&&r.v===hit.v))add('被引用',i,j+1)
   }))
   if(hit.i>1||!hit.v||hit.v>[2,1][hit.i])return
   const extra=put(box,'details','')
   put(extra,'summary','换个场景看看')
   put(extra,'p',library.name+'　'+library.quote)
   put(extra,'a','翻开《借阅台的一天》').href='reading-room.html?from=search'
   const why=put(extra,'details','')
   put(why,'summary','为什么放在一起？')
   put(why,'p',hit.i===1?'派出到接手，归还到上架，各隔着一步。缺了下一步的记录，事情可能还在途中。':
     '西楼在清单里找不到报修，读者在架上找不到已归还的书。两边各该往哪里查？')
   button(extra,'记下我的看法',()=>{
     const existing=notes.findIndex(n=>n.source?.name===library.name&&n.draft.refs.some(r=>r.id===hit.i&&r.v===hit.v))
     if(existing>=0){open(existing,0);return}
     const fresh=page(library)
     fresh.draft.refs.push({id:hit.i,v:hit.v})
     notes.push(fresh)
     save()
     open(notes.length-1,0)
     el('title').focus()
   }).className='compare'
 }
 function preview(){
   reader.replaceChildren()
   const hit=hits[view.at]
   if(!hit)return
   if(hit.passage){
     heading(reader,'摘录','回到原页',()=>{
       location.href='reading-room.html?from=search#'+encodeURIComponent(hit.passage.id)
     })
     marked(put(reader,'p',''),hit.passage.text,hit.words)
     button(reader,'看笔记',()=>open(hit.i,0,{source:true}))
     return
   }
   const versions=notes[hit.i].versions
   const range=hit.words.find(w=>hit.text.includes(w))
   const start=range?hit.text.indexOf(range):0
   const target=hit.source?{source:true}:{field:hit.field,start,end:range?start+range.length:0}
   const label=hit.source?(hit.field==='clock'?hit.title:notes[hit.i].source.clock):hit.old?'当时的'+hit.label:hit.label
   heading(reader,label,hit.source?'看出处':'打开笔记',()=>open(hit.i,hit.v,target))
   const body=hit.source?null:current(hit.i,hit.v)
   const main=put(reader,'h1','')
   marked(main,hit.text,hit.words)
   if(body&&hit.field!=='claim'&&body.claim)put(reader,'p',body.claim)
   if(hit.old){
     const latest=versions.at(-1)
     const change=put(reader,'div','')
     change.className='section'
     heading(change,'最近保存 · '+edition(versions.length),'查阅这版',()=>open(hit.i,versions.length))
     if(latest.title!==body.title)put(change,'h2',latest.title)
     if(latest.objection&&latest.objection!==body.objection)put(change,'p',latest.objection)
     if(latest.claim&&latest.claim!==body.claim)put(change,'p',latest.claim)
   }
   if(!hit.source)related(reader,hit)
 }
 function choose(index){
   view.at=index
   Array.from(list.children).forEach((row,j)=>row.setAttribute('aria-current',String(index===j)))
   preview()
   remember()
 }
 function search(reset=true){
   view.q=input.value
   if(reset)view.at=0
   hits=find()
   list.replaceChildren()
   for(const b of finder.querySelectorAll('[data-exact]'))b.setAttribute('aria-pressed',String(Boolean(+b.dataset.exact)===view.exact))
   for(const b of finder.querySelectorAll('[data-scope]'))b.setAttribute('aria-pressed',String(b.dataset.scope===view.scope))
   if(!hits.length){
     put(list,'p','没找到匹配的内容')
     if(view.exact||view.scope!=='all')button(list,'在全部内容里近似查找',()=>{view.scope='all';view.exact=false;search()})
   }
   hits.forEach((hit,j)=>{
     const caption=hit.field==='title'&&notes[hit.i].source?notes[hit.i].source.name:hit.title
     const row=button(list,caption,()=>choose(j))
     const description=[hit.tag]
     if(hit.old)description.push(hit.field==='title'?'旧标题':'旧稿')
     if(view.q.trim()&&hit.weight<90)description.push('近似')
     put(row,'small',description.join('　'))
   })
   choose(hits[view.at]?view.at:0)
 }
 function show(){
   const on=location.hash==='#find'
   finder.hidden=!on
   document.querySelector('header').hidden=on
   document.querySelector('main').hidden=on
   if(!on)return false
   closeMenus()
   collect()
   view=history.state?.find||{q:'有单就不用补',scope:'all',exact:false,at:0}
   input.value=view.q
   search(false)
   window.scrollTo(0,history.state?.y||0)
   return true
 }
 function launch(){
   if(finder.hidden){
     if(fields.includes(document.activeElement.id))document.activeElement.blur()
     history.replaceState({...history.state,y:scrollY,open:!!el('source').querySelector('details[open]')},'')
     history.pushState({back:true,find:{q:'',scope:'all',exact:false,at:0}},'','#find')
     show()
   }
   input.select()
 }
 function leave(){
   if(history.state?.back)history.back()
   else {history.replaceState(null,'',address(0));render()}
 }
 el('find').onclick=launch
 el('leave').onclick=leave
 input.oninput=e=>{if(!e.isComposing)search()}
 input.oncompositionend=()=>search()
 for(const b of finder.querySelectorAll('[data-exact]'))b.onclick=()=>{view.exact=Boolean(+b.dataset.exact);search()}
 for(const b of finder.querySelectorAll('[data-scope]'))b.onclick=()=>{view.scope=b.dataset.scope;search()}
 document.addEventListener('keydown',e=>{
   if(e.isComposing)return
   if(e.ctrlKey&&e.key.toLowerCase()==='k'){e.preventDefault();launch();return}
   if(finder.hidden)return
   if(e.key==='Escape'){e.preventDefault();leave();return}
   if(!hits.length||e.target!==input&&!list.contains(e.target))return
   if(e.key==='Enter'&&e.target===input)reader.querySelector('button').click()
   if(e.key==='ArrowUp'||e.key==='ArrowDown'){
     e.preventDefault()
     choose(Math.min(hits.length-1,Math.max(0,view.at+(e.key==='ArrowUp'?-1:1))))
     const row=list.children[view.at]
     if(e.target!==input)row.focus({preventScroll:true})
     row.scrollIntoView({block:'nearest'})
   }
 })
 return {show}
})()

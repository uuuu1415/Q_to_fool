const $=id=>document.getElementById(id)
const ref=location.hash.slice(1)
const source=ref?JSON.parse(sessionStorage.getItem('qtfl-source23-'+ref)):{
 author:'甲',editor:'乙',edition:'讲稿 1 · 第 1 版',
 quote:'如果接车人只签了整车，我们怎么知道 0716 也在里面？'
}
if(!source)put($('paper'),'p','请从讨论重新选取引文。')
else run(source)

function run(src){
 const key='qtfl-citation23-'+(ref||'example')
 const paper=$('paper'),side=$('controls')
 const state=JSON.parse(sessionStorage.getItem(key))||{
   versions:[],notes:{},draft:{title:ref?'':'整车签收，能证明其中的每一册都到了吗？',
     before:ref?'':'0716 被排进了去三楼的第二车。值班员拿到一张整车交接单。',
     after:ref?'':'要确认这一册书到了哪里，还得看交接时按车登记，还是按册核对。',audience:'教师'}
 }
 const save=()=>sessionStorage.setItem(key,JSON.stringify(state))
 const roles=[src.editor+' · 编写',src.author+' · 引文','教师','访客']
 let person=0,selected=state.draft?0:state.versions.length
 const stage={waiting:'待'+src.author+'确认',approved:'已准许引用',live:'已发出',denied:'未同意引用',stopped:'引用已撤回'}
 const notes=()=>state.notes[roles[person]]||{}
 function button(parent,id,label,fn,main=false){
   const b=put(parent,'button',label)
   if(id)b.id=id
   if(main)b.className='primary'
   b.onclick=fn
   return b
 }
 function field(parent,type,id,label,value,write){
   const el=put(parent,type,'')
   el.id=id
   el.setAttribute('aria-label',label)
   if(type==='input')el.type='text'
   else el.rows=2
   el.placeholder=label
   el.value=value
   el.oninput=()=>{write(el.value);save()}
   return el
 }
 function check(id,name,label,value,change){
   const line=put(side,'label','')
   const el=put(line,'input','')
   el.type=name?'radio':'checkbox'
   el.id=id
   if(name)el.name=name
   el.checked=value
   el.onchange=()=>{change(el.checked);save()}
   line.append(label)
 }
 function quotation(parent,text,byline){
   const figure=put(parent,'figure','')
   put(figure,'blockquote',text)
   if(byline)put(figure,'figcaption',byline)
 }
 function back(){
   const link=put(side,'a',ref?'回到讨论':'打开两人讨论')
   link.href=ref?'duo.html?entry='+src.index+(src.discussion?'#'+src.discussion:''):'duo.html'
 }
 function update(v,status){
   if(status==='live'){
     const number=state.versions.filter(x=>x.audience===v.audience&&x.issue).length+1
     v.issue=(v.audience==='教师'?'教师稿 ':'公开稿 ')+number
   }
   v.status=status
   save()
   render()
 }
 function compose(){
   const draft=state.draft
   const valid=()=>$('request').disabled=!draft.title.trim()||!(draft.before.trim()||draft.after.trim())
   for(const [key,label] of [['title','题名'],['before','引文前'],['after','引文后']]){
     if(key==='after')quotation(paper,src.quote,src.author+' · 讨论原话')
     field(paper,key==='title'?'input':'textarea',key,label,draft[key],value=>{draft[key]=value;valid()})
   }
   put(side,'h2','给谁读')
   check('teacher','audience','任课教师',draft.audience==='教师',()=>draft.audience='教师')
   check('public','audience','公开给访客',draft.audience==='访客',()=>draft.audience='访客')
   put(side,'h2','引自讨论')
   put(side,'small',src.edition+' · '+src.author)
   button(put(side,'div',''),'request','请'+src.author+'过目',()=>{
     selected=state.versions.push({...draft,quote:src.quote,status:'waiting',names:[],copy:false})
     state.draft=null
     save()
     render()
   },true)
   valid()
   back()
 }
 function read(v){
   put(paper,'h1',v.title)
   if(v.before)put(paper,'p',v.before)
   quotation(paper,v.quote,v.names.at(-1))
   if(v.after)put(paper,'p',v.after)
 }
 function review(v){
   const allowed=['approved','live'].includes(v.status)
   const target=v.audience==='教师'?'仅任课教师':'公开给访客'
   put(side,'h2',(v.issue||target)+' · '+stage[v.status])
   if(person===1){
     if(v.status==='waiting'||allowed){
       const signature=put(side,'label','引文署名')
       signature.id='signature'
       signature.htmlFor='byline'
       const initial=v.names.at(-1)??v.pendingName??''
       const name=field(side,'input','byline','留空不署名',initial,value=>{
         v.pendingName=value
         paper.querySelector('figcaption')?.remove()
         if(value.trim())put(paper.querySelector('figure'),'figcaption',value.trim())
       })
       if(v.status==='waiting'){
         if(initial.trim())put(paper.querySelector('figure'),'figcaption',initial.trim())
         check('copy',null,'允许读者另存引文和署名',v.copy,x=>v.copy=x)
         const note=put(side,'small','另存的摘句在撤回后仍保留。')
         note.hidden=!v.copy
         $('copy').addEventListener('change',()=>note.hidden=!v.copy)
         const row=put(side,'div','')
         row.className='row'
         button(row,'allow','同意这一版',()=>{
           v.names.push(name.value.trim())
           delete v.pendingName
           update(v,'approved')
         },true)
         button(row,'deny','不同意',()=>update(v,'denied'))
       }else{
         const row=put(side,'div','')
         row.className='row'
         const rename=button(row,'rename','更新署名',()=>{
           v.names.push(name.value.trim())
           save()
           render()
         })
         rename.disabled=true
         name.oninput=()=>rename.disabled=name.value.trim()===initial
         button(row,'stop','撤回引用',()=>update(v,'stopped'))
         put(side,'small',v.copy?'撤回后，已存的摘句和署名仍保留。':'撤回后，这一版停止展示。')
       }
     }
     if(v.names.length>1){
       const d=put(side,'details','')
       put(d,'summary','署名记录')
       for(const n of v.names)put(d,'small',n||'未署名')
     }
   }else{
     if(v.status==='approved'||v.status==='live')put(side,'small',v.copy?'读者可另存引文和署名':'只读')
     const row=put(side,'div','')
     row.className='row'
     if(v.status==='approved')button(row,'release',v.audience==='教师'?'交给教师':'公开这一版',()=>update(v,'live'),true)
     if(!state.draft)button(row,'revise','另改一版',()=>{
       const {title,before,after,audience}=v
       state.draft={title,before,after,audience}
       selected=0
       save()
       render()
     })
   }
   back()
 }
 function reader(v){
   const live=v.status==='live'
   const n=notes()[selected]
   if(live)read(v)
   else put(paper,'p','这一版已停止展示。')
   put(side,'h2','我的笔记')
   if(n?.quote)quotation(side,n.quote,n.name)
   else if(live&&v.copy){
     button(side,'keep','另存引文和署名',()=>{
       const mine=state.notes[roles[person]]??={}
       mine[selected]={...n,quote:v.quote,name:v.names.at(-1)}
       save()
       render()
     })
   }
   field(side,'textarea','memo','记一笔',n?.text||'',text=>{
     const mine=state.notes[roles[person]]??={}
     mine[selected]={...mine[selected],text}
   })
   if(live&&v.audience==='教师'){
     button(side,'devices','双设备演练',()=>{
       const id=(ref||'example')+'-'+selected
       const note=notes()[selected]
       const sample={issue:v.issue,quote:v.quote,name:v.names.at(-1),copy:v.copy,
         text:note?.text||'',saved:note?.quote?{quote:note.quote,name:note.name}:null}
       sessionStorage.setItem('qtfl-seed24-'+id,JSON.stringify(sample))
       location.href='continuity.html#'+id
     })
   }
 }
 function visible(){
   return state.versions.map((_,i)=>i+1).filter(i=>{
     if(person<2)return true
     const v=state.versions[i-1]
     return v.audience===roles[person]&&(v.status==='live'||!!notes()[i])
   })
 }
 function render(){
   paper.replaceChildren()
   side.replaceChildren()
   const bar=$('versions')
   bar.replaceChildren()
   const options=visible()
   if(!person&&state.draft)options.push(0)
   if(!options.includes(selected))selected=options.at(-1)
   for(const i of options){
     const label=person>=2?state.versions[i-1].issue:i?'第 '+i+' 版':'草稿'
     const b=button(bar,null,label,()=>{selected=i;render()})
     b.setAttribute('aria-pressed',String(i===selected))
   }
   if(!options.length){
     put(paper,'p',person===1?'暂无待确认的引文。':'暂无讲义。')
     return
   }
   if(selected===0){compose();return}
   const v=state.versions[selected-1]
   if(person>=2)reader(v)
   else{read(v);review(v)}
 }
 roles.forEach((role,i)=>{
   const b=button($('roles'),'role'+i,role,()=>{
     person=i
     for(const el of $('roles').children)el.setAttribute('aria-pressed',String(el===b))
     render()
     window.scrollTo(0,0)
   })
   b.setAttribute('aria-pressed',String(i===person))
 })
 render()
}

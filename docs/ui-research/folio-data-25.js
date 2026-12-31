// 只取所选设备见过的版本。引文只能取自已另存副本。
function buildFolio(state,device){
 const d=state.devices[state.role]
 const rows=[]
 const revisions=[]
 function add(label,text,parents){
   rows.push({label,text,parents})
   return rows.length
 }
 for(let i=0;i<=d.seen;i++){
   const row=state.history[i]
   const parents=i?[revisions[i-1]]:[]
   if(row.before){
     const branch=add('整理前的本机稿',row.before.text,[revisions[row.before.base]])
     parents.push(branch)
   }
   revisions.push(add('第 '+(i+1)+' 版 · '+row.by,row.text,parents))
 }
 const base=revisions[d.base]
 let current=base
 if(d.text!==state.history[d.base].text)current=add(device+'未同步稿',d.text,[base])
 if(d.merge){
   const parents=[current,revisions[d.merge.against]]
   if(d.merge.previous!==undefined)parents.push(revisions[d.merge.previous])
   current=add('整理中',d.merge.text,[...new Set(parents)])
 }
 const source={issue:state.source.issue,status:!d.live?'撤回':d.online?'可读':'离线'}
 if(d.saved)source.saved={quote:d.saved.quote,name:d.saved.name||''}
 return {format:'qtfl-note/1',device,through:d.seen+1,current,rows,source}
}

// 外部文件只投影到只读视图。父项必须出现在当前项之前。
function parseFolio(value){
 const {format,device,through,current,rows,source}=value
 const check=ok=>{if(!ok)throw new Error('档案格式或版本关系有误')}
 const string=s=>typeof s==='string'
 check(format==='qtfl-note/1'&&['电脑','手机'].includes(device))
 check(Array.isArray(rows)&&rows.length>0&&current===rows.length)
 check(Number.isInteger(through)&&through>=1&&through<=current)
 const entries=rows.map(({label,text,parents},i)=>{
   check(string(label)&&string(text)&&Array.isArray(parents))
   check(parents.length<4&&(i===0?parents.length===0:parents.length>0))
   check(parents.every(n=>Number.isInteger(n)&&n>0&&n<=i)&&new Set(parents).size===parents.length)
   return {label,text,parents}
 })
 check(string(source.issue)&&['撤回','可读','离线'].includes(source.status))
 const origin={issue:source.issue,status:source.status}
 if(source.saved!==undefined){
   const {quote,name}=source.saved
   check(string(quote)&&string(name))
   origin.saved={quote,name}
 }
 return {format,device,through,current,rows:entries,source:origin}
}

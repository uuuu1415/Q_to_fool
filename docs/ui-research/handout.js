// 试读、独立讲义与两人讨论共享相同的正文和附表。
const exampleLecture={
 title:'0716 到三楼了吗？',
 body:'0716 已经跟第二车送到了三楼。\n\n交接栏还是空的，可能只是还没来得及签字。',
 ledger:true
}

function put(parent,tag,text){
 const el=document.createElement(tag)
 el.textContent=text
 parent.append(el)
 return el
}

function attach(parent){
 const figure=put(parent,'figure','')
 const table=put(figure,'table','')
 table.setAttribute('aria-label','分拣簿')
 const head=table.createTHead().insertRow()
 const row=table.createTBody().insertRow()
 for(const [name,value] of [['册号','0716'],['楼层','三楼'],['车次','第二车'],['交接签字','']]){
   put(head,'th',name)
   put(row,'td',value)
 }
 put(figure,'figcaption','据《借阅台的一天》第 13 页复原')
}

function paragraphParts(text){
 return text.split(/(\n[ \t]*\n+)/)
}

function makeArticle(v){
 const article=document.createElement('article')
 if(v.title.trim())put(article,'h1',v.title)
 if(v.ledger)attach(article)
 for(const paragraph of paragraphParts(v.body)){
   if(paragraph.trim())put(article,'p',paragraph)
 }
 return article
}

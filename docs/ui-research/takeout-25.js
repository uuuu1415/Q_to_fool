const $=id=>document.getElementById(id)
const actions=$('actions')
const example=buildFolio({
 role:0,source:{issue:'教师稿 1'},
 history:[
   {by:'起稿',text:'先核对 0716 的接收记录。'},
   {by:'手机',text:'整车签收后，书也可能被送进预约柜。'}
 ],
 devices:[{base:0,seen:1,text:'分拣簿只记了车次。三楼有没有逐册签收？',
   merge:{against:1,text:'先核对三楼接收的册号，再查预约柜的取书条。'},
   live:false,saved:{quote:'如果接车人只签了整车，我们怎么知道 0716 也在里面？',name:'青禾'}}]
},'电脑')
const fromDevice=location.search==='?device'
const local=fromDevice?JSON.parse(sessionStorage.getItem('qtfl-folio25')):example
$('back').href='continuity.html'+location.hash
function articleFor(data){
 const article=document.createElement('article')
 put(article,'h1','我的笔记')
 put(article,'small',data.device+' · 本机已收到第 '+data.through+' 版')
 for(let i=data.rows.length;i>0;i--){
   const row=data.rows[i-1]
   const section=put(article,'section','')
   section.id='entry-'+i
   put(section,'h2',row.label)
   put(section,'p',row.text||'（空白）')
   if(row.parents.length){
     const links=put(section,'small','来自')
     for(const n of row.parents){
       links.append('　')
       const a=put(links,'a',data.rows[n-1].label)
       a.href='#entry-'+n
     }
   }
 }
 const source=data.source
 const box=put(article,'section','')
 const status={撤回:'已撤回',离线:'离线时未核对',可读:'上次核对时可读'}
 put(box,'h2',source.issue+' · '+status[source.status])
 if(source.saved){
   put(box,'blockquote',source.saved.quote)
   put(box,'small',source.saved.name?'摘录时署名　'+source.saved.name:'摘录时未署名')
 }else put(box,'small','仅留出处')
 return article
}

function download(data,mime,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type:mime+';charset=utf-8'}))
 a.download=name
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function html(data){
 const doc=document.implementation.createHTMLDocument('我的笔记')
 doc.documentElement.lang='zh-CN'
 const charset=doc.createElement('meta')
 charset.setAttribute('charset','utf-8')
 doc.head.prepend(charset)
 doc.head.append(document.querySelector('meta[name=viewport]').cloneNode(),$('paperStyle').cloneNode(true))
 doc.body.append(articleFor(data))
 download('<!doctype html>\n'+doc.documentElement.outerHTML,'text/html','个人笔记.html')
}
function action(id,label,fn,main=false){
 const b=put(actions,'button',label)
 b.id=id
 b.onclick=fn
 if(main)b.className='primary'
}
function mode(id){
 $('message').textContent=''
 for(const view of ['preview','handoff','check'])$(view).hidden=id!==view
 $('preview').replaceChildren()
 $('passage').textContent=''
 $('selection').value=''
 $('pages').replaceChildren()
 actions.replaceChildren()
 $('private').setAttribute('aria-pressed',String(id==='preview'))
 $('choose').setAttribute('aria-pressed',String(id!=='preview'))
 window.scrollTo(0,0)
}
function preview(data,filename){
 mode('preview')
 $('preview').append(articleFor(data))
 put(actions,'h2',filename?'只读 · '+filename:fromDevice?'个人档案':'个人档案 · 示例')
 action('html','保存独立网页',()=>html(data),true)
 if(!filename)action('json','保存 JSON',()=>download(JSON.stringify(data,null,2),'application/json','个人笔记.json'))
 put(actions,'small',filename?'已在此页打开':'网页可离线阅读。JSON 保留各稿之间的关系。')
 $('choose').disabled=!!filename
}
function selectPage(i){
 $('selection').value=local.rows[i-1].text
 $('selection').setSelectionRange(0,0)
 $('pick').disabled=true
 Array.from($('pages').children).forEach(b=>b.setAttribute('aria-pressed',String(b.value===String(i))))
}
function choose(){
 mode('handoff')
 for(let i=local.rows.length;i>0;i--){
   const b=put($('pages'),'button',local.rows[i-1].label)
   b.value=i
   b.onclick=()=>selectPage(i)
 }
 selectPage(local.current)
 put(actions,'h2','交接选段')
 put(actions,'small','只保存选中的正文')
}
const field=$('selection')
const selection=()=>field.value.slice(field.selectionStart,field.selectionEnd)
field.addEventListener('selectionchange',()=>{$('pick').disabled=!selection().trim()})
$('pick').onclick=()=>{
 const exact=selection()
 if(!exact.trim())return
 mode('check')
 $('passage').textContent=exact
 put(actions,'h2','纯文本')
 action('txt','保存选段',()=>download(exact,'text/plain','选段.txt'),true)
 action('again','重新选择',choose)
}
$('private').onclick=()=>preview(local)
$('choose').onclick=choose
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 try{
   const data=parseFolio(JSON.parse(await file.text()))
   preview(data,file.name)
 }catch{
   $('message').textContent='读回失败，请检查 JSON 格式和各稿的来源。'
 }
}
if(local)preview(local)
else{
 $('private').disabled=$('choose').disabled=true
 $('message').textContent='从笔记重新导出，或打开已有 JSON。'
}

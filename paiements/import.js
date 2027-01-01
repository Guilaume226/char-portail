// Traitement local uniquement. Les fichiers d'origine ne quittent pas ce navigateur.
'use strict';
window.CharImport=(()=>{
const clean=s=>String(s??'').replace(/[\u200B-\u200F\uFEFF]/g,'').trim().replace(/\s+/g,' ')
const fold=s=>clean(s).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/œ/g,'oe').replace(/æ/g,'ae').replace(/[^\p{L}\d]+/gu,' ').trim()
const key=s=>fold(s).split(' ').sort().join('')
function cents(s){
 const raw=clean(s).replace(/[€\s]/g,'').replace(/EUR$/i,'').replace(/,(?=\d+$)/,'.')
 if(!/^-?\d+(\.\d{1,2})?$/.test(raw)||Math.abs(+raw)>1000000)throw Error('Montant à vérifier, en euros avec deux décimales au maximum.')
 return Math.round(+raw*100)
}
function csv(text){
 text=text.replace(/^\uFEFF/,'').replace(/^sep=.\r?\n/i,'')
 const first=text.split(/\r?\n/)[0],sep=['\t',';',','].sort((a,b)=>first.split(b).length-first.split(a).length)[0]
 let rows=[],row=[],v='',q=false
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n'
  if(c==='"'&&(q||!v)){if(q&&text[i+1]==='"'){v+='"';i++}else q=!q}
  else if(!q&&(c===sep||c==='\n'||c==='\r')){
   row.push(clean(v)); v=''
   if(c!==sep){if(row.some(Boolean))rows.push(row); row=[]}
  }else v+=c
  if(rows.length>5000||row.length>512)throw Error('Fichier trop grand. Découper en lots.')
 }
 if(q)throw Error('Des guillemets sont mal fermés dans le fichier CSV.')
 return rows
}
function xlsx(bytes){
 let size=0
 const unpacked=fflate.unzipSync(bytes,{filter:o=>{
  if(!/^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/sheet\d+\.xml)$/.test(o.name))return false
  if((size+=o.originalSize)>32000000)throw Error('Classeur trop volumineux.')
  return true
 }})
 const xml=path=>{
  if(!unpacked[path])throw Error('Feuille Excel illisible. Utiliser un fichier XLSX ou CSV.')
  const s=new TextDecoder().decode(unpacked[path])
  if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('Document XML non accepté.')
  const doc=new DOMParser().parseFromString(s,'application/xml')
  if(doc.querySelector('parsererror'))throw Error('Le fichier Excel est endommagé.')
  return doc
 }
 const strings=t=>Array.from(t.getElementsByTagNameNS('*','t'),e=>e.textContent).join('')
 const ss=unpacked['xl/sharedStrings.xml']?Array.from(xml('xl/sharedStrings.xml').getElementsByTagNameNS('*','si'),strings):[]
 const sheet=Array.from(xml('xl/workbook.xml').getElementsByTagNameNS('*','sheet')).find(a=>!['hidden','veryHidden'].includes(a.getAttribute('state')))
 const rel=Array.from(xml('xl/_rels/workbook.xml.rels').getElementsByTagNameNS('*','Relationship')).find(x=>x.getAttribute('Id')===sheet?.getAttribute('r:id'))
 let path=rel?.getAttribute('Target')||'worksheets/sheet1.xml'
 const doc=xml(path.startsWith('/')?path.slice(1):'xl/'+path)
 let rows=[]
 for(const r of doc.getElementsByTagNameNS('*','row')){
  let values=[]
  for(const c of r.getElementsByTagNameNS('*','c')){
   const col=(c.getAttribute('r')?.match(/^[A-Z]+/)||[''])[0]
   const i=col?[...col].reduce((n,a)=>n*26+a.charCodeAt(0)-64,0)-1:values.length
   if(i>511)continue
   const t=c.getAttribute('t'),v=c.getElementsByTagNameNS('*','v')[0]?.textContent
   values[i]=clean(t==='s'?ss[Number(v)]:t==='inlineStr'?strings(c):v)
  }
  if(values.some(Boolean))rows.push(Array.from(values,v=>v||''))
  if(rows.length>5001)throw Error('Classeur trop grand. Découper en lots.')
 }
 return rows
}
async function fileRows(f){
 if(f.size>10000000)throw Error('Fichier trop grand (10 Mo maximum).')
 const bytes=new Uint8Array(await f.arrayBuffer())
 if(/\.xlsx$/i.test(f.name))return xlsx(bytes)
 if(!/\.(txt|csv|tsv)$/i.test(f.name))throw Error('Utiliser le format .xlsx, .csv ou .txt.')
 let text
 try{text=new TextDecoder(bytes[0]===255&&bytes[1]===254?'utf-16le':'utf-8',{fatal:true}).decode(bytes)}
 catch{text=new TextDecoder('windows-1252').decode(bytes)}
 return csv(text)
}
const headers={
 first:['prenom participant','prenom du participant','prenom joueur','prenom du joueur','prenom de l enfant','prenom enfant','prenom beneficiaire','prenom adherent','prenom du beneficiaire','first name','prenom'],
 last:['nom participant','nom du participant','nom joueur','nom du joueur','nom de l enfant','nom enfant','nom beneficiaire','nom adherent','nom du beneficiaire','last name','nom'],
 whole:['nom et prenom du participant','nom prenom participant','prenom nom participant','participant','joueur','nom complet','prenom nom','nom prenom','nom et prenom','prenom et nom','nom et prenom du joueur'],
 ticket:['numero de billet','n de billet','numero billet','id billet','reference billet','id du billet'],
 tx:['reference transaction','reference de transaction','reference de la transaction','id transaction','numero de transaction','reference paiement','reference de paiement','reference du paiement','numero de paiement','id paiement','reference'],
 order:['reference commande','reference de la commande','numero de commande','id commande'],
 state:['statut du paiement','statut paiement','etat du paiement','statut de la commande','statut commande','statut','etat','status'],
 net:['montant net paye','montant net encaisse','montant percu net'],
 amount:['montant paye','montant du paiement','montant paiement','montant regle','montant encaisse','montant verse','montant tarif','montant du tarif','montant','prix','somme'],
 promo:['montant code promo','reduction','montant de la reduction'],
 refund:['montant rembourse','remboursement','montant du remboursement','total rembourse']
}
function mapping(row,strict=false){
 const h=row.map(fold)
 const find=list=>list.map(x=>h.indexOf(x)).find(n=>n>=0)??-1
 const m=Object.fromEntries(Object.entries(headers).map(([k,v])=>[k,find(v)]))
 if(strict){
  for(const k of ['first','last'])if(['prenom','nom','first name','last name'].includes(h[m[k]])&&m.whole>=0)m[k]=-1
 }
 return m
}
function nameRow(r,m){
 const parts=clean([r[m.first],r[m.last]].filter(Boolean).join(' '))
 return m.whole>=0?clean(r[m.whole]):parts
}
function names(rows){
 if(!rows.length)return []
 const m=mapping(rows[0]),has=m.first>=0||m.last>=0||m.whole>=0
 if(!has&&rows[0].some(s=>/payeur|parent|mail|acheteur|commande|montant/.test(fold(s))))throw Error('Aucune colonne joueur identifiée. Utiliser une liste « Prénom » et « Nom ».')
 return (has?rows.slice(1):rows).map(r=>has?nameRow(r,m):r.slice(0,2).join(' ')).map(cleanName).filter(Boolean)
}
function cleanName(s){
 return clean(s).replace(/^[^\p{L}]+/u,'').replace(/[^\p{L})]+$/u,'').replace(/\s*[(\[]\s*(gb|gardien|gk|g)\s*[\])]?$/i,'').replace(/\s*(?:\.\.\.|…).*$/,'').trim()
}
const parseState=s=> {
 s=fold(s)
 if(/annul|refus|echou|echec|cancel|rejet/.test(s))return 'cancel'
 if(/rembours|refund/.test(s))return /partiel|partial/.test(s)?'partial_refund':'refund'
 if(/^(paye partiellement|paiement partiel|valide[es]*|paye[es]*|accepte[es]*|effectue[es]*|autorise[es]*|encaisse[es]*|paid|success|regle[es]*|confirme[es]*|partiel|partiellement paye|authorized)$/.test(s))return 'ok'
 return 'hold'
}
function hello(rows,override={}){
 const row=rows[0]||[], m={...mapping(row,true),...override}, h=row.map(fold)
 const refKind=m.ticket>=0?'ticket':m.tx>=0?'tx':'order'
 if(m[refKind]<0||Math.max(m.net,m.amount)<0)throw Error('Identifier les colonnes de référence et de montant.')
 const tarif=/tarif|prix/.test(h[m.amount]), prefix={ticket:'B:',tx:'T:',order:'C:'}[refKind]
 const seen=new Map(),output=[];let identical=0
 for(const [i,r] of rows.slice(1).entries()){
  const raw=clean(r[m[refKind]]).toUpperCase()
  if(!/^[A-Z0-9_./-]{1,120}$/.test(raw))throw Error('Ligne '+(i+2)+' · Référence absente ou invalide.')
  let state=parseState(r[m.state]),net=null,warn=''
  try{
   const discount=tarif&&r[m.promo]?Math.abs(cents(r[m.promo])):0
   const refund=r[m.refund]?Math.abs(cents(r[m.refund])):0
   const gross=m.net>=0?cents(r[m.net]):cents(r[m.amount])-discount
   net=m.net>=0?gross:gross-refund
   if(gross<0&&refund===0&&!['cancel','hold'].includes(state)){state='debit';net=gross}
   else if(state==='cancel'){net=0}
   else if(state==='partial_refund'&&(!refund&&m.net<0)){state='hold';warn='Renseigner le net après remboursement'}
   else if(net<0){state='hold';warn='Remboursement à vérifier'}
   else if((refund>0||state==='partial_refund')&&state!=='hold')state=net?'partial_refund':'refund'
   else if(state==='refund'){net=0}
  }catch{warn='Montant illisible';state='hold'}
  if(state==='hold'){warn=warn||'Statut à vérifier';net=0}
  const item={ref:prefix+raw,name:nameRow(r,m),state,net,original:clean(r[m.state]),warn}
  if(seen.has(item.ref)){
   if(refKind==='order'||JSON.stringify(seen.get(item.ref))!==JSON.stringify(item))throw Error('Référence répétée '+raw+' avec plusieurs lignes. Choisir des identifiants distincts par billet ou mouvement.')
   identical++;continue
  }
  seen.set(item.ref,item);output.push(item)
 }
 return {rows:output,refKind,tarif:tarif&&m.net<0,identical,ambiguous:!['first','last','whole'].some(k=>/participant|joueur|enfant|beneficiaire|adherent/.test(h[m[k]]||''))}
}
function extractDate(filename){
 const a=filename.match(/\d{2}[_-]\d{2}[_-]\d{4}/g)?.at(-1)
 return a?a.split(/[_-]/).reverse().join('-'):''
}
// Repère le bandeau vert « Présents » puis écarte les portraits et les menus de la zone lue.
function autoCrop(canvas){
 const {width:w,height:h}=canvas
 const pixels=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data
 let best=0,left=0,right=0,top=0
 for(let y=0;y<h*.65;y+=2){
  let x0=0
  for(let x=0;x<w;x++){
   const k=4*(y*w+x),r=pixels[k],g=pixels[k+1],b=pixels[k+2]
   if(!(g>210&&g-r>5&&g-b>1&&g-r<56)){x0=x+1;continue}
   if(x-x0>best){best=x-x0;left=x0;right=x;top=y}
  }
 }
 if(best>Math.max(100,w*.15)){
  const x=left+best*.198, end=right-best*.123, start=Math.min(h*.85,top+best*.14)
  // Les pourcentages conservent une précision suffisante sur une capture d’écran large.
  return [100*x/w,100*start/h,100*end/w,100].map(v=>w<550?Math.round(v):Math.round(v*10)/10)
 }
 return [0,0,100,100]
}
async function photo(file){
 if(file.size>18000000)throw Error('Capture trop volumineuse.')
 const img=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),ratio=Math.min(1,2700/img.width,4200/img.height)
 canvas.width=img.width*ratio;canvas.height=img.height*ratio
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
 return {canvas,box:autoCrop(canvas)}
}
async function ocr(photos,progress,details=false){
 const url=x=>new URL('vendor/'+x,location.href).href
 let worker
 try{
  worker=await Tesseract.createWorker('fra',1,{workerPath:url('worker.min.js'),corePath:url('tesseract-core-lstm.wasm.js'),langPath:url('').replace(/\/$/,''),gzip:false,workerBlobURL:false,cacheMethod:'none',logger:m=>{if(m.status==='recognizing text')progress(Math.round(100*m.progress)+' %')}})
  await worker.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'300'})
  const result=[]
  for(const {canvas,box} of photos){
   const [x,y,x2,y2]=box.map((n,i)=>n*(i%2?canvas.height:canvas.width)/100)
   const w=x2-x,h=y2-y
   if(w<32||h<25)throw Error('Agrandir la zone à lire.')
   const c=document.createElement('canvas'),z=Math.min(3,2400/w,5200/h)
   c.width=w*z+32;c.height=h*z+32
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
   ctx.filter='grayscale(100%) contrast(100%)';ctx.drawImage(canvas,x,y,w,h,16,16,w*z,h*z)
   const {data}=await worker.recognize(c,{}, {text:true,blocks:true})
   const lines=data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines))||[]
   const detected=lines.length?lines:data.text.split(/\r?\n/).map(text=>({text,confidence:0}))
   for(const line of detected){
    const name=cleanName(line.text),norm=fold(name)
    if(/^(absents?|incertains?|non convoques?|indisponibles?|sans reponse|en attente)( |$)/.test(norm))break
    if(!name||name.length<3||/^(presents?|convoques?|participants?|joueurs?|gardiens?|disponibles?)( |$)/.test(norm))continue
    const uncertain=line.confidence<78||line.words?.some(w=>w.confidence<60)
    let sample=''
    if(details&&line.bbox){
     const {x0,y0,x1,y1}=line.bbox
     const w0=Math.min(c.width-x0+4,x1-x0+14),h0=y1-y0+10
     if(w0>0&&h0>0){
      const f=document.createElement('canvas'),scale=Math.min(1,620/w0,70/h0)
      f.width=Math.round(w0*scale);f.height=Math.round(h0*scale)
      f.getContext('2d').drawImage(c,x0-5,y0-5,w0,h0,0,0,f.width,f.height)
      sample=f.toDataURL();f.width=0
     }
    }
    result.push(details?{name,uncertain,sample}:name)
   }
   c.width=0
  }
  return result
 }finally{if(worker)await worker.terminate()}
}
return {clean,cleanName,fold,key,cents,csv,xlsx,fileRows,names,mapping,hello,extractDate,photo,ocr}
})()

// Lecture locale des listes de joueurs. Ne conserve ni les coordonnées ni les licences.
'use strict';
window.CharRoster=(()=>{
 const I=window.CharImport
 const plausible=s=>s.length>=3&&s.length<=120&&/^[\p{L}\p{M}’' .‐‑–-]+$/u.test(s)&&I.fold(s).includes(' ')&&!/^(nom|prenom|joueur|effectif|liste des|liste de|responsable|date de|equipe|officiels?|entraineur|total|coach|signature|roster|page|licence|feuille de|numero|club de|tournoi)( |$)/.test(I.fold(s))
 const presence=s=>['present','presente','presents','oui','yes','present confirme','participe','inscrit','inscrite','confirmed','attending','present a l evenement','true','1','x','ok'].includes(I.fold(s))||['✔','✓','✅','☑'].includes(I.clean(s))
 const excluded=s=>['absent','absente','non','no','indisponible','non convoque','incertain','absent excuse','en attente','0','false','sans reponse'].includes(I.fold(s))
 const ignore=s=>/^(entraineur|coach|manager|officiel|parent|accompagnateur|arbitre|dirigeant|responsable|staff|benevole|admin|medecin|kine)( |$)/.test(I.fold(s))
 function mapping(header){
  const h=header.map(s=>I.fold(s).replace(/ (obligatoire|du membre|du pratiquant|du licencie|du sportif|du patineur|du joueur|membre|pratiquant|licencie|sportif|player)$/,''))
  const m=I.mapping(h)
  if(m.first<0)m.first=h.findIndex(s=>['firstname','given name','forename'].includes(s))
  if(m.last<0)m.last=h.findIndex(s=>['lastname','surname','family name','nom de famille'].includes(s))
  if(m.whole<0)m.whole=h.findIndex(s=>['membre','nom complet du membre','licencie','nom s et prenom s','pratiquant','player','name','full name','athlete','sportif','nom et prenom joueur','noms prenoms','noms et prenoms','identite'].includes(s))
  if(m.last>=0&&m.first>=0)m.whole=-1
  m.role=h.findIndex(s=>/^(role|fonction|statut dans l equipe|poste|type de membre|position)$/.test(s))
  m.status=h.findIndex(s=>/^(presence|presence au tournoi|participation|reponse|statut de presence|statut de participation|attendance|present|presence a l evenement)$/.test(s))
  return m
 }
 function fromRows(rows){
  if(!rows.length)throw Error('La liste est vide.')
  if(rows.slice(0,20).some(r=>r.some(h=>/^(numero de billet|reference commande|nom payeur|email payeur|reference transaction|montant tarif|montant paye)$/.test(I.fold(h))))){
   throw Error('Ce fichier semble contenir des paiements. Dépose-le dans la zone HelloAsso.')
  }
  let index=-1,m
  for(const [i,row] of rows.slice(0,30).entries()){
   const candidate=mapping(row)
   if(candidate.whole>=0||candidate.first>=0||candidate.last>=0){
    index=i;m=candidate
    if(candidate.last>=0&&candidate.first>=0||candidate.whole>=0)break
   }
  }
  if(index<0){
   if(rows.some(r=>r.length>2))throw Error('Colonnes non reconnues. Utilise les en-têtes Prénom et Nom ou colle une liste de noms.')
   return {entries:rows.map(r=>({name:I.cleanName(r.join(' ')),marks:{}})).filter(o=>plausible(o.name)),columns:[],status:-1}
  }
  const header=rows[index],data=rows.slice(index+1)
  const columns=[]
  header.forEach((s,j)=>{
   if(!s||[m.first,m.last,m.whole,m.role].includes(j)||/mail|adresse|tel|licence|parent|age|naissance|id |montant|sexe|mobile|contact/.test(I.fold(s)))return
   const values=data.map(r=>r[j]).filter(Boolean)
   if(j===m.status||values.some(v=>presence(v))&&values.every(v=>presence(v)||excluded(v)||I.clean(v).length<20)){
    columns.push({i:j,label:s.slice(0,80)})
   }
  })
  const entries=[]
  for(const r of data){
   if(m.role>=0&&ignore(r[m.role]))continue
   const name=I.cleanName(m.whole>=0?r[m.whole]:[r[m.first],r[m.last]].filter(Boolean).join(' '))
   if(!plausible(name))continue
   entries.push({name,marks:Object.fromEntries(columns.map(c=>[c.i,presence(r[c.i])]))})
  }
  return {entries,columns,status:m.status}
 }
 // Aligne les mots d'une même ligne selon leurs positions dans le document.
 async function pdf(file){
  if(file.size>15000000)throw Error('Le PDF dépasse 15 Mo.')
  const lib=await import('./vendor/pdf.min.js')
  lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdf.worker.min.js',location.href).href
  const task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useWorkerFetch:false,disableFontFace:true,useSystemFonts:true,stopAtErrors:false})
  const entries=[]
  try{
   const doc=await task.promise
   if(doc.numPages>16)throw Error('Choisis un roster de 16 pages au maximum.')
   for(let p=1;p<=doc.numPages;p++){
    const page=await doc.getPage(p),text=await page.getTextContent(),lines=[]
    const words=text.items.filter(x=>x.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5])
    for(const word of words){
     const y=word.transform[5]
     if(!lines.length||Math.abs(lines.at(-1).y-y)>3)lines.push({y,words:[]})
     lines.at(-1).words.push(word)
    }
    const rows=lines.map(l=>{
     const cells=[]
     for(const w of l.words.sort((a,b)=>a.transform[4]-b.transform[4])){
      const x=w.transform[4],last=cells.at(-1)
      if(last&&x-last.end<Math.max(4,w.height*.68)){
       last.text+=(x-last.end>1?' ':'')+w.str;last.end=x+w.width
      }else cells.push({x,end:x+w.width,text:w.str})
     }
     return cells.map(c=>I.clean(c.text))
    })
    let stop=rows.findIndex(row=>/^(staff|officiels|encadrement|entraineurs|dirigeants|accompagnateurs)( |$)/.test(I.fold(row.join(' '))))
    const data=stop<0?rows:rows.slice(0,stop)
    if(!data.length)continue
    let structured
    try{structured=fromRows(data)}catch{}
    if(structured?.entries.length){entries.push(...structured.entries);continue}
    for(const r of data){
     const cols=r.map(s=>s.replace(/^\s*(?:\d+[.)-]?\s+)+/,'').replace(/\s+\d.*$/,'').replace(/\s+\b(?:GB|GK|D|A|C|G|F|DEF|ATT)\b$/,'').trim())
        .filter(s=>s.length>1&&!/[@\d]/.test(s)&&!ignore(s))
     const name=I.cleanName(cols.slice(0,2).join(' '))
     if(plausible(name))entries.push({name,marks:{}})
    }
   }
  }finally{await task.destroy()}
  if(!entries.length)throw Error('Aucun nom lisible dans ce PDF. Pour un document scanné, dépose une capture de la colonne des noms.')
  return {entries,columns:[],status:-1}
 }
 async function file(f){
  const result=/\.pdf$/i.test(f.name)?await pdf(f):fromRows(await I.fileRows(f))
  if(!result.entries.length)throw Error('Aucun nom complet détecté. Vérifie les colonnes Nom et Prénom ou colle la liste.')
  if(result.entries.length>1000)throw Error('Limite de 1 000 joueurs. Utilise l’effectif de la catégorie.')
  return result
 }
 function distance(s,t){
  if(Math.abs(s.length-t.length)>2)return 3
  let row=Array.from({length:t.length+1},(_,i)=>i)
  for(let i=1;i<=s.length;i++){
   const next=[i]
   for(let j=1;j<=t.length;j++)next.push(Math.min(next[j-1]+1,row[j]+1,row[j-1]+(s[i-1]===t[j-1]?0:1)))
   if(Math.min(...next)>2)return 3
   row=next
  }
  return row[t.length]
 }
 function suggest(name,refs){
  const k=I.key(name)
  if(!k||k.length<4||k.length>65)return []
  const exact=refs.filter(v=>I.key(v)===k)
  if(exact.length)return exact.slice(0,3)
  const max=k.length<9?1:2
  return refs.filter(v=>distance(k,I.key(v))<=max||distance(I.fold(name),I.fold(v))<=max).slice(0,3)
 }
 return {fromRows,file,plausible,suggest}
})()


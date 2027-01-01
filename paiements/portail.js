// Intégration progressive du module. Les autres tuiles restent disponibles même si le SQL manque.
'use strict';
window.PayPortal=(()=>{
 const by=id=>document.getElementById(id)
 let cached=null, uid=null, token=0, client, opened=false
 const node=(t,v,c)=>{const a=document.createElement(t);if(v!=null)a.textContent=v;if(c)a.className=c;return a}
 const button=(t,f)=>{const b=node('button',t);b.type='button';b.onclick=f;return b}
 const roles={re:'Responsable d’équipe',ha:'Responsable HelloAsso',tournois:'Commission Tournois',tresorier:'Trésorier',admin:'Administrateur Paiements'}
 const isPay=a=>a.id===cached?.me?.app||/\/paiements\/?$/i.test(a.url)||a.name.trim().toLowerCase()==='paiements'
 const wallet=()=>{const span=node('span',null,'emoji');const im=node('img');im.src='paiements/wallet.svg';im.alt='';span.append(im);return span}
 const seenKey=(id)=>'char.pay.read.'+uid+'.'+id
 const eq=(e,key)=>{try{return localStorage.getItem(seenKey(e.id))===key}catch{return false}}
 function alerts(){
  const place=by('payAlerts');place.replaceChildren();place.hidden=true
  if(!cached)return
  const list=node('div'),today=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'})
  let n=0
  for(const e of cached.events){
   if(e.state==='archived')continue
   const msg=[],t=e.totals
   if(e.last_batch&&Date.now()-Date.parse(e.last_batch)<7*864e5)msg.push('import '+e.last_source+' du '+new Date(e.last_batch).toLocaleDateString('fr-FR'))
   if(t.anomalies)msg.push(t.anomalies+' anomalie(s)')
   if(t.outside)msg.push(t.outside+' paiement(s) hors liste')
   if(e.state==='open'&&e.deadline&&t.remaining&&(Date.parse(e.deadline)-Date.parse(today))<=7*864e5)msg.push('échéance le '+e.deadline.split('-').reverse().join('/'))
   if(e.state==='closed'&&t.remaining)msg.push('clôturé avec un solde à régulariser')
   if(!msg.length)continue
   const key=e.revision+'-'+msg.length+'-'+(e.deadline&&today>=e.deadline?1:0)
   if(eq(e,key))continue
   const a=node('a',e.title+' · '+msg.join(' · ')+' ↗');a.href='paiements/#'+e.id
   const row=node('div');const hide=button('Lu',()=>{try{localStorage.setItem(seenKey(e.id),key)}catch{}row.remove();if(!list.children.length)place.hidden=true})
   row.append(a,hide);list.append(row);n++
  }
  if(n){const details=node('details');details.append(node('summary','Paiements · '+n+' événement(s) à consulter'),list);details.open=opened;details.ontoggle=()=>opened=details.open;place.append(details);place.hidden=false}
 }
 function reset(){
  ++token;cached=null;uid=null;opened=false
  by('payAlerts').replaceChildren();by('payAlerts').hidden=true;by('payRights').hidden=true
  if(by('payDialog')){by('payDialog').close();by('payDialog').remove()}
 }
 async function sync(db,user){
  client=db
  if(!user)return false
  if(user!==uid){reset();uid=user}
  const tick=++token
  let response
  try{response=await db.rpc('char_pay_read',{})}catch{}
  if(tick!==token)return false
  cached=response?.data?.me?.id===uid?response.data:null
  by('payRights').hidden=!cached?.me.roles.includes('admin')
  by('payRights').onclick=()=>manage()
  alerts()
  return !!cached
 }
 async function manage(preselect){
  if(!cached?.me.roles.includes('admin')){alert('Vérifier l’installation SQL et les droits Paiements.');return}
  const sup=cached.me.super
  const dlg=node('dialog');dlg.id='payDialog';document.body.append(dlg)
  const head=node('div',null,'bar');head.append(node('h3','Habilitations Paiements'),button('Fermer',()=>dlg.close()))
  const body=node('div','Chargement…'),feedback=node('p');feedback.setAttribute('role','status')
  dlg.append(head,body,feedback);dlg.onclose=()=>dlg.remove();dlg.showModal()
  const {data,error}=await client.rpc('char_pay_access',{})
  if(error){body.textContent=error.message;return}
  const list=data.filter(u=>!u.protected&&u.id!==uid&&(sup||!u.roles.includes('admin')))
  const selector=node('select');selector.setAttribute('aria-label','Membre du portail')
  for(const u of list)selector.add(new Option((u.name||'Compte')+' · '+u.id.slice(0,6)+(u.pending?' · en attente':''),u.id))
  body.replaceChildren()
  if(!list.length){body.textContent='Aucun autre compte modifiable. Les administrateurs du portail sont protégés.';return}
  if(preselect&&list.some(u=>u.id===preselect))selector.value=preselect
  else if(preselect){body.textContent='Compte protégé ou indisponible.';return}
  const fields=node('div')
  body.append(selector,fields)
  function draw(){
   const u=list.find(a=>a.id===selector.value)
   fields.replaceChildren();feedback.textContent=''
   const checks={}
   for(const [k,text] of Object.entries(roles)){
    if(k==='admin'&&!sup)continue
    const l=node('label'),c=node('input');c.type='checkbox';c.checked=u.roles.includes(k);checks[k]=c;l.append(c,text);fields.append(l)
   }
   function textField(label,values){const l=node('label',label),i=node('input');i.value=values.join(', ');l.append(i);fields.append(l);return i}
   const cats=textField('Catégories du responsable · U11, U13',u.categories),teams=textField('Équipes autorisées · vide pour toutes celles de ces catégories',u.teams)
   fields.append(node('p','Les rôles se cumulent. Sans rôle, la tuile est retirée. Les profils HelloAsso, Commission, Trésorier et Administrateur étendent la lecture à tous les événements.'))
   const save=button('Enregistrer les habilitations',async()=>{
    const split=v=>v.split(/[,;]/).map(x=>x.trim()).filter(Boolean)
    const r={roles:Object.keys(checks).filter(k=>checks[k].checked),categories:split(cats.value.toUpperCase()),teams:split(teams.value)}
    if(r.roles.includes('re')&&!r.categories.length){feedback.textContent='Renseigner au moins une catégorie.';return}
    if(!confirm((r.roles.length?'Enregistrer les droits de ':'Retirer les droits de ')+(u.name||u.id.slice(0,6))+(u.pending&&r.roles.length?' et valider sa demande de compte':'')+' ?'))return
    save.disabled=true
    try{
     const res=await client.rpc('char_pay_access',{p_target:u.id,p_rights:r})
     if(res.error)throw res.error
     dlg.close();await refresh();msg('Habilitations Paiements enregistrées.')
    }catch(err){feedback.textContent=err.message}finally{save.disabled=false}
   })
   fields.append(save)
  }
  selector.onchange=draw;draw()
 }
 return {isPay,wallet,reset,sync,manage,enabled:()=>!!cached}
})()


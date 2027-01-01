'use strict';
(()=>{
const I=window.CharImport,$=id=>document.getElementById(id),root=$('root'),modal=$('modal')
const states={draft:'Brouillon',open:'En cours',closed:'Clôturé',archived:'Archivé'}
const statuses={full:'Complet',missing:'Non retrouvé',partial:'Partiel',review:'À vérifier',wait:'En attente',outside:'Hors liste'}
const kinds=['Tournoi','Stage','Déplacement','Repas','Activité club','Autre']
const roles={admin:'Administrateur',re:'Responsable d’équipe',ha:'Responsable HelloAsso',tournois:'Commission Tournois',tresorier:'Trésorier'}
const txStates={ok:'Validé',partial_refund:'Remboursé en partie',refund:'Remboursé',cancel:'Annulé',hold:'À vérifier',debit:'Remboursement distinct'}
const actions={correct:'Ligne HelloAsso corrigée',save:'Fiche enregistrée',state:'Statut modifié',roster:'Import SportEasy',player:'Joueur enregistré',remove:'Joueur retiré',import:'Import HelloAsso',other:'Paiement hors HelloAsso',match:'Rapprochement revu',void:'Écriture annulée'}
const labels={manual:'Validé manuellement',exact:'Correspondance exacte',close:'Orthographe à vérifier',ambiguous:'Plusieurs possibilités',outside:'Hors liste',apart:'Hors liste confirmé',removed:'Joueur retiré',check:'À vérifier'}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const fr=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',minimumFractionDigits:2})
const eur=c=>fr.format((c||0)/100).replace(',00',''),amount=c=>c==null?'':(c/100).toFixed(2).replace('.',',')
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Paris'})
const date=s=>s?new Date(s.length===10?s+'T12:00:00Z':s).toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'}):'—'
const stamp=s=>s?new Date(s).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}):'—'
const split=s=>[...new Set(String(s||'').split(/[,;\n]/).map(I.clean).filter(Boolean))]
const btn=(a,t,c='',id='')=>`<button type="button" class="${c}" data-a="${a}" data-id="${esc(id)}">${esc(t)}</button>`
const input=(name,label,value='',attrs='')=>`<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`
const opts=(arr,v='')=>Object.entries(Array.isArray(arr)?Object.fromEntries(arr.map(x=>[x,x])):arr).map(([k,t])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(t)}</option>`).join('')
const sel=(name,label,arr,v='')=>`<label>${esc(label)}<select name="${name}">${opts(arr,v)}</select></label>`
const pill=(v,t)=>`<span class="pill ${v}">${esc(t||statuses[v]||states[v])}</span>`
const numberLabel=(n,t)=>n+' '+t+(n>1?'s':'')
const warn=t=>`<p class="notice">${esc(t)}</p>`
const icon=(name,size=22)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({wallet:'M21 8V6a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v11a2 2 0 0 0 2 2h17v-6 M2 7h17a2 2 0 0 1 2 2v1h-5a2 2 0 0 0 0 4h6v-4h-1',stats:'M3 3v18h18M8 16v-4m5 4V5m5 11V9',help:'M12 22A10 10 0 1 0 12 2a10 10 0 1 0 0 20M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01',reload:'M20 6v5h-5M4 18v-5h5M5 8a8 8 0 0 1 15 3M4 13a8 8 0 0 0 15 3',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-14 4h3m4 0h3m-10 3h3'})[name]}"/></svg>`
let db,me,events=[],current=null,tab='home',f={},filter='',q='',group='season',busy=false,refreshing=0,photos=[],paymentFile=null,batch=null,notifTimer,identity
const has=role=>me?.roles.includes(role),admin=()=>has('admin'),finance=()=>admin()||has('ha')
const editable=e=>admin()||has('re')&&(!e||e.categories.every(x=>me.categories.includes(x))&&(!me.teams.length||e.teams.every(x=>me.teams.includes(x))))
const live=e=>['open','draft'].includes(e.state),regular=p=>p.due>p.paid&&p.due>0
const debt=e=>e.totals.remaining||e.totals.anomalies||e.totals.outside
const due=e=>e.deadline&&e.state==='open'&&e.totals.remaining>0&&(Date.parse(e.deadline)-Date.parse(today()))/86400000<=7
const fresh=e=>e.extracted?'Extraction au '+date(e.extracted)+' · Import le '+stamp(e.imported):'En attente d’une première extraction HelloAsso'
const pct=t=>t.expected?Math.round((1-t.remaining/t.expected)*1000)/10:null
const percent=t=>pct(t)==null?'—':pct(t).toLocaleString('fr-FR',{maximumFractionDigits:1})+' %'
const progress=t=>`<progress aria-label="Part de l’attendu couverte" value="${pct(t)||0}" max="100"></progress>`
function say(t){clearTimeout(notifTimer);$('toast').hidden=false;$('toast').textContent=t;notifTimer=setTimeout(()=>$('toast').hidden=true,3200)}
function error(err){
 const message=err.message||String(err)
 const t=/duplicate key/i.test(message)?'Cette référence ou ce joueur existe déjà. Actualiser et contrôler le lot.':/failed to fetch/i.test(message)?'Connexion interrompue. Actualiser avant de réessayer.':message
 if(modal.open&&$('err')){$('err').textContent=t;$('err').scrollIntoView({block:'nearest'})}else say(t)
}
function close(){modal.close();$('body').replaceChildren();photos=[];paymentFile=null;batch=null}
function popup(title,html,form='',submit='Enregistrer',wide=false){
 $('modalHeading').textContent=title;modal.classList.toggle('wide',wide)
 $('body').innerHTML=form?`<form id="${form}">${html}<p id="err" role="alert"></p><div class="foot">${btn('close','Annuler','soft')}<button class="primary" type="submit">${esc(submit)}</button></div></form>`:html+'<p id="err" role="alert"></p>'
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
async function rpc(name,args={}){
 const {data,error}=await db.rpc('char_pay_'+name,args)
 if(error){if(/non autorisé|inaccessible|JWT|session expired/i.test(error.message))deny(error.message);throw Error(error.message)}
 return data
}
function deny(t){refreshing++;me=null;current=null;events=[];close();$('who').textContent='';$('nav').hidden=true;root.innerHTML=`<section class="panel empty"><h1>CHAR Paiements</h1><p>${esc(t)}</p><a class="primary button" href="../">Retour au portail</a></section>`}
async function load(id=location.hash.slice(1),scroll=false){
 const r=++refreshing
 if(!/^[a-f0-9-]{36}$/.test(id))id=''
 const data=await rpc('read',id?{p_event:id}:{})
 if(r!==refreshing)return
 if(data.me.id!==identity)return deny('La session du portail a changé.')
 me=data.me
 $('who').textContent=(me.name||'Compte du club')+' · '+(me.super?'Super Admin':me.roles.map(x=>roles[x]).join(' · '))
 if(!id){current=null;events=data.events;if(!['home','stats'].includes(tab))tab='home'}
 else{current=data;if(!['list','cash','log','info'].includes(tab)||tab==='cash'&&!finance())tab='list'}
 render()
 if(scroll)window.scrollTo(0,0)
}
async function write(action,payload={},title){
 if(busy)return
 busy=true;document.body.classList.add('busy')
 try{
  const args=current?{...payload,event:current.event.id,revision:current.event.revision}:payload
  const result=await rpc('write',{p_action:action,p_data:args})
  close()
  if(!current){tab='list';history.pushState(null,'','#'+result.id)}
  await load(result.id);say(title||actions[action]+(result.skipped!=null?' · '+result.added+' ajout(s), '+(result.updated||0)+' mise(s) à jour, '+result.skipped+' inchangé(s)':''))
 }finally{busy=false;document.body.classList.remove('busy')}
}
function nav(){
 $('nav').hidden=false
 $('nav').innerHTML='<div class="wrap">'+[['home','wallet','Événements'],['stats','stats','Statistiques'],['guide','help','Aide'],['refresh','reload','Actualiser']].map(([a,i,t])=>`<button data-a="${a}" class="${tab===a||current&&a==='home'?'on':''}" title="${t}">${icon(i,18)}<span>${t}</span></button>`).join('')+'</div>'
}
function totals(list){return list.reduce((a,t)=>{for(const k of Object.keys(a))a[k]+=Number(t[k])||0;return a},{n:0,full:0,expected:0,received:0,remaining:0,unassigned:0,partial:0,missing:0,waiting:0,anomalies:0,outside:0})}
function summary(t,caption){
 return `<section class="hero"><div class="big"><small>${esc(caption)}</small><strong>${eur(t.received)}</strong><div class="line"><span>Sur ${eur(t.expected)} attendus</span><b>${percent(t)}</b></div>${progress(t)}</div>
 <div class="metric"><small>Reste à percevoir</small><strong>${eur(t.remaining)}</strong><span>${t.full} / ${t.n} joueurs à jour</span></div>
 <div class="metric"><small>À contrôler</small><strong>${t.anomalies+t.outside}</strong><span>${numberLabel(t.anomalies,'anomalie')} · ${t.outside} hors liste</span></div></section>
 ${t.unassigned||t.received!==t.expected-t.remaining?warn('Les encaissements incluent '+eur(t.unassigned)+' non attribués. La progression et le reste sont calculés joueur par joueur, sans compensation des excédents.'):''}`
}
const filterDefs={season:'Saison',categories:'Catégorie',kind:'Type',leaders:'Responsable',state:'Statut'}
function filters(){
 return `<div class="filters">${Object.entries(filterDefs).map(([k,l])=>{
 const values=[...new Set(events.flatMap(e=>e[k]))].sort()
 return sel(k,l,{'':'Tous',...Object.fromEntries(values.map(v=>[v,k==='state'?states[v]:v]))},f[k])
 }).join('')}${btn('reset','Effacer','text')}</div>`
}
const visible=()=>events.filter(e=>Object.entries(f).every(([k,v])=>!v||[].concat(e[k]).includes(v)))
const dates=e=>[date(e.starts),e.ends&&e.ends!==e.starts?date(e.ends):null].filter(Boolean).join(' – ')
function card(e){
 const t=e.totals
 return `<button type="button" class="event" data-a="event" data-id="${e.id}"><span class="line"><span class="kicker">${esc(e.categories.join(' · '))} / ${esc(e.kind)}</span>${pill(e.state)}</span>
 <strong class="eventTitle">${esc(e.title)}</strong><span class="sub">${icon('calendar',16)}${esc(e.season)}${e.starts?' · '+dates(e):''}${e.place?' · '+esc(e.place):''}</span>
 <span class="line amount"><b>${eur(t.received)} <small> / ${eur(t.expected)}</small></b><b>${percent(t)}</b></span>${progress(t)}
 <span class="line"><span>${t.full}/${t.n} à jour</span><b>${eur(t.remaining)} restants</b></span>
 <span class="sub footnote">${fresh(e)}</span>${due(e)?pill('review','Échéance le '+date(e.deadline)):''}${t.anomalies?pill('review',t.anomalies+' anomalie(s)'):''}${t.outside?pill('outside',t.outside+' hors liste'):''}${e.state==='closed'&&debt(e)?pill('review','Clôturé avec écart'):''}</button>`
}
function statsRows(list){
 const groups=new Map()
 const add=(name,t)=>{if(!groups.has(name))groups.set(name,[]);groups.get(name).push(t)}
 for(const e of list){
  if(group==='category'){
   for(const c of e.categories)add(c,e.breakdown.find(k=>k.category===c)||{})
   if(e.totals.unassigned)add('Non attribué',{received:e.totals.unassigned})
  }else add(group==='event'?e.title+' · '+e.season+' · '+e.id.slice(0,6):e[group],e.totals)
 }
 return [...groups].map(([n,arr])=>{const t=totals(arr);return[n,t.n,t.full,amount(t.expected),amount(t.received),amount(t.remaining),percent(t)]})
}
const statHeads=['Groupe','Joueurs','À jour','Attendu (€)','Encaissé (€)','Reste (€)','Couvert']
const table=(heads,rows)=>`<div class="scroll"><table><thead><tr>${heads.map(h=>'<th>'+esc(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
function home(){
 const list=visible(),stats=tab==='stats',t=totals(list.map(e=>e.totals))
 return `<div class="line intro"><div><div class="kicker">Paiements · V1</div><h1>${stats?'Statistiques':'Événements'}</h1></div>${!stats&&editable()?btn('new','＋ Nouvel événement','primary'):''}</div>
 ${events.length?filters()+summary(t,'Encaissé · '+list.length+' événement'+(list.length!==1?'s':'')):''}
 ${!list.length?`<section class="panel empty">${icon('wallet',46)}<h2>${events.length?'Aucun résultat':'Aucun événement accessible'}</h2><p>${events.length?'Essaie une autre catégorie ou efface les filtres.':editable()?'Crée une fiche pour commencer. La liste SportEasy et l’extraction HelloAsso peuvent arriver dans les deux sens.':'Les événements apparaîtront ici selon tes habilitations.'}</p>${btn('guide','Mode d’emploi')}</section>`:stats?`<section class="panel"><div class="line">${sel('group','Regrouper par',{season:'Saison',category:'Catégorie',kind:'Type',event:'Événement'},group)}${btn('statscsv','Exporter en CSV')}</div>
 ${table(statHeads,statsRows(list))}<p class="sub">Les filtres sélectionnent des événements entiers. La vue par catégorie ventile chaque joueur une seule fois. Les sommes non attribuées sont isolées.</p>${list.map(e=>'<p class="sub">'+esc(e.title)+' · '+fresh(e)+'</p>').join('')}</section>`:
 `<div class="line section"><h2>Suivi des événements</h2><span class="sub">Par dernière modification</span></div><div class="grid">${list.map(card).join('')}</div>`}`
}


function playerRows(){
 const {event:e,players}=current,act=live(e)&&editable(e)
 const list=players.filter(p=>(!filter||filter===p.status||filter==='debt'&&regular(p))&&I.fold(p.name).includes(I.fold(q)))
 return list.map(p=>`<div class="person"><div><b>${esc(p.name)}</b><small>${esc([p.category,p.team,p.custom!=null?'Exception':p.price||e.prices[0].label].join(' · '))}</small></div>
 <div>${pill(p.status)}</div><div class="num"><b>${eur(p.paid)}</b> <small>/ ${eur(p.due)}</small></div>
 <div class="buttons">${act&&e.extracted&&['partial','missing'].includes(p.status)?btn('remind','Relancer','mini',p.id):''}${act?btn('player','Modifier','mini soft',p.id):''}</div></div>`).join('')||'<p class="empty">Aucun joueur pour cette sélection.</p>'
}
function listing(){
 const {event:e,players}=current,act=live(e)&&editable(e)
 return `<div class="line"><h2>Joueurs <small>${players.length}</small></h2><div class="buttons">
 ${act?btn('player','＋ Joueur','soft')+btn('roster','Importer SportEasy','primary'):''}${live(e)&&finance()?btn('ha','Importer HelloAsso','primary'):''}</div></div>
 ${e.totals.outside?`<p>${pill('outside',e.totals.outside+' règlement(s) hors liste')} ${finance()?btn('pending','Voir les rapprochements','text'):' · Contrôle par le responsable HelloAsso'}</p>`:''}
 ${e.totals.anomalies?warn('Des anomalies restent à traiter. Les noms incertains demandent une validation HelloAsso.'):''}
 ${players.length?`<div class="line tools"><input type="search" id="search" aria-label="Rechercher un joueur" placeholder="Rechercher…" value="${esc(q)}">${sel('filter','Statut',{'':'Tous',...Object.fromEntries(Object.entries(statuses).filter(([k])=>k!=='outside')),'debt':'Reste à régulariser'},filter)}</div>
 <div id="rows">${playerRows()}</div>
 <div class="buttons section">${btn('csv','Suivi CSV')+btn('debts','À régulariser CSV')+(act&&e.extracted&&players.some(p=>['missing','partial'].includes(p.status))?btn('collective','Relance collective','soft'):'')}</div>`:
 `<div class="empty"><h3>La liste est encore vide</h3><p>Les paiements déjà reçus resteront disponibles à l’ajout des joueurs.</p></div>`}`
}
const problem=t=>t.state==='hold'||(!t.matched&&t.net!==0)
let pending=false
function payments(){
 const {event:e,payments:all,players}=current,act=live(e)
 const tx=all.filter(t=>!pending||problem(t)||players.find(p=>p.id===t.matched)?.flagged)
 return `<div class="line"><h2>Règlements <small>${all.length}</small></h2><div class="buttons">${act?btn('other','Hors HelloAsso','soft')+btn('ha','Importer HelloAsso','primary'):''}</div></div>
 <label class="check"><input type="checkbox" id="pending" ${pending?'checked':''}> À contrôler et hors liste uniquement</label>
 ${tx.map(t=>{
 const p=players.find(p=>p.id===t.matched)
 const badge=t.state==='hold'?'review':t.net===0?'wait':p?p.status:['outside','apart'].includes(t.reason)&&t.net>0?'outside':'review'
 return `<div class="tx"><div><b>${esc(t.name||'Participant non renseigné')}</b><small>${esc(t.source==='ha'?t.ref:'Hors HelloAsso')} · ${date(t.asof)} · ${txStates[t.state]}</small>
 ${t.justification?'<small>'+esc(t.justification)+'</small>':''}</div>
 <div>${pill(badge,t.state==='hold'?'Statut incertain':labels[t.reason])}<small>${p?'→ '+esc(p.name):t.candidates.length?'Suggestions disponibles':'Sans attribution'}</small></div>
 <b class="num">${eur(t.net)}</b><div class="buttons">${act?btn('match','Vérifier','mini',t.id):''}</div></div>`
 }).join('')||'<p class="empty">Aucun règlement dans cette vue.</p>'}`
}
function journal(){
 const {history:h,versions:v}=current
 return `<h2>Historique des imports et modifications</h2>${table(['Date · Paris','Action','Détail'],h.map(x=>{
 const d=x.detail;return[stamp(x.happened),actions[x.action],d.state?states[d.state]:d.added!=null?(d.asof?'Au '+date(d.asof)+' · ':'')+d.added+' ajouté(s) · '+(d.updated||0)+' modifié(s) · '+d.skipped+' inchangé(s)':d.created?'Création':'—']
 }))}${v.length?'<h3>Versions précédentes</h3>'+table(['Modifié le','Référence','Statut précédent','Ancien net'],v.map(x=>[stamp(x.at),x.before.ref,txStates[x.before.state],eur(x.before.net)])):''}`
}
function info(){
 const e=current.event
 const rows=[['Saison',e.season],['Type',e.kind],['Équipes',e.teams.join(', ')],['Catégories',e.categories.join(', ')],['Lieu',e.place],['Dates',dates(e)],['Responsables',e.leaders.join(', ')],['Échéance',date(e.deadline)],['Tarifs',e.prices.map(t=>t.label+' · '+eur(t.cents)).join(' / ')],['Informations',e.note]]
 return `<div class="line"><h2>Fiche événement</h2>${editable(e)&&live(e)?btn('edit','Modifier la fiche','primary'):''}</div>
 <dl>${rows.map(([t,v])=>`<dt>${t}</dt><dd>${esc(v||'—')}</dd>`).join('')}</dl>
 ${e.link?`<a class="button" rel="noopener noreferrer" target="_blank" href="${esc(e.link)}">Page de paiement HelloAsso ↗</a>`:''}
 ${!e.purged&&editable(e)?`<h3>Gestion de l’événement</h3><div class="buttons">
 ${e.state==='draft'?btn('state','Mettre en cours','','open'):''}${live(e)?btn('state','Clôturer','','closed'):''}
 ${e.state==='closed'||admin()&&e.state==='archived'?btn('state','Rouvrir','','open'):''}${e.state==='closed'?btn('state','Archiver','','archived'):''}</div>`:''}
 ${admin()&&e.state==='archived'&&!e.purged?`<h3>Conservation</h3><p>Archive du ${date(e.archived_at)}. Après 24 mois, l’administrateur peut supprimer définitivement les données nominatives et conserver les agrégats. Vérifier les obligations de conservation du club avant validation.</p>${btn('purge','Anonymiser définitivement','danger')}`:''}`
}
function detail(){
 const e=current.event,t=e.totals
 return `<div class="line crumb">${btn('home','← Événements','text')}${pill(e.state)}</div>
 <div class="intro"><div class="kicker">${esc(e.kind)} · ${esc(e.categories.join(' / '))} · ${esc(e.season)}</div><h1>${esc(e.title)}</h1>
 <span class="sub">${esc(e.teams.join(' · '))}${e.place?' · '+esc(e.place):''}${e.starts?' · '+dates(e):''}${e.deadline?' · Échéance le '+date(e.deadline):''}</span></div>
 <div class="sync">${icon('reload',17)}<span>${fresh(e)}${e.extracted?' · Un paiement plus récent peut manquer.':''}</span></div>
 ${due(e)?warn('Échéance proche ou dépassée. Vérifier les dernières extractions avant les relances.'):''}
 ${!live(e)&&debt(e)?warn('Cette fiche est verrouillée avec des montants ou des rapprochements à régulariser.'):''}
 ${summary(t,'Total encaissé')}
 <div class="counts">${[['full',t.full],['partial',t.partial],['missing',t.missing],['review',t.review],['wait',t.waiting],['outside',t.outside]].map(([k,n])=>`<button data-a="status" data-id="${k}" class="count ${k}" ${e.purged||k==='outside'&&!finance()?'disabled':''}><b>${n}</b>${statuses[k]}</button>`).join('')}</div>
 ${e.purged?warn('Archive anonymisée. Seules les statistiques ont été conservées.'):''}
 <div class="tabs">${Object.entries(e.purged?{info:'Fiche'}:{list:'Joueurs',...(finance()?{cash:'Règlements'}:{}),info:'Fiche',log:'Historique'}).map(([k,v])=>btn('tab',v,k===tab?'active':'',k)).join('')}</div>
 <section class="panel">${e.purged?info():({list:listing,cash:payments,info,log:journal})[tab]()}</section>`
}
function render(){nav();root.innerHTML=current?detail():home()}
const priceLine=(p={})=>`<div class="price">${input('label','Tarif',p.label,'required maxlength="60"')}${input('cents','Montant (€)',amount(p.cents),'required inputmode="decimal"')}${btn('delPrice','×','square')}</div>`
function eventForm(){
 const e=current?.event||{},yy=+today().slice(0,4)-(+today().slice(5,7)<7?1:0)
 const c=e.categories||(!admin()&&me.categories.length===1?me.categories:[]),t=e.teams||(!admin()&&me.teams.length===1?me.teams:[])
 popup(e.id?'Modifier l’événement':'Nouvel événement',`
 ${input('title','Nom de l’événement',e.title,'required minlength="2" maxlength="140" placeholder="Nom du tournoi ou de l’activité"')}
 <div class="pair">${sel('kind','Type',kinds,e.kind)}${input('season','Saison sportive',e.season||yy+'/'+(yy+1),'required maxlength="20"')}</div>
 <p class="sub">Sépare les valeurs par des virgules.${admin()?'':' Catégories autorisées · '+esc(me.categories.join(', '))+(me.teams.length?' — Équipes · '+esc(me.teams.join(', ')):'')}</p>
 <div class="pair">${input('categories','Catégories',c.join(', '),'required placeholder="U11, U13"')}${input('teams','Équipes',t.join(', '),'required placeholder="Rouen 1, Rouen 2"')}</div>
 ${input('leaders','Responsables',e.leaders?.join(', ')||me.name,'required')}${input('place','Lieu',e.place,'maxlength="140"')}
 <div class="pair">${input('starts','Début',e.starts,'type="date"')}${input('ends','Fin',e.ends,'type="date"')}</div>
 <h3>Tarifs par participant</h3><p class="sub">Le premier s’applique par défaut. Chaque joueur peut avoir une exception.</p>
 <div id="prices">${(e.prices||[{label:'Participation'}]).map(priceLine).join('')}</div>${btn('addPrice','＋ Autre tarif','text')}
 <div class="pair">${input('deadline','Date limite de paiement',e.deadline,'type="date"')}${e.id?'':sel('state','Statut',{draft:states.draft,open:states.open},'open')}</div>
 ${input('link','Lien de paiement HelloAsso',e.link,'type="url" placeholder="https://www.helloasso.com/…"')}
 <label>Commentaires<textarea name="note" maxlength="2000">${esc(e.note)}</textarea></label>`,'eventForm',e.id?'Enregistrer':'Créer l’événement')
}
function assignment(p={}){
 const e=current.event
 return `<div class="pair">${sel('category','Catégorie',e.categories,p.category)}${sel('team','Équipe',e.teams,p.team)}</div>
 ${sel('price','Tarif',Object.fromEntries([['','Par défaut · '+eur(e.prices[0].cents)],...e.prices.map(x=>[x.label,x.label+' · '+eur(x.cents)])]),p.price||'')}`
}
function playerForm(id){
 const p=current.players.find(x=>x.id===id)||{}
 popup(id?'Modifier le joueur':'Ajouter un joueur',`<input type="hidden" name="id" value="${id}">${input('name','Prénom et nom',p.name,'required maxlength="140"')}${assignment(p)}
 ${input('custom','Exception individuelle (€)',amount(p.custom),'inputmode="decimal" placeholder="Vide pour appliquer le tarif"')}
 ${id?btn('remove','Retirer de la liste','danger',id):''}`,'playerForm')
}
function paymentMatch(id){
 const t=current.payments.find(x=>x.id===id)
 const list=Object.fromEntries([['','Choisir…'],...[...current.players].sort((a,b)=>Number(t.candidates.includes(b.id))-Number(t.candidates.includes(a.id))).map(p=>[p.id,(t.candidates.includes(p.id)?'★ ':'')+p.name+' · '+p.team])])
 popup('Vérifier le règlement',`<input type="hidden" name="id" value="${id}"><h3>${esc(t.name||'Participant inconnu')} · ${eur(t.net)}</h3>
 <p>${esc(t.ref)} · ${txStates[t.state]} · ${date(t.asof)}</p>
 ${t.state==='hold'?warn('Montant exclu des encaissements. Utiliser « Corriger la ligne HelloAsso » ou importer une extraction corrigée.'):''}
 ${sel('decision','Décision',{auto:'Rapprochement automatique',link:'Attribuer manuellement',apart:'Confirmer hors liste',check:'Laisser à vérifier'},t.decision)}
 ${sel('player','Joueur · ★ indique une suggestion',list,t.chosen||t.matched||'')}
 <p class="sub">Seule une attribution manuelle lie durablement ce règlement au joueur choisi, même si le nom change.</p>
 ${t.source==='ha'?btn('correction','Corriger la ligne HelloAsso','soft',id):t.source==='other'&&t.state!=='cancel'?btn('void','Annuler cette écriture','danger',id):''}`,'matchForm','Valider')
 $('body').querySelector('[name=player]').onchange=()=>{$('body').querySelector('[name=decision]').value='link'}
}
function correction(id){
 const t=current.payments.find(x=>x.id===id)
 popup('Corriger une ligne HelloAsso',`<input type="hidden" name="id" value="${id}"><p>${esc(t.ref)} · Extraction du ${date(t.asof)}</p>
 ${input('name','Participant',t.name,'maxlength="140"')}
 ${sel('state','Statut vérifié',txStates,t.state)}${input('net','Montant net en euros',amount(t.net),'required inputmode="decimal"')}
 ${input('reason','Justification de la correction','','required minlength="5" maxlength="500"')}
 <p class="sub">L’ancienne valeur reste dans l’historique. Une nouvelle extraction différente demandera confirmation. Les liens manuels sont conservés.</p>`,'correctionForm')
}
function other(){
 if(!current.players.length)throw Error('Ajouter le joueur concerné avant la saisie manuelle.')
 popup('Hors HelloAsso',`${sel('player','Joueur',Object.fromEntries([['','Choisir…'],...current.players.map(p=>[p.id,p.name+' · '+p.team])]))}
 ${input('net','Montant en euros','','required inputmode="decimal"')}<p class="sub">Un montant négatif correspond à un remboursement.</p>
 ${input('justification','Justification obligatoire','','required minlength="5" maxlength="500" placeholder="Mode, date et motif du règlement"')}`,'otherForm')
}


function roster(){
 popup('Importer les joueurs',`<p>${esc(current.event.title)} · Les joueurs déjà présents sont conservés avec leurs tarifs.</p>
 <label class="file">Captures SportEasy · plusieurs images possibles<input id="images" type="file" accept="image/png,image/jpeg,image/webp" multiple></label>
 <div id="crops"></div><div id="ocrStatus" role="status"></div>
 <label class="file">Liste Excel ou CSV<input type="file" id="listfile" accept=".xlsx,.csv,.tsv,.txt"></label>
 <label>Noms à vérifier ou à coller · un joueur par ligne<textarea rows="7" name="names" id="names" placeholder="Prénom Nom" required></textarea></label>
 <div id="howmany" class="sub"></div>${assignment()}
 <label class="check"><input type="checkbox" required id="verified">J’ai vérifié la liste, les accents et les éventuels homonymes.</label>`,'rosterForm','Ajouter les joueurs')
}
function countNames(){
 const a=listNames(),old=new Set(current.players.map(p=>I.key(p.name))), unique=new Set(a.map(I.key))
 const n=[...unique].filter(k=>!old.has(k)).length
 $('howmany').textContent=a.length+' ligne(s) · '+n+' nouveau(x) · '+(a.length-n)+' doublon(s) ignoré(s)'
 $('verified').checked=false
}
const listNames=()=>I.names(I.csv($('names').value))
function addNames(a){$('names').value=[$('names').value.trim(),...a].filter(Boolean).join('\n');countNames()}
async function cropFiles(input){
 photos=[];$('crops').replaceChildren()
 if(input.files.length>8)throw Error('Sélectionner au plus 8 captures à la fois.')
 for(const file of input.files){const p=await I.photo(file);if(!input.isConnected)return;photos.push(p)}
 if(!photos.length)return
 $('crops').innerHTML=`<p class="sub">Ajuste le cadre jaune sur les noms, en excluant les portraits et les autres colonnes. La lecture se fait sur cet appareil.</p>
 ${photos.map((p,i)=>`<div class="crop"><div class="image" id="img${i}"><i></i></div><div>${p.box.map((v,j)=>`<label>${['Gauche','Haut','Droite','Bas'][j]}<input aria-label="Bord ${j+1}" type="range" min="0" max="100" step="0.5" data-i="${i}" data-j="${j}" value="${v}"></label>`).join('')}</div></div>`).join('')}${btn('ocr','Lire les noms sur cet appareil','primary')}`
 photos.forEach((p,i)=>{$('img'+i).append(p.canvas);box(i)})
}
function box(i){
 const [x,y,a,b]=photos[i].box
 $('img'+i).querySelector('i').style.cssText=`left:${x}%;top:${y}%;width:${Math.max(a-x,0)}%;height:${Math.max(b-y,0)}%`
}
async function ocr(button){
 const status=$('ocrStatus');button.disabled=true;status.textContent='Ouverture du moteur de lecture…'
 try{
  const arr=await I.ocr(photos,v=>status.textContent='Lecture locale · '+v)
  if(!status.isConnected)return
  addNames(arr);status.textContent=arr.length+' ligne(s) détectée(s). Relire avant validation.';$('names').scrollIntoView({block:'center'})
 }finally{button.disabled=false}
}
function ha(){
 popup('Importer les paiements',`<p>Événement sélectionné · <b>${esc(current.event.title)} · ${esc(current.event.season)}</b></p>
 <label class="file">Extraction HelloAsso · première feuille visible<input id="paymentsFile" type="file" accept=".xlsx,.csv,.tsv" required></label>
 ${input('asof','Extraction arrêtée au','','type="date" required max="'+today()+'"')}<p class="sub">Vérifie la date de fin du fichier. Les anciens mouvements absents de l’extraction restent enregistrés.</p>
 <div id="columns"></div>`,'haForm','Prévisualiser')
}
const fields={first:'Prénom participant',last:'Nom participant',whole:'Ou nom complet',ticket:'N° de billet',tx:'Référence transaction',order:'Référence commande',state:'Statut',net:'Net final après remboursements',amount:'Montant payé ou tarif',promo:'Montant code promo',refund:'Montant remboursé'}
async function readFile(file){
 const rows=await I.fileRows(file)
 if(!rows.length)throw Error('Fichier vide ou illisible.')
 const idx=rows.slice(0,20).findIndex(r=>{const m=I.mapping(r);return m.ticket>=0||m.tx>=0||m.order>=0})
 paymentFile=rows.slice(Math.max(0,idx))
 const header=paymentFile[0],m=I.mapping(header,true)
 const cols={'-1':'Non utilisé'}
 header.forEach((h,i)=>{if(h&&!/payeur|acheteur|mail|parent|telephone|adresse|societe|facturation/.test(I.fold(h)))cols[i]=h})
 $('haForm').elements.asof.value=I.extractDate(file.name)
 $('columns').innerHTML=`<p>${paymentFile.length-1} ligne(s) lue(s). Vérifie les colonnes utilisées.</p>
 <details ${m.ticket<0||m.amount<0||m.state<0||m.first<0?'open':''}><summary>Associer les colonnes</summary><p class="sub">Le nom complet prime sur les deux champs séparés. Priorité au billet, puis à la transaction, puis à la commande si elle est unique. Ne jamais choisir un parent payeur.</p>
 <div class="pair">${Object.entries(fields).map(([k,l])=>sel(k,l,cols,m[k])).join('')}</div></details>`
}
function preview(d){
 if(!paymentFile)throw Error('Attendre la lecture du fichier.')
 const map=Object.fromEntries(Object.keys(fields).map(k=>[k,Number(d[k])]))
 if(map.whole<0&&(map.first<0||map.last<0)&&!confirm('Identité du participant incomplète. Les lignes sans nom complet devront être vérifiées. Continuer ?'))return
 const parsed=I.hello(paymentFile,map)
 batch={...parsed,asof:d.asof}
 const existing=new Map(current.payments.map(p=>[p.ref,p]))
 if(parsed.rows.length>1000)throw Error('Découper le fichier en lots de 1 000 lignes maximum.')
 const lines=parsed.rows.map((r,i)=>{
  const old=existing.get(r.ref)
  let info=old?(old.asof>d.asof?'Plus récent en base, ignoré':old.net===r.net&&old.state===r.state&&old.name===r.name?'Déjà reçu':'Mise à jour · ancien net '+eur(old.net)):'Nouveau'
  return `<div class="preview"><div><b>${esc(r.ref)}</b><small>${esc(r.original||'Statut absent')} · ${esc(info)}</small></div>
  ${input('name'+i,'Participant',r.name,'maxlength="140"')}
  ${sel('state'+i,'État',txStates,r.state)}
  ${input('net'+i,'Net (€)',amount(r.net),'inputmode="decimal" required')}${r.warn?warn(r.warn):''}</div>`
 }).join('')
 popup('Valider l’extraction',`<p><b>${esc(current.event.title)} · ${date(d.asof)}</b></p>
 <p>${parsed.rows.length} référence(s) · ${parsed.identical} doublon(s) interne(s) ignoré(s). Clé · ${fields[parsed.refKind]}.</p>
 ${parsed.refKind==='order'?warn('Utiliser une commande uniquement pour un seul participant et une seule échéance. Conserver la même clé lors des mises à jour.'):''}
 ${parsed.tarif?warn('Ce fichier donne le tarif. Contrôle les montants réellement versés et corrige toute échéance ou remise manquante.'):''}
 ${parsed.ambiguous?warn('Confirmer que les noms sont ceux des participants. Une ligne sans nom restera à vérifier.'):''}
 ${lines||warn('Aucun mouvement. Valider uniquement pour une véritable extraction vide.')}
 <p id="netSum"></p><p class="sub">Remboursement partiel · saisir le net restant. Un débit distinct doit être négatif avec sa propre référence. Les annulations, remboursements intégraux et statuts à vérifier comptent pour zéro.</p>
 <label class="check"><input type="checkbox" required>J’ai vérifié l’événement, les participants, les montants et les corrections des références existantes.</label>`,'previewForm','Confirmer l’import',true)
 updateSum()
}
function items(){
 const data=new FormData($('previewForm'))
 return batch.rows.map((r,i)=>{
  const state=data.get('state'+i),net=['hold','cancel','refund'].includes(state)?0:I.cents(data.get('net'+i))
  if((state==='debit')!==(net<0))throw Error('Vérifier le signe du montant pour '+r.ref)
  return {ref:r.ref,name:I.clean(data.get('name'+i)),net,state}
 })
}
function updateSum(){
 try{$('netSum').textContent='Net de cette extraction · '+eur(items().reduce((s,r)=>s+r.net,0))}
 catch(e){$('netSum').textContent=e.message}
}
function message(id){
 const e=current.event,p=current.players.find(x=>x.id===id)
 const text=`Bonjour,${p?' sauf erreur de notre part, un solde de '+eur(p.due-p.paid)+' reste à régulariser pour '+p.name+' concernant':' un petit rappel concernant'} « ${e.title} ».${e.deadline?' La date limite de règlement est le '+date(e.deadline)+'.':''}\nNotre dernier relevé HelloAsso s’arrête au ${date(e.extracted)}. Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.${e.link?'\n'+e.link:''}\nMerci ! Le CHAR Rouen`
 popup(p?'Relance individuelle':'Relance collective',`<p>${p?'Vérifie le destinataire avant tout partage.':'Le texte collectif ne contient aucun nom de joueur ni montant individuel.'}</p>
 ${e.link?'':warn('Lien HelloAsso absent. Tu peux le renseigner dans la fiche.')}
 <label>Message modifiable<textarea rows="9" id="message">${esc(text)}</textarea></label>
 <div class="buttons">${btn('copy','Copier','primary')}${btn('whatsapp','Ouvrir WhatsApp')}</div><small>Aucun envoi automatique. Ouvrir WhatsApp transmet le texte au service choisi.</small>`)
}
function csvOut(name,rows){
 const text=rows.map(row=>row.map(x=>{let s=String(x??'');if(/^\s*[=+@\-]/.test(s)&&!/^-\d+(,\d+)?$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}).join(';')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=url;a.download='CHAR_'+name+'_'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function exportPlayers(only){
 const {event:e,players:p}=current
 csvOut(only?'a_regulariser':'suivi',[['Événement','Saison','Catégorie','Équipe','Joueur','Statut','Attendu (€)','Payé (€)','Reste (€)','Extraction au','Importée le'],
 ...p.filter(x=>!only||regular(x)).map(x=>[e.title,e.season,x.category,x.team,x.name,statuses[x.status],amount(x.due),amount(x.paid),amount(Math.max(0,x.due-Math.max(0,x.paid))),e.extracted?date(e.extracted):'En attente',stamp(e.imported)])])
}


function guide(){
 popup('Mode d’emploi',`<article class="guide"><div class="kicker">CHAR Paiements · V1.0.0</div>
 <h3>1 · Créer une fiche</h3><p>Dans Événements, choisis « Nouvel événement ». Indique les catégories et équipes autorisées, les responsables et les tarifs. La première ligne de prix est le tarif par défaut. Les autres s’attribuent à l’import ou dans Modifier sur la ligne d’un joueur. Une exception de 0 € indique une gratuité. Les responsables inscrits sur la fiche ne reçoivent aucun droit automatiquement.</p>
 <h3>2 · Importer dans l’ordre souhaité</h3><p><b>Équipe</b> · Dans Joueurs, choisis « Importer SportEasy ». Sélectionne une ou plusieurs captures nettes, ajuste les cadres sur la colonne des présents et lance la lecture locale. Relis et corrige une ligne par joueur, enlève les titres, entraîneurs et absents. Utilise aussi un fichier XLSX, CSV ou une liste collée. Importe chaque groupe avec sa catégorie, son équipe et son tarif.</p>
 <p><b>HelloAsso</b> · Choisis la fiche puis « Importer HelloAsso ». Utilise un export de cet événement seul, sa première feuille visible, une ligne par billet ou mouvement. Contrôle les colonnes, la date de fin du relevé et le net de chaque ligne. Les noms des payeurs sont exclus. Un tarif ne prouve pas un encaissement partiel. Saisis le montant réellement payé. Les références déjà reçues sont actualisées, les références absentes sont conservées. Conserve le même type de référence à chaque import.</p>
 <p><b>Remboursement</b> · Pour le même billet, mets le net restant ou zéro en cas d’annulation. Pour un mouvement de remboursement séparé, conserve la ligne initiale et importe un débit négatif avec sa propre référence. Ne combine pas les deux méthodes pour la même opération. « Hors HelloAsso » demande un joueur et une justification.</p>
 <h3>3 · Contrôler les écarts</h3>
 ${Object.entries({full:'Tarif couvert.',missing:'Aucun règlement net retrouvé au dernier relevé.',partial:'Solde restant après paiement.',review:'Identité incertaine, statut inconnu ou écart de montant.',wait:'Pas encore d’extraction HelloAsso.',outside:'Paiement sans joueur correspondant.'}).map(([k,v])=>'<p>'+pill(k)+' '+v+'</p>').join('')}
 <p>Dans Règlements, sélectionne « Vérifier ». Les suggestions restent sans attribution automatique. Un lien manuel persiste au prochain import. Pour le retirer, choisis le mode automatique. Pour deux homonymes, ajoute une initiale distincte à chacun avant l’import et rapproche les deux billets à la main. Le retrait d’un joueur conserve sa transaction.</p>
 <h3>4 · Relancer et exporter</h3><p>Contrôle la date du relevé et les anomalies avant de relancer. Le texte individuel est destiné à un seul parent. La relance collective est neutre. Tu choisis le destinataire dans WhatsApp. Le CSV de suivi s’ouvre dans Excel. Conserve ces fichiers dans un emplacement protégé et efface les copies inutiles.</p>
 <h3>5 · Clôturer et archiver</h3><p>Ouvre Fiche pour clôturer, puis archiver. Les écritures sont verrouillées jusqu’à réouverture. Seul un administrateur peut rouvrir une archive ou effacer les informations nominatives après 24 mois d’archivage. La suppression est irréversible. L’historique agrégé subsiste. Les alertes du portail sont calculées à l’ouverture et pendant la session, y compris à sept jours de l’échéance.</p>
 <h3>Journal des modifications</h3><p><b>1.0.0 · 1er janvier 2027</b><br>Première version liée au portail V7. Habilitations cumulables, imports indépendants, lecture locale des captures, suivi en centimes, rapprochements manuels, alertes internes, relances, statistiques et exports CSV.</p>
 ${btn('close','Fermer','primary')}</article>`)
}
async function go(a,id,b){
 if(busy)return
 $('toast').hidden=true
 switch(a){
  case 'home':case 'stats':history.pushState(null,'',location.pathname);tab=a;filter=q='';return load('',true)
  case 'refresh':return load()
  case 'guide':return guide()
  case 'reset':f={};return render()
  case 'close':return close()
  case 'new':case 'edit':return eventForm()
  case 'addPrice':return $('prices').insertAdjacentHTML('beforeend',priceLine())
  case 'delPrice':if($('prices').children.length>1)b.closest('.price').remove();return
  case 'event':filter=q='';pending=false;tab='list';history.pushState(null,'','#'+id);return load(id,true)
  case 'tab':tab=id;pending=false;filter=q='';return render()
  case 'status':if(id!=='outside'){tab='list';q='';filter=filter===id?'':id;render();$('rows')?.scrollIntoView({block:'nearest'});return}
  case 'pending':tab='cash';pending=true;render();return
  case 'state':{
   const e=current.event
   const question=id==='closed'&&debt(e)?'Il reste '+eur(e.totals.remaining)+' à percevoir, '+e.totals.anomalies+' anomalie(s) et '+e.totals.outside+' hors liste. Clôturer quand même ?':'Passer cette fiche au statut « '+states[id]+' » ?'
   if(confirm(question))await write('state',{state:id,confirm:true});return
  }
  case 'purge':if(prompt('Suppression irréversible des joueurs, règlements et historiques. Saisir ANONYMISER après vérification des obligations du club.')==='ANONYMISER')await write('purge',{confirm:'ANONYMISER'},'Archive anonymisée');return
  case 'player':return playerForm(id)
  case 'remove':if(confirm('Retirer ce joueur de la liste ? Ses règlements resteront enregistrés.'))await write('remove',{id});return
  case 'roster':return roster()
  case 'ocr':return ocr(b)
  case 'ha':return ha()
  case 'match':return paymentMatch(id)
  case 'correction':return correction(id)
  case 'other':return other()
  case 'void':{const reason=prompt('Motif de l’annulation de cette écriture manuelle');if(reason)await write('void',{id,reason});return}
  case 'collective':case 'remind':return message(id)
  case 'copy':try{await navigator.clipboard.writeText($('message').value);b.textContent='Copié'}catch{$('message').select();document.execCommand('copy');b.textContent='Texte sélectionné'}return
  case 'whatsapp':window.open('https://wa.me/?text='+encodeURIComponent($('message').value),'_blank','noopener,noreferrer');return
  case 'csv':case 'debts':return exportPlayers(a==='debts')
  case 'statscsv':return csvOut('statistiques',[statHeads,...statsRows(visible())])
 }
}
document.addEventListener('click',ev=>{const b=ev.target.closest('button[data-a]');if(b)go(b.dataset.a,b.dataset.id,b).catch(error)})
document.addEventListener('input',ev=>{
 const t=ev.target
 if(t.id==='search'){q=t.value;$('rows').innerHTML=playerRows()}
 if(t.id==='names'){try{countNames()}catch(e){$('verified').checked=false;error(e)}}
 if(t.dataset.i!=null){photos[t.dataset.i].box[t.dataset.j]=+t.value;box(t.dataset.i)}
 if(t.form?.id==='previewForm')updateSum()
 if($('err'))$('err').textContent=''
})
document.addEventListener('change',async ev=>{
 const t=ev.target
 try{
  if(t.closest('.filters')){f[t.name]=t.value;render()}
  if(t.name==='group'){group=t.value;render()}
  if(t.name==='filter'){filter=t.value;$('rows').innerHTML=playerRows()}
  if(t.id==='pending'){pending=t.checked;render()}
  if(t.files?.length){
   if(t.id==='listfile')addNames(I.names(await I.fileRows(t.files[0])))
   if(t.id==='images')await cropFiles(t)
   if(t.id==='paymentsFile'){paymentFile=null;$('columns').replaceChildren();await readFile(t.files[0])}
  }
 }catch(err){error(err)}
})
modal.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()})
modal.addEventListener('submit',async ev=>{
 ev.preventDefault();if(busy)return
 const form=ev.target,data=new FormData(form),d=Object.fromEntries(data)
 try{
  if(form.id==='eventForm'){
   for(const k of ['teams','leaders','categories'])d[k]=split(d[k])
   d.categories=d.categories.map(x=>x.toUpperCase())
   d.prices=data.getAll('label').map((l,i)=>({label:l.trim(),cents:I.cents(data.getAll('cents')[i])}))
   if(d.link&&!/^https:\/\/([a-z0-9-]+\.)*helloasso\.com(\/[^\s]*)?$/i.test(d.link.trim()))throw Error('Indiquer un lien HTTPS sur helloasso.com.')
   if(d.starts&&d.ends&&d.ends<d.starts)throw Error('La fin doit suivre le début.')
   await write('save',d)
  }
  if(form.id==='playerForm')await write('player',{...d,name:I.clean(d.name),custom:d.custom.trim()?I.cents(d.custom):null})
  if(form.id==='rosterForm'){
   const names=listNames();if(!names.length)throw Error('Liste vide.')
   await write('roster',{rows:names.map(name=>({name,category:d.category,team:d.team,price:d.price}))})
  }
  if(form.id==='haForm')preview(d)
  if(form.id==='previewForm'){
   const rows=items()
   if(!rows.length&&!confirm('Confirmer une extraction sans opérations ? Les joueurs sans paiement passeront en rouge.'))return
   if(rows.some(x=>x.state==='hold'||!x.name)&&!confirm('Certaines lignes devront être vérifiées. Continuer ?'))return
   await write('import',{rows,asof:batch.asof,empty:!rows.length,confirm:true})
  }
  if(form.id==='matchForm')await write('match',d)
  if(form.id==='correctionForm'){
   const net=['hold','refund','cancel'].includes(d.state)?0:I.cents(d.net)
   if((d.state==='debit')!==(net<0))throw Error('Vérifier le signe du montant.')
   await write('correct',{...d,net})
  }
  if(form.id==='otherForm')await write('other',{...d,net:I.cents(d.net)})
 }catch(err){error(err)}
})
async function start(){
 if(!window.PORTAL_URL||!window.PORTAL_KEY||!window.supabase)throw Error('Configuration du portail introuvable. Vérifier les fichiers publiés.')
 db=supabase.createClient(PORTAL_URL,PORTAL_KEY,{auth:{detectSessionInUrl:false}})
 const {data,error:err}=await db.auth.getSession()
 if(err||!data.session)return deny('Ouvre le portail sur ce navigateur et connecte-toi pour accéder aux paiements.')
 identity=data.session.user.id
 db.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||s&&s.user.id!==identity)deny('La session du portail a changé.')})
 window.addEventListener('popstate',()=>{tab='home';filter=q='';close();load(undefined,true).catch(error)})
 await load()
 // Chaque consultation relit le profil. Ne jamais écraser une saisie en cours.
 let timer=false
 async function tick(){
  if(!me||document.hidden||busy||timer)return
  timer=true
  try{
   if(modal.open||document.activeElement?.matches('input,select,textarea')){
    const data=await rpc('read',current?{p_event:current.event.id}:{})
    if(JSON.stringify(data.me)!==JSON.stringify(me))deny('Droits modifiés. Rouvrir depuis le portail.')
   }else await load()
  }catch(err){error(err)}finally{timer=false}
 }
 setInterval(tick,60000);document.addEventListener('visibilitychange',tick)
}
start().catch(e=>deny(e.message))
})()

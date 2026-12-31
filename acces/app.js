'use strict';
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const main = $('#main'),
  dialog = $('#dialog'),
  menu = $('#menu'),
  conf = { url: window.PORTAL_URL, key: window.PORTAL_KEY };
const urlHere = new URL(location.href),
  base = new URL(conf.base || './', urlHere).href;
const isTag = (t) => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(t || '');
const e = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  );
const chars = {
  home: 'M3 10 12 3l9 7v11h-7v-7h-4v7H3z',
  qr: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4m-7 4h3m4 0v-1m0-6v-1',
  scan: 'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M2 12h20M8 8h8M8 16h8',
  person: 'M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  people: 'M2 21a7 6 0 0 1 14 0M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4q6 3 0 7m1 4q4 1 4 6',
  key: 'M21 8a6 6 0 0 1-8 5L5 21H2v-4l8-8a6 6 0 1 1 11-1ZM16 7h.5',
  room: 'M3 21h18M6 21V4l12-2v19M14 12h.2',
  locker: 'M5 3h14v18H5zM9 7h6M9 10h6M8 15v2',
  history: 'M3 12a9 9 0 1 0 3-6L3 9m0-6v6h6m3-2v6l3 2',
  right: 'm9 6 6 6-6 6',
  back: 'm10 5-7 7 7 7M3 12h18',
  plus: 'M5 12h14M12 5v14',
  edit: 'M15 5l4 4m-16 12 5-1L21 7l-4-4L4 16z',
  renew: 'M3 11a9 9 0 0 1 15-6l3 3m0-6v6h-6M21 13A9 9 0 0 1 6 19l-3-3m0 6v-6h6',
  eye: 'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  print: 'M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zM17 11h1',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  close: 'M5 5l14 14M5 19 19 5',
  copy: 'M8 8h12v13H8zM4 16V3h11',
  check: 'm4 13 5 5L20 6',
  alert: 'M12 3 2 21h20ZM12 10v4m0 3v.1',
  off: 'M9 3H4v18h5M8 12h14m-5-5 5 5-5 5',
};
const ic = (k, n = 20) =>
  k
    ? `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${chars[k]}"/></svg>`
    : '';
const btn = (a, t, icon = '', cls = '', id = '') =>
  `<button type="button" class="${cls}" data-do="${a}" data-id="${e(id)}">${ic(icon)}${e(t)}</button>`;
const pill = (t, c = '') => `<span class="pill ${c}">${e(t)}</span>`;
const options = (o, v) =>
  Object.entries(o)
    .map(([k, t]) => `<option value="${e(k)}" ${k === v ? 'selected' : ''}>${e(t)}</option>`)
    .join('');
const check = (name, value, text, on = false) =>
  `<label class="check"><input type="checkbox" name="${name}" value="${e(value)}" ${on ? 'checked' : ''}>${e(text)}</label>`;
const kind = { key: 'Boîte à clés', room: 'Vestiaire / porte', locker: 'Casier' };
const verbs = {
  show: 'Code communiqué',
  denied: 'Accès refusé',
  take: 'Clé prise',
  back: 'Clé rendue',
  in: 'Dépôt',
  out: 'Retrait',
  rotate: 'Code renouvelé',
  create: 'Ajout',
  edit: 'Modification',
  team: 'Groupe',
  person: 'Compte',
};
const statuses = { pending: 'En attente', active: 'Actif', suspended: 'Suspendu' };
const date = (t, short = false) =>
  new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    day: '2-digit',
    month: '2-digit',
    ...(short ? {} : { year: 'numeric', hour: '2-digit', minute: '2-digit' }),
  }).format(new Date(t));
const byId = (arr, id) => arr?.find((x) => x.id === id);
const empty = (msg, action = '', icon = 'locker') =>
  `<div class="card empty">${ic(icon, 33)}<p>${e(msg)}</p>${action}</div>`;
const panel = (title, body) =>
  `<section class="panel stack"><div><div class="eyebrow">Club de hockey amateur de Rouen</div><h1>${e(title)}</h1></div>${body}</section>`;
const feedback = (msg, cls = '') => `<div class="notice ${cls}">${e(msg)}</div>`;
let api,
  S = {},
  page = 'home',
  current = '',
  activeTag = '',
  busy = false,
  timer,
  toastTimer,
  authUser = '',
  epoch = 0;
const admin = () => !!S.me?.admin;
const portalButton = () => btn('portal', 'Retour au portail', 'home', 'outline wide');
const tagKey = 'char-acces-pending-' + urlHere.pathname;
let pendingTag = urlHere.searchParams.get('q') || '';
try {
  if (pendingTag) sessionStorage.setItem(tagKey, pendingTag);
  else pendingTag = sessionStorage.getItem(tagKey) || '';
} catch {}
function forgetTag() {
  pendingTag = '';
  try {
    sessionStorage.removeItem(tagKey);
    history.replaceState(null, '', urlHere.pathname);
  } catch {}
}
function toast(text, err = false) {
  let el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  el.className = err ? 'err' : '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), err ? 6800 : 3200);
}
function explain(err) {
  let m = err?.message || 'Opération impossible.';
  if (err.code === '23505') return 'Ce nom existe déjà.';
  if (err.code === '23514') return 'Vérifie les champs et les horaires.';
  if (err.code === 'P0001') return m;
  if (/banned/i.test(m)) return 'Compte suspendu. Contacte le bureau du club.';
  if (/Invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
  if (/Email not confirmed/i.test(m)) return 'Confirme ton adresse e-mail avant de te connecter.';
  if (/rate limit|after .*seconds/i.test(m)) return 'Trop de demandes. Patiente quelques minutes.';
  if (/password should|weak.password/i.test(m)) return 'Choisis un mot de passe plus long et différent.';
  if (/fetch|network|timeout/i.test(m))
    return 'Connexion interrompue. Vérifie le réseau et actualise avant de réessayer.';
  if (err.code === 'PGRST202') return 'Base à configurer. Vérifie le projet et le script 01.';
  if (/signups not allowed/i.test(m)) return 'Inscriptions fermées. Contacte un administrateur.';
  if (err.user) return m;
  return (
    'Opération impossible. Vérifie la configuration et la connexion.' +
    (err.code ? ' (' + err.code + ')' : '')
  );
}
function fail(m) {
  throw Object.assign(new Error(m), { user: true });
}
async function run(fn) {
  if (busy) return;
  busy = true;
  const bar = document.createElement('div');
  bar.className = 'loading';
  document.body.append(bar);
  try {
    await fn();
  } catch (err) {
    const msg = explain(err);
    if (dialog.open && $('#camMsg')) $('#camMsg').textContent = msg;
    else toast(msg, true);
  } finally {
    busy = false;
    bar.remove();
  }
}
async function rpc(op, p = {}) {
  const when = epoch;
  const { data, error } = await api.rpc('char_acces_v2', { op, p });
  if (when !== epoch) fail('Session modifiée. Reconnecte-toi.');
  if (error) {
    if (
      error.code === 'P0001' &&
      (error.message.startsWith('Accès bloqué par le portail') || error.message === 'Compte non autorisé.')
    ) {
      S = {};
      chrome();
      stopCamera();
      dialog.close();
      dialog.innerHTML = '';
      $('#print').replaceChildren();
      setView(
        panel(
          'Droits à vérifier',
          feedback(error.message, 'red') +
            portalButton() +
            btn('home', 'Actualiser', 'renew', 'primary wide'),
        ),
      );
    }
    throw error;
  }
  return data;
}
function setView(html) {
  hideCode();
  main.innerHTML = html;
  window.scrollTo(0, 0);
}
function chrome() {
  $('#account').innerHTML = S.me
    ? `<button class="avatar" aria-label="Mon compte" data-do="account">${ic('person')}<span>${e(S.me.name)}</span></button>`
    : '';
  menu.hidden = S.me?.status !== 'active';
  const links = [
    ['home', 'Accès'],
    ['scan', 'Scanner'],
    ...(admin()
      ? [
          ['qr', 'QR codes'],
          ['people', 'Membres'],
        ]
      : []),
    ['history', 'Journal'],
  ];
  menu.innerHTML = menu.hidden
    ? ''
    : `<div class="wrap navrow">${links.map(([k, t]) => btn(k, t, k, page === k ? 'current' : '')).join('')}</div>`;
}
function authScreen() {
  S = {};
  page = 'login';
  chrome();
  setView(
    panel(
      'Connexion au portail',
      `
  ${pendingTag ? feedback('QR reconnu. Connecte-toi pour vérifier tes droits.', 'green') : ''}
  <p>Utilise ton compte du portail CHAR Rouen.</p>
  <form id="auth" class="stack">
   <label>Adresse e-mail<input name="email" type="email" autocomplete="username" required></label>
   <label>Mot de passe<input name="password" type="password" autocomplete="current-password" required></label>
   <button class="primary wide">Se connecter ${ic('right')}</button>
  </form>
  ${portalButton()}
  <p class="tiny">Pour créer ton compte ou retrouver ton mot de passe, ouvre le portail. La session est commune sur ce navigateur. Déconnecte-toi sur un appareil partagé.</p>
  <p class="tiny">Le journal conserve les consultations et mouvements pendant 90 jours. Les codes communiqués sont suivis jusqu’à leur remplacement.</p>`,
    ),
  );
}
async function auth(f) {
  const { data, error } = await api.auth.signInWithPassword({
    email: f.get('email').trim(),
    password: f.get('password'),
  });
  if (error) throw error;
  authUser = data.user.id;
  await start();
}
function resetLocal() {
  epoch++;
  authUser = '';
  activeTag = '';
  current = '';
  stopCamera();
  hideCode();
  dialog.close();
  dialog.innerHTML = '';
  $('#print').replaceChildren();
  authScreen();
}
async function logout() {
  forgetTag();
  let { error } = await api.auth.signOut({ scope: 'local' });
  if (error) throw error;
  resetLocal();
}
async function sync() {
  S = await rpc('state');
  if (!S.me || S.me.id !== authUser) {
    resetLocal();
    return false;
  }
  if (S.me.status !== 'active') {
    chrome();
    const wait = S.me.status === 'pending';
    setView(
      panel(
        wait ? 'Validation en attente' : 'Compte suspendu',
        `<p>${e(S.me.email)}</p><p>${wait ? 'Ton compte du portail est reconnu. Le responsable doit encore attribuer tes droits dans CHAR Accès.' : 'Contacte le bureau du CHAR pour rétablir tes accès.'}</p>${btn('home', 'Actualiser', 'renew', 'primary wide')}${portalButton() + btn('logout', 'Déconnexion du portail', 'off', 'outline wide')}`,
      ),
    );
    return false;
  }
  return true;
}
async function start() {
  try {
    if (!(await sync())) return;
    if (pendingTag) return await scanTag(pendingTag);
    home();
  } catch (err) {
    setView(
      panel(
        'Accès indisponible',
        feedback(explain(err), 'red') +
          btn('home', 'Réessayer', 'renew', 'primary wide') +
          portalButton() +
          btn('logout', 'Déconnexion du portail', 'off', 'outline wide'),
      ),
    );
  }
}
async function init() {
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(conf.url) ||
    !conf.key ||
    conf.key.includes('REMPLACER') ||
    conf.key.startsWith('sb_secret_') ||
    !/^https:\/\//.test(base) ||
    new URL(base).origin !== location.origin
  ) {
    setView(
      panel(
        'Configuration initiale',
        feedback('Le site doit être publié en HTTPS et relié à Supabase.') +
          '<p>Vérifie que le dossier <b>acces</b> est à côté du fichier <b>config.js</b> du portail et que tu utilises la bonne adresse.</p><p class="tiny">Une clé secrète ou service_role ne doit jamais être publiée.</p>',
      ),
    );
    return;
  }
  if (!conf.key.startsWith('sb_publishable_')) {
    let role;
    try {
      role = JSON.parse(atob(conf.key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role;
    } catch {}
    if (role !== 'anon')
      return setView(
        panel('Clé non valide', feedback('Utilise uniquement la clé publique publishable du projet.', 'red')),
      );
  }
  // Même projet, même origine et même stockage Supabase que le portail.
  api = supabase.createClient(conf.url, conf.key, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });
  const { data, error } = await api.auth.getSession();
  api.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') {
      forgetTag();
      resetLocal();
    }
    if (session && authUser && session.user.id !== authUser) location.reload();
    if (event === 'SIGNED_IN' && page === 'login' && !busy && !authUser && session) location.reload();
  });
  if (!data.session || error) return authScreen();
  authUser = data.session.user.id;
  await start();
}
function heading(t, section = '', a = '') {
  return `<div class="between heading"><div>${section ? `<div class="eyebrow">${e(section)}</div>` : ''}<h1>${e(t)}</h1></div>${a}</div>`;
}
function navigate(name, body) {
  page = name;
  chrome();
  setView(body);
}
function statusBox(x) {
  if (!x.active) return pill('Désactivé');
  return (
    (x.taken ? pill(x.mine ? 'En ma possession' : 'Clé sortie', 'gold') : '') +
    (!x.open ? pill('Hors horaires', 'red') : '') +
    (admin()
      ? x.exposed
        ? pill('Droits retirés · à changer', 'red')
        : x.leftdays <= 0
          ? pill('Code à changer', 'red')
          : x.leftdays <= 3
            ? pill('Dans ' + x.leftdays + ' j', 'gold')
            : ''
      : '')
  );
}
const tile = (x) => `<span class="tile ${x.kind}">${ic(x.kind, 24)}</span>`;
const summary = (x) =>
  `<div class="grow"><h3>${e(x.name)}</h3><small>${kind[x.kind]}${x.area ? ' · ' + e(x.area) : ''}</small>${statusBox(x)}</div>`;
const due = (x) => x.active && (x.exposed || x.leftdays <= 0);
function home(filter = 'all') {
  current = '';
  activeTag = '';
  forgetTag();
  const P = S.places,
    online = P.filter((x) => x.active),
    review = P.filter(due),
    count = P.filter((x) => x.taken && (admin() || x.mine)).length;
  const pending = S.people?.filter((u) => u.status === 'pending' && u.portal).length;
  const stat = (n, t, k) =>
    `<button type="button" class="${n && k === 'due' ? 'attention' : ''}" data-do="filter" data-id="${k}"><b class="big">${n}</b> ${t}</button>`;
  navigate(
    'home',
    `<section class="hero between"><div><div class="eyebrow">Rouen · ${admin() ? 'Administration' : 'Espace membre'}</div><h1>${admin() ? 'Accès du club' : 'Mes accès'}</h1><p>${admin() ? 'Emplacements, clés et renouvellements' : 'Scanne l’étiquette pour obtenir le code.'}</p></div>${btn('scan', 'Scanner un QR code', 'scan', 'primary')}</section>
 <div class="stats">${stat(online.length, 'Actifs', 'all')}${stat(count, admin() ? (count === 1 ? 'Clé sortie' : 'Clés sorties') : 'Mes clés', 'loans')}${admin() ? stat(review.length, 'À changer', 'due') : ''}</div>
 ${pending ? btn('people', pending + (pending === 1 ? ' demande à valider' : ' demandes à valider'), 'people', 'primary wide') : ''}
 ${S.alerts?.length ? feedback('Accès refusés sur 24 h · ' + S.alerts.map((a) => (byId(S.people, a.who)?.name || 'Ancien compte') + ' (' + a.attempts + ')').join(', '), 'red') : ''}
 <div class="between heading"><h2>Emplacements</h2>${admin() ? btn('place', 'Ajouter', 'plus', 'compact') : btn('home', 'Actualiser', 'renew', 'outline compact')}</div>
 ${P.length ? `<div class="tools"><input type="search" id="search" aria-label="Rechercher" placeholder="Rechercher…"><select aria-label="Filtrer" id="filter">${options({ all: 'Tous', ...kind, loans: admin() ? 'Clés sorties' : 'Mes emprunts', ...(admin() ? { due: 'À renouveler', off: 'Désactivés' } : {}) }, filter)}</select></div><div id="results" class="list"></div>` : empty(admin() ? 'Ajoute une boîte à clés, un vestiaire ou un casier pour créer ta première étiquette.' : 'Aucun accès attribué. Contacte un administrateur du club.', admin() ? btn('place', 'Créer un emplacement', 'plus', 'primary') : '')}
 ${admin() && P.length ? btn('home', 'Actualiser', 'renew', 'text wide') : ''}`,
  );
  if (P.length) {
    $('#search').oninput = $('#filter').onchange = renderPlaces;
    renderPlaces();
  }
}
function renderPlaces() {
  const f = $('#filter').value,
    q = $('#search').value.toLowerCase();
  $('#results').innerHTML =
    S.places
      .filter(
        (x) =>
          (x.name + ' ' + x.area).toLowerCase().includes(q) &&
          (f === 'all' ||
            x.kind === f ||
            (f === 'loans' && x.taken && (admin() || x.mine)) ||
            (f === 'due' && due(x)) ||
            (f === 'off' && !x.active)),
      )
      .map(
        (x) =>
          `<button class="item" data-do="detail" data-id="${x.id}">${tile(x)}${summary(x)}${ic('right')}</button>`,
      )
      .join('') || empty('Aucun emplacement pour ce filtre.');
}

async function scanTag(tag) {
  forgetTag();
  const r = isTag(tag) ? await rpc('scan', { tag }) : { denied: true };
  if (r.denied) return denied();
  if (!byId(S.places, r.id) && !(await sync())) return;
  detail(r.id, tag);
}
function denied() {
  activeTag = '';
  navigate(
    'home',
    panel(
      'Accès refusé',
      feedback(
        'Étiquette inconnue, accès non attribué ou horaire non autorisé. Vérifie auprès du bureau du club.',
        'red',
      ) + btn('home', 'Mes accès', 'back', 'wide outline'),
    ),
  );
}
const showBtn = () =>
  btn('show', 'Afficher le code', 'eye', 'primary') +
  '<small>Visible 15 secondes · Consultation enregistrée</small>';
function hideCode() {
  clearInterval(timer);
  if ($('#code')) $('#code').innerHTML = showBtn();
}
addEventListener('pagehide', hideCode);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hideCode();
    if (dialog.open) {
      stopCamera();
      if ($('video')) $('video').hidden = true;
      if ($('#camMsg'))
        $('#camMsg').textContent = 'Caméra en pause. Choisis une image ou relance le scanner.';
    }
  }
});
addEventListener('beforeprint', hideCode);
async function reveal() {
  const t = activeTag,
    r = await rpc('show', { tag: t });
  if (r.denied) return denied();
  if (document.hidden || t !== activeTag || !$('#code')) return;
  const end = Date.now() + 15000;
  $('#code').innerHTML =
    `<div class="secret"></div><small id="seconds">Masquage dans 15 s</small>${btn('hide', 'Masquer', 'close', 'text compact')}`;
  $('.secret').textContent = r.code;
  r.code = null;
  timer = setInterval(() => {
    let n = Math.ceil((end - Date.now()) / 1000);
    if (n < 1 || !$('#seconds')) return hideCode();
    $('#seconds').textContent = 'Masquage dans ' + n + ' s';
  }, 200);
}
function detail(id, tag = '') {
  const x = byId(S.places, id);
  if (!x) return denied();
  current = id;
  activeTag = tag || (admin() ? x.tag : '');
  const usable = x.active && x.access && x.open,
    can = usable && !!activeTag;
  const returnBtn =
    x.taken && (x.mine || admin())
      ? btn('back', x.mine ? 'J’ai rendu la clé' : 'Confirmer le retour', 'check', 'wide outline')
      : '';
  const who =
    admin() && x.holder ? byId(S.people, x.holder)?.name || 'Ancien membre' : x.mine ? 'Toi' : 'Un membre';
  const manage = admin()
    ? `<article class="card stack"><h2>Administration</h2>
 ${x.exposed ? feedback('Une personne qui a consulté cette combinaison a perdu ses droits. Change le code sur place.', 'red') : ''}
 <p>Dernier changement le ${date(x.changed)}<br>Cycle de ${x.period} jours · ${x.leftdays > 0 ? 'Échéance dans ' + x.leftdays + ' j' : 'Renouvellement à prévoir'}</p>
 <p>Groupes · ${x.teams.map((t) => e(byId(S.teams, t)?.name)).join(', ') || 'Aucun'}<br>Accès individuels · ${
   S.people
     .filter((u) => u.status === 'active' && u.direct.includes(id))
     .map((u) => e(u.name))
     .join(', ') || 'Aucun'
 }</p>
 <div class="actions">${btn('rotate', 'Changer le code', 'renew', 'primary', id)}${btn('place', 'Modifier', 'edit', 'soft', id)}</div>
 <div class="actions">${btn('qr', 'QR et impression', 'qr', 'outline', id)}${btn('history', 'Historique', 'history', 'outline', id)}</div></article>`
    : '';
  navigate(
    'home',
    `<div class="stack narrow">${btn('home', 'Emplacements', 'back', 'text')}
 <article class="card stack">
 <div class="row">${tile(x)}<div class="grow"><div class="eyebrow">${kind[x.kind]}</div><h1>${e(x.name)}</h1></div></div>
 ${x.area ? `<p>${e(x.area)}</p>` : ''}
 ${x.start_at ? feedback('Accès membre de ' + x.start_at + ' à ' + x.end_at + ' · Paris') : ''}
 ${x.taken ? feedback('Sortie déclarée le ' + date(x.taken) + ' · ' + who) : ''}
 ${can ? `<div class="codepanel" id="code">${showBtn()}</div><p class="tiny">Garde le code confidentiel. Referme et brouille les chiffres après utilisation.</p>` : usable ? btn('scan', 'Scanner l’étiquette sur place', 'scan', 'primary wide') : feedback('Code inaccessible actuellement.')}
 ${returnBtn}
 ${can && x.kind === 'key' && !x.taken ? btn('take', 'J’ai pris la clé', 'key', 'wide') : ''}
 ${can && x.kind === 'locker' ? `<hr><h2>Registre du casier</h2><label>Objet ou commentaire (facultatif)<input maxlength="160" placeholder="Ex. 10 chasubles U11" id="detail" autocomplete="off"></label><div class="actions">${btn('in', 'J’ai déposé', 'down')}${btn('out', 'J’ai retiré', 'locker', 'soft')}</div>` : ''}
 ${x.kind !== 'room' ? '<small>Déclare uniquement un mouvement effectué. Ne note jamais le code dans un commentaire.</small>' : ''}
 </article>${manage}</div>`,
  );
}
async function movement(op) {
  if (
    op === 'back' &&
    !byId(S.places, current).mine &&
    !confirm('As-tu vérifié le retour de la clé dans la boîte ?')
  )
    return;
  const r = await rpc(op, { id: current, tag: activeTag, detail: $('#detail')?.value || '' });
  if (r.denied) return denied();
  if (!(await sync())) return;
  if (byId(S.places, current)) detail(current, activeTag);
  else home();
  toast('Déclaration enregistrée.');
}
function people() {
  navigate(
    'people',
    `${heading('Membres', 'Autorisations', btn('team', 'Nouveau groupe', 'plus', 'compact'))}
 <p class="tiny">Pour ajouter une personne, attribue-lui la tuile CHAR Accès sur le portail. Rouvre cet onglet pour valider ses droits.</p>
 <details><summary>Groupes d’accès (${S.teams.length})</summary><div class="list">${S.teams.map((t) => btn('team', t.name, 'edit', 'soft', t.id)).join('')}</div>
 <small>Associe un groupe aux emplacements, puis aux membres concernés. Tu peux aussi accorder un accès individuel.</small></details>
 <input id="search" type="search" aria-label="Rechercher un membre" placeholder="Nom, e-mail ou groupe…"><div class="list" id="members"></div>`,
  );
  const render = () => {
    $('#members').innerHTML =
      S.people
        .map((u) => {
          const groups = u.teams.map((t) => byId(S.teams, t)?.name).join(', ');
          if (
            !(u.name + ' ' + u.email + ' ' + groups).toLowerCase().includes($('#search').value.toLowerCase())
          )
            return '';
          return `<button type="button" class="item" data-do="person" data-id="${u.id}"><span class="tile person">${ic('person')}</span><div class="grow"><h3>${e(u.name)}</h3><small>${e(u.email)}</small>${pill(!u.portal ? 'Bloqué par le portail' : u.admin ? 'Administrateur' : statuses[u.status], !u.portal ? 'red' : u.status === 'active' ? 'green' : u.status === 'pending' ? 'gold' : 'red')} ${e(groups)}</div>${ic('right')}</button>`;
        })
        .join('') || empty('Aucun membre trouvé.', '', 'person');
  };
  $('#search').oninput = render;
  render();
}
const field = (label, name, val = '', limit = 55, min = 2) =>
  `<label>${label}<input name="${name}" maxlength="${limit}" minlength="${min}" value="${e(val)}" ${min ? 'required' : ''}></label>`;
const listChecks = (list, n, sel = []) =>
  `<div class="checklist">${list.map((v) => check(n, v.id, v.name, sel.includes(v.id))).join('') || '<small>Aucun élément.</small>'}</div>`;
function formPage(type, title, fields, id = '', caption = 'Enregistrer') {
  navigate(
    ['team', 'person'].includes(type) ? 'people' : 'home',
    `<div class="narrow stack">${btn(type === 'team' || type === 'person' ? 'people' : id ? 'detail' : 'home', 'Retour', 'back', 'text', type === 'team' || type === 'person' ? '' : id)}
 ${heading(title)}<form id="edit" data-type="${type}" data-id="${id}" class="stack">${fields}
 <button class="primary wide">${ic('check')}${caption}</button></form></div>`,
  );
}
function team(id) {
  formPage(
    'team',
    id ? 'Renommer le groupe' : 'Nouveau groupe',
    `<div class="card">${field('Nom du groupe', 'name', byId(S.teams, id)?.name, 52)}</div>`,
    id,
  );
}
function person(id) {
  if (id === S.me.id) return account();
  let u = byId(S.people, id);
  if (u.owner) return toast('Le premier administrateur est protégé.', true);
  const known = S.places.filter((x) => x.knownBy.includes(id)).map((x) => x.name);
  formPage(
    'person',
    u.name,
    `<div class="card stack"><p>${e(u.email)}</p>${u.portal ? '' : feedback('Compte bloqué par le portail. Suspends aussi ses droits ici pour éviter leur réactivation au retour de la tuile.', 'red')}${u.status === 'pending' ? feedback('Vérifie l’identité et l’adresse du demandeur avant d’activer son accès.') : ''}
 ${known.length ? feedback('Codes actuels déjà connus de ce compte · ' + known.join(', ')) : ''}
 <label>État dans CHAR Accès<select name="status">${options(statuses, u.status)}</select></label>
 ${check('admin', 'yes', 'Administrateur · accès à tous les codes et réglages', u.admin)}
 <small>La suspension coupe les consultations. Les codes déjà vus restent utilisables sur le matériel jusqu’au changement physique.</small></div>
 <div class="card stack"><h2>Groupes</h2>${listChecks(S.teams, 'teams', u.teams)}<h2>Accès individuels supplémentaires</h2>${listChecks(S.places, 'direct', u.direct)}<p class="tiny">Les droits s’additionnent. Pour retirer un accès, vérifie aussi les groupes.</p></div>`,
    id,
  );
}
function secretFields() {
  return `<section class="card stack"><h2>Combinaison physique</h2><p>Choisis un code, règle la boîte puis teste-le, porte ouverte si possible. L’application ne modifie aucun mécanisme.</p>
 <div class="tools"><label>Chiffres<select id="digits">${[3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<option ${n === 4 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${btn('generate', 'Générer au hasard', 'renew', 'soft')}</div>
 <label>Code vérifié sur place<input name="code" type="text" inputmode="numeric" pattern="[0-9]{3,10}" minlength="3" maxlength="10" required autocomplete="off" spellcheck="false" placeholder="3 à 10 chiffres"></label>
 ${check('verified', 'yes', 'Je confirme avoir testé ce code sur le dispositif.')}</section>`;
}
function rotate(id) {
  let x = byId(S.places, id);
  formPage(
    'rotate',
    x.name,
    feedback('Le QR reste identique. Valide ici dès que la nouvelle combinaison fonctionne.') +
      secretFields(),
    id,
    'Publier le nouveau code',
  );
}
function place(id) {
  const x = byId(S.places, id) || { kind: 'key', period: 14 };
  formPage(
    'place',
    id ? 'Modifier l’emplacement' : 'Nouvel emplacement',
    `<div class="card stack">
 ${field('Nom affiché sur l’étiquette', 'name', x.name)}
 <label>Type<select name="kind">${options(kind, x.kind)}</select></label>
 ${field('Indication pour les membres (facultatif)', 'area', x.area, 90, 0)}
 <small>Ne saisis jamais de combinaison dans le nom ou l’indication.</small>
 ${id ? check('active', 'yes', 'Activer les consultations', x.active) : ''}</div>
 <div class="card stack"><h2>Groupes autorisés</h2>${listChecks(S.teams, 'teams', x.teams)}<small>Les administrateurs ont accès à tous les emplacements actifs. Les exceptions individuelles se règlent dans Membres.</small>
 <h2>Horaires des membres</h2><div class="grid two"><label>De<input type="time" name="start_at" value="${x.start_at || ''}"></label><label>À<input type="time" name="end_at" value="${x.end_at || ''}"></label></div>
 <small>Heure de Paris, tous les jours. Laisse les deux champs vides pour un accès permanent. Seule la consultation est limitée.</small>
 <label>Changer le code tous les … jours<input name="period" type="number" min="1" max="365" value="${x.period}" required></label></div>
 ${id ? '' : secretFields()}`,
    id,
    id ? 'Enregistrer' : 'Créer et générer le QR code',
  );
}
function generate() {
  let v = '';
  const b = new Uint8Array(1);
  while (v.length < Number($('#digits').value)) {
    crypto.getRandomValues(b);
    if (b[0] < 250) v += b[0] % 10;
  }
  $('[name=code]').value = v;
  $('[name=verified]').checked = false;
}
async function save(form) {
  let { id, type } = form.dataset,
    f = new FormData(form),
    obj = { id: id || null };
  if (type === 'team') obj.name = f.get('name');
  if (type === 'person') {
    Object.assign(obj, {
      status: f.get('status'),
      admin: f.has('admin') && f.get('status') === 'active',
      teams: f.getAll('teams'),
      direct: f.getAll('direct'),
      rev: byId(S.people, id).rev,
    });
    if (
      obj.admin &&
      !byId(S.people, id).admin &&
      !confirm('Accorder tous les droits d’administration et tous les codes à cette personne ?')
    )
      return;
  }
  if (type === 'place' || type === 'rotate') {
    if (id) obj.rev = byId(S.places, id).rev;
    if (type === 'place') {
      for (let k of ['name', 'area', 'kind', 'start_at', 'end_at', 'period']) obj[k] = f.get(k);
      if ((obj.start_at || obj.end_at) && (!obj.start_at || !obj.end_at || obj.start_at === obj.end_at))
        fail('Indique deux horaires différents ou laisse les deux champs vides.');
      obj.active = f.has('active');
      obj.teams = f.getAll('teams');
    }
    if (!id || type === 'rotate') {
      if (!f.has('verified')) fail('Teste le code sur place puis coche la confirmation.');
      obj.code = f.get('code');
      obj.verified = true;
    }
  }
  const r = await rpc(type, obj);
  if (form.elements.code) form.elements.code.value = '';
  if (!(await sync())) return;
  if (!admin()) return home();
  if (type === 'person' || type === 'team') {
    let affected = S.places.filter(due).filter((x) => x.exposed);
    if (type === 'person' && affected.length) {
      home('due');
      toast('Vérifie les combinaisons consultées avant le retrait des droits.');
      return;
    }
    people();
  } else if (type === 'place' && !id) {
    qrPage(r.id);
  } else detail(id);
  toast(type === 'rotate' ? 'Nouveau code publié. Étiquette inchangée.' : 'Enregistrement effectué.');
}
async function journal(placeId = '') {
  const map = (arr) => Object.fromEntries(arr.map((o) => [o.id, o.name + (o.email ? ' · ' + o.email : '')]));
  navigate(
    'history',
    heading(
      admin() ? 'Journal du club' : 'Mon journal',
      '90 derniers jours',
      btn('refreshLog', 'Actualiser', 'renew', 'compact outline'),
    ) +
      `<div class="tools"><label>Emplacement<select id="logPlace">${options({ '': 'Tous', ...map(S.places) }, placeId)}</select></label>
 ${admin() ? `<label>Membre<select id="logWho">${options({ '': 'Tous', ...map(S.people) })}</select></label>` : ''}
 <label>Événement<select id="logVerb">${options({ '': 'Tous', ...verbs })}</select></label></div>
 <p class="tiny">Heure de Paris. Les mouvements sont déclaratifs. Une consultation ne prouve pas une ouverture.</p><div id="events" class="history list"></div><div id="more"></div>`,
  );
  $$('.tools select').forEach((x) => (x.onchange = () => run(() => logs())));
  await logs();
}
async function logs(before = '') {
  let records = await rpc('history', {
    before,
    place: $('#logPlace').value,
    person: $('#logWho')?.value,
    verb: $('#logVerb').value,
  });
  if (!before) $('#events').innerHTML = '';
  $('#events').insertAdjacentHTML(
    'beforeend',
    records
      .map(
        (r) =>
          `<article class="card"><div class="between eventhead">${pill(verbs[r.verb], r.verb === 'denied' ? 'red' : r.verb === 'show' ? 'gold' : 'green')}<time>${date(r.happened)}</time></div><div style="margin-top:7px"><b>${e(r.actor)}</b>${r.label ? ' · ' + e(r.label) : ''}</div>${r.detail ? `<small>${e(r.detail)}</small>` : ''}</article>`,
      )
      .join('') || (!before ? empty('Aucun événement pour cette sélection.', '', 'history') : ''),
  );
  $('#more').innerHTML =
    records.length === 150 ? btn('more', 'Afficher la suite', 'down', 'wide outline', records.at(-1).id) : '';
}
function account() {
  navigate(
    'account',
    panel(
      'Mon compte',
      `<div><h2>${e(S.me.name)}</h2><p>${e(S.me.email)}</p>${pill(admin() ? 'Administrateur' : statuses[S.me.status])}</div>
 ${btn('home', 'Actualiser mes accès', 'renew', 'outline wide')}
 <details><summary>Mode d’emploi</summary><p>Scanne le QR avec l’appareil photo ou l’onglet Scanner. Appuie sur Afficher le code. Referme et brouille les chiffres. Pense à déclarer la prise et le retour d’une clé ou le contenu d’un dépôt.</p><p>Si tu ne peux plus consulter le code au retour, contacte le responsable avant de laisser la clé.</p><p>Sur iPhone, ouvre le site dans Safari, puis Partager et Sur l’écran d’accueil. Sur Android, utilise le menu Chrome et Ajouter à l’écran d’accueil.</p>
 ${admin() ? '<p>Crée les groupes, les emplacements, puis active chaque membre. Le menu QR codes imprime les étiquettes. Change les codes à échéance et dès un retrait de droits signalé. Un administrateur peut confirmer le retour d’une clé oubliée après vérification.</p>' : ''}</details>
 <details><summary>Données et confidentialité</summary><p>Le bureau du CHAR gère les habilitations et le suivi des accès. Les administrateurs peuvent consulter les noms, e-mails, droits et événements. Le journal couvre 90 jours. Pour signaler un incident ou exercer tes droits, contacte le bureau du club.</p><p>Le lien entre une personne et la version consultée est conservé jusqu’au changement de combinaison, pour signaler les accès à renouveler. Les emprunts restent ouverts jusqu’au retour déclaré.</p></details>
 ${portalButton() + btn('logout', 'Déconnexion du portail', 'off', 'danger wide')}`,
    ),
  );
}

async function clickAction(action, id) {
  if (action === 'portal') return location.assign(new URL('../', location.href));
  if (action === 'logout') return logout();
  if (action === 'home') return authUser ? start() : authScreen();
  if (!S.me) return;
  if (action === 'account') return account();
  if (action === 'scan') {
    camera();
    return;
  }
  if (action === 'history') {
    if (await sync()) await journal(id);
    return;
  }
  if (action === 'more' || action === 'refreshLog') return logs(id);
  if (action === 'detail') return detail(id);
  if (action === 'filter') return home(id);
  if (action === 'show') return reveal();
  if (action === 'hide') return hideCode();
  if (['back', 'take', 'in', 'out'].includes(action)) return movement(action);
  if (!admin()) return;
  switch (action) {
    case 'generate':
      return generate();
    case 'people':
      if (await sync()) admin() ? people() : home();
      return;
    case 'team':
      return team(id);
    case 'person':
      return person(id);
    case 'place':
      return place(id);
    case 'rotate':
      return rotate(id);
    case 'qr':
      if (await sync()) admin() ? qrPage(id) : home();
      return;
    case 'print':
    case 'single':
      return printLabels(id);
    case 'link':
      return copyLink(id);
    case 'png':
      return savePng(id);
    case 'all': {
      const boxes = $$('.qrgrid input'),
        on = checked().length !== boxes.length;
      boxes.forEach((b) => (b.checked = on));
      printCount();
      return;
    }
  }
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-do]');
  if (!b) return;
  const { do: action, id = '' } = b.dataset;
  if (action === 'close') return closeCam();
  if (action === 'hide') return hideCode();
  run(() => clickAction(action, id));
});
document.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const f = ev.target;
  if (f.id === 'auth') run(() => auth(new FormData(f)));
  if (f.id === 'edit') run(() => save(f));
});
document.addEventListener('input', (ev) => {
  if (ev.target.name === 'code') $('[name=verified]').checked = false;
});
document.addEventListener('DOMContentLoaded', () => run(init));

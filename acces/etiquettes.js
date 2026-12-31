'use strict';
// Aucune URL n’est envoyée à un service de QR. La charge ne contient que le lien permanent.
const qrUrl = (x) => {
  const link = new URL(base);
  link.search = '';
  link.hash = '';
  link.searchParams.set('q', x.tag);
  return link.href;
};
function qrMatrix(x) {
  const q = qrcode(0, 'M');
  q.addData(qrUrl(x), 'Byte');
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) if (q.isDark(i, j)) d += 'M' + (j + 4) + ' ' + (i + 4) + 'h1v1h-1z';
  return { size: n + 8, d };
}
function svgQr(x) {
  const { size, d } = qrMatrix(x);
  return `<svg class="qr" role="img" aria-label="QR de ${e(x.name)}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path fill="black" d="${d}"/></svg>`;
}
function savePng(id) {
  const x = byId(S.places, id),
    { size, d } = qrMatrix(x),
    c = document.createElement('canvas'),
    s = Math.ceil(1024 / size);
  c.width = c.height = size * s;
  let ctx = c.getContext('2d');
  ctx.scale(s, s);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'black';
  ctx.fill(new Path2D(d));
  let a = document.createElement('a');
  a.download = 'CHAR-QR-' + x.name.replace(/[^\p{L}\d_]+/gu, '-') + '.png';
  a.href = c.toDataURL('image/png');
  a.click();
}
const checked = () => $$('.qrgrid input:checked').map((i) => byId(S.places, i.value));
function printCount() {
  const n = checked().length;
  const b = $('[data-do="print"]');
  b.disabled = !n;
  b.innerHTML = ic('print') + 'Imprimer (' + n + ')';
  $('[data-do="all"]').textContent = n === $$('.qrgrid input').length ? 'Tout décocher' : 'Tout cocher';
}
function qrPage(id = '') {
  const arr = S.places.filter((x) => x.active && (!id || id === x.id));
  navigate(
    'qr',
    heading(
      'QR codes',
      'Étiquettes permanentes',
      id ? btn('qr', 'Tous les QR codes', 'qr', 'outline compact') : '',
    ) +
      `<p>Scanne avec l’appareil photo ou depuis CHAR Accès. Chaque étiquette reste valable après un changement de code.</p>
 ${
   arr.length
     ? `<div class="qbar between card"><div class="actions">${btn('all', 'Tout cocher', '', 'soft')}${btn('print', 'Imprimer', 'print', 'primary')}</div><span class="tiny muted">A4 · 8 étiquettes par page</span></div>
 <div class="grid qrgrid">${arr
   .map(
     (x) => `<article class="card">
   <div class="row"><label class="check grow"><input type="checkbox" checked value="${x.id}"><span><strong>${e(x.name)}</strong><small>${kind[x.kind]}</small></span></label></div>
   ${svgQr(x)}
   <div class="actions">${btn('single', 'Imprimer', 'print', 'compact outline', x.id)}${btn('png', 'PNG', 'down', 'compact soft', x.id)}${btn('link', 'Lien', 'copy', 'compact soft', x.id)}</div>
 </article>`,
   )
   .join('')}</div>
 <p class="tiny">Imprime en portrait à 100 %, sans en-tête ni pied de page. Tu peux aussi enregistrer en PDF via la fenêtre d’impression. Teste le premier QR avant de plastifier. Le lien dépend de l’adresse définitive du site.</p>`
     : empty(
         'Aucun emplacement actif. Crée ou réactive un emplacement pour imprimer son étiquette.',
         btn('place', 'Ajouter', 'plus', 'primary'),
         'qr',
       )
 }`,
  );
  if (arr.length) {
    $('.qrgrid').onchange = printCount;
    printCount();
  }
}
function printLabels(id) {
  const list = id ? [byId(S.places, id)] : checked();
  let sheets = '';
  for (let i = 0; i < list.length; i += 8) {
    sheets += `<section class="sheet">${list
      .slice(i, i + 8)
      .map(
        (x) =>
          `<article class="sticker">${svgQr(x)}<div><b>CHAR ACCÈS</b><h2>${e(x.name)}</h2><p>Scanne pour accéder au code.<br>Compte autorisé requis.</p></div></article>`,
      )
      .join('')}</section>`;
  }
  $('#print').innerHTML = sheets;
  if (list.length) window.print();
}
addEventListener('afterprint', () => $('#print').replaceChildren());
async function copyLink(id) {
  const l = qrUrl(byId(S.places, id));
  try {
    await navigator.clipboard.writeText(l);
    toast('Lien copié.');
  } catch {
    prompt('Copie ce lien permanent', l);
  }
}
let stream,
  frame,
  camSession = 0;
function stopCamera() {
  camSession++;
  if (frame) cancelAnimationFrame(frame);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
function closeCam() {
  stopCamera();
  dialog.close();
  dialog.replaceChildren();
}
dialog.addEventListener('cancel', closeCam);
function fromQR(text) {
  let u;
  try {
    u = new URL(text);
  } catch {
    return null;
  }
  const site = new URL(base);
  if (u.origin !== site.origin || u.pathname !== site.pathname || !isTag(u.searchParams.get('q')))
    return null;
  return u.searchParams.get('q');
}
function decoded(data) {
  const tag = fromQR(data);
  if (!tag) {
    $('#camMsg').textContent = 'Ce QR ne correspond pas à ce site CHAR Accès.';
    return false;
  }
  if (busy) return false;
  closeCam();
  run(async () => {
    if (await sync()) await scanTag(tag);
  });
  return true;
}
function detect(img, w, h, max) {
  if (!w || !h) return;
  const scale = Math.min(1, max / Math.max(w, h)),
    c = document.createElement('canvas');
  c.width = Math.floor(w * scale);
  c.height = Math.floor(h * scale);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, {
    inversionAttempts: 'dontInvert',
  })?.data;
}
async function camera() {
  hideCode();
  stopCamera();
  const s = camSession;
  dialog.innerHTML = `<div class="stack"><div class="between"><h2 id="modalTitle">Scanner un QR code</h2>${btn('close', 'Fermer', 'close', 'soft compact')}</div><video muted playsinline autoplay></video><p id="camMsg">Cadre l’étiquette dans la caméra.</p><label>Ou lire une photo du QR<input type="file" id="photo" accept="image/*"></label><small>Lecture locale sur ce téléphone. Tu peux aussi utiliser l’appareil photo habituel.</small></div>`;
  dialog.showModal();
  $('#photo').onchange = async (ev) => {
    let file = ev.target.files[0];
    if (!file) return;
    const obj = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = obj;
      await img.decode();
      if (!dialog.open) return;
      const data = detect(img, img.naturalWidth, img.naturalHeight, 1400);
      if (data) decoded(data);
      else $('#camMsg').textContent = 'QR illisible. Essaie une photo plus nette et bien cadrée.';
    } catch {
      if ($('#camMsg')) $('#camMsg').textContent = 'Format non lisible. Essaie une autre photo.';
    } finally {
      URL.revokeObjectURL(obj);
      ev.target.value = '';
    }
  };
  const v = $('video');
  try {
    const fresh = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    if (s !== camSession) {
      fresh.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = fresh;
    v.srcObject = fresh;
    await v.play();
    let last = 0;
    function tick(now) {
      if (camSession !== s || !dialog.open) return;
      if (now - last > 250 && v.readyState >= 2) {
        last = now;
        let data = detect(v, v.videoWidth, v.videoHeight, 750);
        if (data && decoded(data)) return;
      }
      frame = requestAnimationFrame(tick);
    }
    tick(0);
  } catch {
    if (s === camSession) {
      v.hidden = true;
      $('#camMsg').textContent = 'Caméra indisponible. Autorise son accès ou choisis une image.';
    }
  }
}

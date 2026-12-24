'use strict';
const C = window.CONFIG || {};
const $ = id => document.getElementById(id);
const form = $('formulario');
const CLAVE = 'raul90';

// Algunos navegadores bloquean localStorage: la invitación tiene que andar igual.
const memoria = {
  leer() { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; } },
  guardar(v) { try { localStorage.setItem(CLAVE, JSON.stringify(v)); } catch { /* sin memoria */ } }
};
const azar = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const estado = memoria.leer();
if (!estado.equipo) estado.equipo = azar();

// Enlace personal (.../#i=código): lo crea el panel y dice de quién es la respuesta.
function leerInvitado() {
  const m = location.hash.match(/^#i=([0-9a-f]{16})$/);
  if (m && m[1] !== estado.id) {
    // Otra invitación en el mismo teléfono: empieza en blanco.
    estado.id = m[1];
    delete estado.borrador;
    delete estado.enviado;
  }
  if (!estado.id) estado.id = azar();
  memoria.guardar(estado);
}

function leerForm() {
  const d = new FormData(form);
  const t = k => String(d.get(k) || '').trim();
  return { accion: 'confirmar', id: estado.id, equipo: estado.equipo, dieta: d.getAll('dieta'), detalle: t('detalle'), cancion: t('cancion') };
}

function guardarBorrador() {
  estado.borrador = leerForm();
  memoria.guardar(estado);
}

function restaurar(b) {
  if (!b) return;
  for (const k of ['detalle', 'cancion']) if (b[k]) form.elements[k].value = b[k];
  form.querySelectorAll('[name=dieta]').forEach(c => { c.checked = (b.dieta || []).includes(c.value); });
}

function fallar(msg) { $('error').textContent = msg; }

function mostrarListo(r, enfocar) {
  const filas = [];
  const comida = [...r.dieta, r.detalle].filter(Boolean).join(', ');
  if (comida) filas.push(['Comida', comida]);
  if (r.cancion) filas.push(['Canción', r.cancion]);
  $('resumen').replaceChildren(...filas.flatMap(([a, b]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = a; dd.textContent = b;
    return [dt, dd];
  }));
  $('tarjeta-form').hidden = true;
  $('tarjeta-ok').hidden = false;
  if (enfocar) { $('tarjeta-ok').focus({ preventScroll: true }); $('confirmar').scrollIntoView(); }
}

function textoWhatsApp(r) {
  return ['¡Confirmo mi lugar en el tren de Raúl!',
    (r.dieta.length || r.detalle) && 'Comida: ' + [...r.dieta, r.detalle].filter(Boolean).join(', '),
    r.cancion && 'Canción: ' + r.cancion].filter(Boolean).join('\n');
}

function ofrecerWhatsApp(r) {
  if (!C.WHATSAPP) return false;
  $('whatsapp').href = 'https://wa.me/' + C.WHATSAPP + '?text=' + encodeURIComponent(textoWhatsApp(r));
  $('whatsapp').hidden = false;
  return true;
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  $('error').textContent = '';
  const r = leerForm();
  if (!C.BACKEND_URL) {
    return fallar(ofrecerWhatsApp(r) ? 'Tocá el botón de abajo para mandarnos la confirmación.'
      : 'Vista previa: las confirmaciones todavía no están conectadas.');
  }
  const b = $('enviar'), rotulo = b.textContent;
  b.disabled = true; b.textContent = 'Enviando…';
  try {
    // text/plain evita el preflight, que Apps Script no responde.
    const res = await fetch(C.BACKEND_URL, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(r), signal: AbortSignal.timeout(30000)
    });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error);
    estado.enviado = r;
    $('whatsapp').hidden = true;
    guardarBorrador();
    mostrarListo(r, true);
  } catch {
    fallar('No pudimos guardar tu respuesta. Revisá la conexión y probá otra vez.');
    ofrecerWhatsApp(r);
  } finally {
    b.disabled = false; b.textContent = rotulo;
  }
});

$('cambiar').onclick = () => {
  $('tarjeta-ok').hidden = true; $('tarjeta-form').hidden = false;
  $('comida').scrollIntoView();
};
form.addEventListener('input', guardarBorrador);

if (/^https:\/\//.test(C.PLAYLIST_URL || '')) {
  $('playlist').href = C.PLAYLIST_URL;
  $('playlist').hidden = false;
  $('sin-playlist').hidden = true;
}
leerInvitado();
restaurar(estado.borrador);
if (estado.enviado) mostrarListo(estado.enviado, false);
window.addEventListener('hashchange', () => { if (/^#i=/.test(location.hash)) location.reload(); });

'use strict';
const C = window.CONFIG || {};
const $ = id => document.getElementById(id);
const F = $('ficha-form').elements;
let invitados = [], abierto = null, personas = 1, van = 1, pedido = 0;

// La clave llega una vez en el enlace privado (#clave=…) y queda en este teléfono.
let clave = (location.hash.match(/^#clave=([0-9a-f]+)$/) || [])[1] || '';
try {
  if (clave) localStorage.setItem('raul90-clave', clave);
  else clave = localStorage.getItem('raul90-clave') || '';
} catch { /* sin memoria: hay que entrar siempre con el enlace privado */ }

// En iPhone la app instalada no comparte memoria con Safari: se guarda la dirección actual,
// así que tiene que llevar la clave y no puede mandar el manifiesto (abriría sin ella).
if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
  $('manifiesto').remove();
  if (clave && !location.hash) history.replaceState(null, '', '#clave=' + clave);
}

const MENSAJES = {
  clave: 'Este panel es privado.',
  lleno: 'La lista llegó al máximo de 400 invitaciones.',
  no_existe: 'Esa invitación ya no está en la lista. Actualizá la página.'
};

async function api(accion, datos) {
  const r = await fetch(C.BACKEND_URL, {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...datos, accion, clave }), signal: AbortSignal.timeout(30000)
  });
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.error), { mensaje: MENSAJES[j.error] });
  return j;
}

function nodo(tag, clase, texto) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (texto != null) n.textContent = texto;
  return n;
}
const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
const suma = l => l.reduce((t, i) => t + i.personas, 0);
const sumaVan = l => l.reduce((t, i) => t + i.van, 0);
const enlace = i => new URL(`./?p=2#i=${i.id}&n=${i.personas}`, location.href.split('#')[0]).href;
const situacion = i => i.estado === 'Sin respuesta' && !i.enviado ? 'Sin enviar' : i.estado;
function mensaje(i) {
  const varios = i.personas > 1;
  return `¡Hola, ${i.nombre}! Raúl cumple 90 años y quiere festejarlos con ${varios ? 'ustedes' : 'vos'}. `
    + (varios ? `Esta es su invitación, para ${i.personas} personas: ` : 'Esta es tu invitación: ') + enlace(i);
}
const whatsapp = i => 'https://wa.me/?text=' + encodeURIComponent(mensaje(i));

// WhatsApp en Android no siempre arma la vista previa del link: ahí se adjunta la misma portada que en iPhone sale en la tarjeta del link.
// Se baja al abrir, porque compartir tiene que ocurrir en el mismo toque.
let foto = null;
if (/Android/.test(navigator.userAgent) && navigator.canShare) {
  fetch('img/portada-link.jpg').then(r => r.ok ? r.blob() : Promise.reject()).then(b => {
    const f = new File([b], 'raul-90.jpg', { type: 'image/jpeg' });
    if (navigator.canShare({ files: [f], text: 'x' })) foto = f;
  }).catch(() => { /* sin foto: queda el enlace común de WhatsApp */ });
}
async function enviar(e, i) {
  if (!foto) return marcarEnviado(i);
  e.preventDefault();
  try { await navigator.share({ files: [foto], text: mensaje(i) }); }
  catch (err) {
    if (err.name !== 'AbortError') avisar('No se pudo abrir el menú para compartir. Tocá el nombre y usá «Enviar o copiar link».');
    return; // canceló: no se marca como enviada
  }
  marcarEnviado(i);
}

function avisar(msg) { $('aviso').textContent = msg || ''; $('aviso').hidden = !msg; }

async function cargar() {
  if (!C.BACKEND_URL) return avisar('El panel todavía no está conectado a la planilla.');
  $('entrar').hidden = !!clave;
  if (!clave) return avisar(MENSAJES.clave);
  const n = ++pedido;
  try {
    const j = await api('listar');
    if (n !== pedido) return; // llegó tarde: ya hubo un cambio o un pedido más nuevo
    invitados = j.invitados;
    avisar('');
    pintar();
  } catch (e) {
    if (e.message === 'clave') $('entrar').hidden = false;
    if (n === pedido) avisar(e.mensaje || 'No se pudo actualizar la lista. Revisá la conexión.');
  }
}

function pintar() {
  const siVan = invitados.filter(i => i.estado === 'Confirmado');
  const faltan = invitados.filter(i => i.estado === 'Sin respuesta');
  $('van').textContent = sumaVan(siVan);
  $('van-texto').textContent = sumaVan(siVan) === 1 ? 'persona va' : 'personas van';
  $('resumen').textContent = invitados.length
    ? `De ${suma(invitados)} invitadas. ` + (faltan.length ? `Sin respuesta: ${suma(faltan)}.` : 'Ya respondieron todos.') : 'Todavía no invitaste a nadie.';

  const filtro = $('filtro').value;
  const orden = [...invitados].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const visibles = orden.filter(i => !filtro || i.estado === filtro || situacion(i) === filtro);
  $('lista').replaceChildren(...visibles.map(i => {
    const li = nodo('li'), b = nodo('button', 'persona');
    b.append(nodo('b', '', i.nombre));
    const s = nodo('small');
    s.append(nodo('span', i.estado.split(' ')[0], situacion(i)), ' · ' + (i.estado === 'Confirmado' && i.personas > 1 ? `van ${i.van} de ${i.personas}` : plural(i.personas, 'persona', 'personas')));
    b.append(s);
    const comida = [...i.dieta, i.detalle].filter(Boolean).join(', ');
    if (comida) b.append(nodo('small', '', 'Comida: ' + comida));
    if (i.cancion) b.append(nodo('small', '', 'Canción: ' + i.cancion));
    b.onclick = () => abrir(i, 'datos');
    li.append(b);
    if (i.estado === 'Sin respuesta') {
      const m = nodo('a', 'mandar', i.enviado ? 'Reenviar' : 'Enviar');
      m.href = whatsapp(i); m.target = '_blank'; m.rel = 'noopener';
      m.setAttribute('aria-label', m.textContent + ' invitación a ' + i.nombre);
      m.onclick = e => enviar(e, i);
      li.append(m);
    }
    return li;
  }));
  if (!visibles.length) $('lista').append(nodo('li', 'vacio', filtro ? 'No hay invitados en este estado.' : 'Tocá «Cargar lista de invitados» para empezar.'));

  const conDieta = orden.filter(i => i.estado === 'Confirmado');
  const grupos = new Map();
  conDieta.forEach(i => i.dieta.forEach(d => grupos.set(d, [...(grupos.get(d) || []), i.nombre])));
  const bloques = [...grupos].map(([d, l]) => grupo(d, l.join(', ')));
  conDieta.filter(i => i.detalle).forEach(i => bloques.push(grupo(i.nombre, i.detalle)));
  $('comida').replaceChildren(...(bloques.length ? bloques : [nodo('p', 'vacio', 'Nadie avisó restricciones por ahora.')]));

  const temas = orden.filter(i => i.cancion).map(i => grupo(i.cancion, i.nombre));
  $('musica').replaceChildren(...(temas.length ? temas : [nodo('p', 'vacio', 'Acá aparecen las canciones que escriban en la invitación. Las que sumen directo a la playlist se ven en la playlist.')]));
}

function grupo(titulo, texto) {
  const d = nodo('div', 'grupo');
  d.append(nodo('h3', '', titulo), nodo('p', '', texto));
  return d;
}

function pintarPersonas() {
  $('personas').textContent = personas;
  $('menos').disabled = personas <= 1;
  $('mas').disabled = personas >= 20;
  van = Math.min(van, personas);
  $('campo-van').hidden = !abierto || personas < 2 || F.estado.value !== 'Confirmado';
  $('van-n').textContent = van;
  $('van-menos').disabled = van <= 1;
  $('van-mas').disabled = van >= personas;
}

function abrir(i, paso) {
  abierto = i;
  const datos = paso === 'datos';
  $('paso-datos').hidden = !datos;
  $('paso-enviar').hidden = datos;
  $('error').textContent = '';
  if (datos) {
    $('ficha-titulo').textContent = i ? 'Editar invitación' : 'Nueva invitación';
    F.nombre.value = i ? i.nombre : '';
    F.estado.value = i ? i.estado : 'Sin respuesta';
    personas = i ? i.personas : 1;
    van = i && i.van || personas;
    $('campo-estado').hidden = $('borrar').hidden = $('ver-link').hidden = !i;
    $('guardar').textContent = i ? 'Guardar cambios' : 'Crear link';
    pintarPersonas();
  } else {
    $('ficha-titulo').textContent = i.nombre;
    $('copiar').textContent = 'Copiar link';
    $('whatsapp').href = whatsapp(i);
  }
  if (!$('ficha').open) $('ficha').showModal();
  if (datos && !i) F.nombre.focus();
}

async function ocupado(boton, fn) {
  boton.disabled = true;
  $('error').textContent = '';
  try { await fn(); } catch (e) { $('error').textContent = e.mensaje || 'No se pudo guardar. Revisá la conexión y probá otra vez.'; }
  finally { boton.disabled = false; }
}

function reemplazar(nuevo) {
  pedido++; // descarta una lista pedida antes de este cambio
  invitados = invitados.filter(i => i.id !== nuevo.id).concat(nuevo);
  avisar('');
  pintar();
}

$('ficha-form').onsubmit = e => {
  e.preventDefault();
  const nombre = F.nombre.value.trim(), i = abierto;
  if ($('guardar').disabled || $('paso-datos').hidden) return;
  if (!nombre) { $('error').textContent = 'Escribí el nombre.'; F.nombre.focus(); return; }
  ocupado($('guardar'), async () => {
    const j = await api('guardar', { id: i ? i.id : '', nombre, personas, van, estado: F.estado.value });
    reemplazar(j.invitado);
    if (i) $('ficha').close(); else abrir(j.invitado, 'enviar');
  });
};
$('borrar').onclick = () => {
  const i = abierto;
  if (!confirm(`¿Quitar a ${i.nombre} de la lista? También se borra su respuesta.`)) return;
  ocupado($('borrar'), async () => {
    await api('borrar', { id: i.id });
    pedido++;
    invitados = invitados.filter(x => x.id !== i.id);
    pintar();
    $('ficha').close();
  });
};
async function marcarEnviado(i) {
  try { reemplazar((await api('enviado', { id: i.id })).invitado); }
  catch { avisar('No se pudo anotar como enviada la invitación de ' + i.nombre + '.'); }
}
$('whatsapp').onclick = e => enviar(e, abierto);
$('ver-link').onclick = () => abrir(abierto, 'enviar');
$('copiar').onclick = async () => {
  try { await navigator.clipboard.writeText(enlace(abierto)); $('copiar').textContent = 'Link copiado'; marcarEnviado(abierto); }
  catch { prompt('Copiá este link:', enlace(abierto)); }
};
$('cerrar').onclick = () => $('ficha').close();
$('nueva').onclick = () => abrir(null, 'datos');
$('menos').onclick = () => { personas--; pintarPersonas(); };
$('mas').onclick = () => { if (van === personas) van++; personas++; pintarPersonas(); };
$('van-menos').onclick = () => { van--; pintarPersonas(); };
$('van-mas').onclick = () => { van++; pintarPersonas(); };
F.estado.onchange = pintarPersonas;

// ---------- Carga de la lista: "Marta y Luis, 2" por renglón (también sirve pegar dos columnas de Excel)
function leerLista(texto) {
  const vistos = new Set(invitados.map(i => i.nombre.toLowerCase()));
  return texto.split('\n').map(r => r.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).map(r => {
    const m = r.match(/^(.*?)[\s,;:(–-]+(\d+)\s*(?:personas?|pers\.?)?\)?$/i);
    const i = { nombre: (m ? m[1] : r).trim().slice(0, 100), personas: m ? Number(m[2]) : 1 };
    if (!i.nombre || /^\d+$/.test(i.nombre)) i.problema = 'falta el nombre';
    else if (i.personas < 1 || i.personas > 20) i.problema = 'cantidad de 1 a 20';
    else if (vistos.has(i.nombre.toLowerCase())) i.problema = 'ya está en la lista';
    vistos.add(i.nombre.toLowerCase());
    return i;
  });
}
function previsualizar() {
  const lista = leerLista($('texto').value), bien = lista.filter(i => !i.problema);
  $('carga-total').textContent = lista.length ? `${plural(bien.length, 'invitación', 'invitaciones')} para ${plural(suma(bien), 'persona', 'personas')}` : '';
  $('carga-previa').replaceChildren(...lista.map(i => {
    const li = nodo('li');
    li.append(nodo('b', '', i.nombre), nodo('span', i.problema ? 'mal' : '', i.problema || plural(i.personas, 'persona', 'personas')));
    return li;
  }));
  $('carga-guardar').disabled = !bien.length;
  return bien;
}
$('cargar').onclick = () => { $('carga-error').textContent = ''; previsualizar(); $('carga').showModal(); };
$('texto').oninput = previsualizar;
$('carga-cerrar').onclick = () => $('carga').close();
$('carga-form').onsubmit = async e => {
  e.preventDefault();
  const lista = previsualizar();
  if (!lista.length) return;
  $('carga-guardar').disabled = true;
  $('carga-guardar').textContent = 'Cargando…';
  $('carga-error').textContent = '';
  try {
    const j = await api('cargar', { lista: lista.map(({ nombre, personas }) => ({ nombre, personas })) });
    pedido++;
    invitados = j.invitados;
    $('texto').value = '';
    $('filtro').value = 'Sin enviar';
    pintar();
    $('carga').close();
  } catch (err) {
    $('carga-error').textContent = err.mensaje || 'No se pudo cargar. Revisá la conexión y probá otra vez: no se duplica nada.';
    $('carga-guardar').disabled = false;
  } finally { $('carga-guardar').textContent = 'Cargar'; }
};
$('filtro').onchange = pintar;
document.querySelectorAll('.solapas button').forEach(b => {
  b.onclick = () => document.querySelectorAll('.solapas button').forEach(x => {
    x.setAttribute('aria-pressed', x === b);
    $(x.dataset.vista).hidden = x !== b;
  });
});
$('entrar').onsubmit = e => {
  e.preventDefault();
  const m = $('acceso').value.match(/([0-9a-f]{32})\s*$/);
  if (!m) return avisar('Ese no es el link privado del panel.');
  clave = m[1];
  try { localStorage.setItem('raul90-clave', clave); } catch { /* sin memoria */ }
  avisar('Cargando…');
  cargar();
};
let instalador = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalador = e; $('instalar').hidden = false; });
window.addEventListener('appinstalled', () => { $('instalar').hidden = true; });
$('instalar').onclick = () => { $('instalar').hidden = true; instalador.prompt(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) cargar(); });
setInterval(() => { if (!document.hidden && clave && C.BACKEND_URL) cargar(); }, 60000);
cargar();

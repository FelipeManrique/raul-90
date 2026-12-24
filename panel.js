'use strict';
const C = window.CONFIG || {};
const $ = id => document.getElementById(id);
const F = $('ficha-form').elements;
let invitados = [], abierto = null, personas = 1, pedido = 0;

// La clave llega una vez en el enlace privado (#clave=…) y queda en este teléfono.
let clave = (location.hash.match(/^#clave=([0-9a-f]+)$/) || [])[1] || '';
try {
  if (clave) localStorage.setItem('raul90-clave', clave);
  else clave = localStorage.getItem('raul90-clave') || '';
} catch { /* sin memoria: hay que entrar siempre con el enlace privado */ }

const MENSAJES = {
  clave: 'Este panel es privado. Abrilo con tu enlace de acceso.',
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
const enlace = i => new URL('./#i=' + i.id, location.href.split('#')[0]).href;

function avisar(msg) { $('aviso').textContent = msg || ''; $('aviso').hidden = !msg; }

async function cargar() {
  if (!C.BACKEND_URL) return avisar('El panel todavía no está conectado a la planilla.');
  if (!clave) return avisar(MENSAJES.clave);
  const n = ++pedido;
  try {
    const j = await api('listar');
    if (n !== pedido) return; // llegó tarde: ya hubo un cambio o un pedido más nuevo
    invitados = j.invitados;
    avisar('');
    pintar();
  } catch (e) {
    if (n === pedido) avisar(e.mensaje || 'No se pudo actualizar la lista. Revisá la conexión.');
  }
}

function pintar() {
  const van = invitados.filter(i => i.estado === 'Confirmado');
  const faltan = invitados.filter(i => i.estado === 'Sin respuesta');
  $('van').textContent = suma(van);
  $('van-texto').textContent = suma(van) === 1 ? 'persona va' : 'personas van';
  $('resumen').textContent = invitados.length
    ? `De ${suma(invitados)} invitadas. ` + (faltan.length ? `Sin respuesta: ${suma(faltan)}.` : 'Ya respondieron todos.') : 'Todavía no invitaste a nadie.';

  const filtro = $('filtro').value;
  const orden = [...invitados].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const visibles = orden.filter(i => !filtro || i.estado === filtro);
  $('lista').replaceChildren(...visibles.map(i => {
    const li = nodo('li'), b = nodo('button', 'persona');
    b.append(nodo('b', '', i.nombre));
    const s = nodo('small');
    const estado = i.estado === 'Sin respuesta' && !i.enviado ? 'Sin enviar' : i.estado;
    s.append(nodo('span', i.estado.split(' ')[0], estado), ' · ' + plural(i.personas, 'persona', 'personas'));
    b.append(s);
    const comida = [...i.dieta, i.detalle].filter(Boolean).join(', ');
    if (comida) b.append(nodo('small', '', 'Comida: ' + comida));
    if (i.cancion) b.append(nodo('small', '', 'Canción: ' + i.cancion));
    b.onclick = () => abrir(i, 'datos');
    li.append(b);
    if (i.estado === 'Sin respuesta') {
      const m = nodo('button', 'mandar', i.enviado ? 'Reenviar' : 'Enviar');
      m.setAttribute('aria-label', m.textContent + ' invitación a ' + i.nombre);
      m.onclick = () => abrir(i, 'enviar');
      li.append(m);
    }
    return li;
  }));
  if (!visibles.length) $('lista').append(nodo('li', 'vacio', filtro ? 'No hay invitados en este estado.' : 'Tocá «Enviar invitación» para sumar al primero.'));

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
    $('campo-estado').hidden = $('borrar').hidden = !i;
    $('guardar').textContent = i ? 'Guardar cambios' : 'Crear link';
    pintarPersonas();
  } else {
    $('ficha-titulo').textContent = i.nombre;
    $('copiar').textContent = 'Copiar link';
    const [con, tu] = i.personas > 1 ? ['ustedes', 'su'] : ['vos', 'tu'];
    $('whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent(`¡Hola, ${i.nombre}! Raúl cumple 90 años y quiere festejarlos con ${con}. Esta es ${tu} invitación: ${enlace(i)}`);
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
    const j = await api('guardar', { id: i ? i.id : '', nombre, personas, estado: F.estado.value });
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
async function marcarEnviado() {
  const i = abierto;
  try { reemplazar((await api('enviado', { id: i.id })).invitado); }
  catch { avisar('No se pudo anotar como enviada la invitación de ' + i.nombre + '.'); }
}
$('whatsapp').onclick = marcarEnviado;
$('copiar').onclick = async () => {
  try { await navigator.clipboard.writeText(enlace(abierto)); $('copiar').textContent = 'Link copiado'; marcarEnviado(); }
  catch { prompt('Copiá este link:', enlace(abierto)); }
};
$('cerrar').onclick = () => $('ficha').close();
$('nueva').onclick = () => abrir(null, 'datos');
$('menos').onclick = () => { personas--; pintarPersonas(); };
$('mas').onclick = () => { personas++; pintarPersonas(); };
$('filtro').onchange = pintar;
document.querySelectorAll('.solapas button').forEach(b => {
  b.onclick = () => document.querySelectorAll('.solapas button').forEach(x => {
    x.setAttribute('aria-pressed', x === b);
    $(x.dataset.vista).hidden = x !== b;
  });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) cargar(); });
setInterval(() => { if (!document.hidden && clave && C.BACKEND_URL) cargar(); }, 60000);
cargar();

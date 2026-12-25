/* Examen del día: qué preguntas tocan, racha con comodines y premios. Sin DOM ni
   almacenamiento, como logica.js (script clásico por el mismo motivo).

   Todo sale de un solo registro, { 'AAAA-MM-DD': { nota, a, f, b, ids, resp, cuando } }:
   la racha, los comodines y los premios se CALCULAN cada vez, no se guardan. Así no se
   pueden desajustar ni hay que acordarse de sumar nada al cambiar de día. */
(function (raiz) {
  'use strict';
  const L = typeof module !== 'undefined' && module.exports ? require('./logica.js') : raiz.Logica;

  const DESDE = '2026-12-25';     // primer examen del día. No cambiar: movería los ya hechos
  const N = 20;
  const MS_DIA = 86400000;
  const MAX_COMODINES = 2, CADA_COMODIN = 7;

  /* ---------- Fechas ('AAAA-MM-DD'; las cuentas, en UTC para que el cambio de hora no
     cree días de 23 o 25 horas) ---------- */
  const dos = n => String(n).padStart(2, '0');
  const fechaDe = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;   // la del móvil
  const num = f => { const [a, m, d] = f.split('-').map(Number); return Math.round(Date.UTC(a, m - 1, d) / MS_DIA); };
  const deNum = n => new Date(n * MS_DIA).toISOString().slice(0, 10);
  const mas = (f, n) => deNum(num(f) + n);
  const valida = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && deNum(num(f)) === f;
  const lunes = f => { const n = num(f); return deNum(n - (n + 3) % 7); };     // el 1-1-1970 fue jueves

  /* ---------- Azar con semilla (mulberry32: igual en todos los móviles) ---------- */
  function azarDe(texto) {
    let h = 2166136261;
    for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619);
    return () => {
      h = (h + 0x6D2B79F5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Las 20 de una fecha. Fuera las impugnables (la nota no puede depender de una dudosa),
     las repetidas y las que continúan otra. El banco se recorre entero antes de repetir:
     dentro de cada vuelta, las de cada tema se reparten por igual, así que todos los días
     hay muchos temas y ninguno pesa más de lo que pesa en el banco. */
  const elegibles = banco => banco.filter(p => !p.impugnable && !p.duplicadaDe && !p.relacionada);
  function preguntasDe(banco, fecha) {
    const lista = elegibles(banco).slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    const porVuelta = Math.max(1, Math.floor(lista.length / N));
    const d = num(fecha) - num(DESDE), vuelta = Math.floor(d / porVuelta), k = d - vuelta * porVuelta;
    const azar = azarDe('vuelta-' + vuelta), temas = new Map();
    for (const p of lista) { if (!temas.has(p.tema)) temas.set(p.tema, []); temas.get(p.tema).push(p); }
    const puestos = [];
    for (const l of temas.values()) {
      const u = azar();
      L.barajar(l, azar).forEach((p, i) => puestos.push({ p, x: (i + u) / l.length }));
    }
    puestos.sort((a, b) => a.x - b.x || (a.p.id < b.p.id ? -1 : 1));
    return L.barajar(puestos.slice(k * N, k * N + N).map(q => q.p), azarDe('dia-' + fecha));
  }

  /* ---------- Racha ----------
     Cuenta el examen hecho en su día (cuando === fecha). Cada 7 seguidos se gana un
     comodín, dos guardados como mucho; un día sin examen gasta uno y la racha sigue, sin
     sumar. Hoy sin hacer todavía no la rompe. */
  function racha(dias, hoy) {
    const enSuDia = f => dias[f] && dias[f].cuando === f;
    const hechos = Object.keys(dias).filter(f => enSuDia(f) && f <= hoy).sort();
    const r = { actual: 0, mejor: 0, comodines: 0, salvados: [], hoy: !!enSuDia(hoy), falta: CADA_COMODIN };
    if (!hechos.length) return r;
    for (let f = hechos[0]; f <= hoy; f = mas(f, 1)) {
      if (enSuDia(f)) {
        r.actual++;
        if (r.actual % CADA_COMODIN === 0) r.comodines = Math.min(MAX_COMODINES, r.comodines + 1);
        r.mejor = Math.max(r.mejor, r.actual);
      } else if (f === hoy) break;
      else if (r.comodines > 0 && r.actual > 0) { r.comodines--; r.salvados.push(f); }
      else r.actual = 0;
    }
    r.falta = CADA_COMODIN - r.actual % CADA_COMODIN;
    return r;
  }

  /* ---------- Medallas y premios ---------- */
  const MEDALLAS = [
    { id: 'diamante', ico: '💎', nombre: 'Diamante', min: 10 },
    { id: 'oro', ico: '🥇', nombre: 'Oro', min: 9 },
    { id: 'plata', ico: '🥈', nombre: 'Plata', min: 7 },
    { id: 'bronce', ico: '🥉', nombre: 'Bronce', min: 5 }
  ];
  const medalla = nota => MEDALLAS.find(m => nota >= m.min) || null;
  const media = l => l.reduce((s, x) => s + x, 0) / l.length;
  const diasDelMes = m => { const [a, b] = m.split('-').map(Number); return new Date(Date.UTC(a, b, 0)).getUTCDate(); };
  const mesAntes = m => { const [a, b] = m.split('-').map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${dos(b - 1)}`; };
  const dato2 = x => x.toFixed(2).replace('.', ',');

  /* Devuelve los premios en orden de pantalla: { id, grupo, ico, nombre, que, veces, tengo, meta }.
     veces: 0 si no se tiene; los que se repiten pasan de 1. tengo/meta: cuánto falta. */
  function premios(dias, hoy) {
    const fechas = Object.keys(dias).filter(f => f <= hoy).sort(), notas = fechas.map(f => dias[f].nota), r = racha(dias, hoy), out = [];
    const escalon = (grupo, id, ico, nombre, que, tengo, meta) => out.push({ id, grupo, ico, nombre, que, veces: tengo >= meta ? 1 : 0, tengo: Math.min(tengo, meta), meta });
    const repite = (grupo, id, ico, nombre, que, veces) => out.push({ id, grupo, ico, nombre, que, veces, repite: true });

    for (const [n, ico, nombre] of [[3, '🌱', 'Arranque'], [7, '🔥', 'Una semana seguida'], [14, '💪', 'Dos semanas'], [30, '🏅', 'Un mes seguido'], [60, '🚀', 'Dos meses'], [100, '💯', 'Cien días'], [180, '⛰️', 'Medio año'], [365, '👑', 'Un año entero']])
      escalon('constancia', 'racha' + n, ico, nombre, `${n} días seguidos`, r.mejor, n);
    /* semanas (de lunes a domingo) y meses: valen también los días recuperados */
    const semanas = new Map(), meses = new Map();
    fechas.forEach((f, i) => {
      const s = lunes(f), m = f.slice(0, 7);
      if (!semanas.has(s)) semanas.set(s, []);
      if (!meses.has(m)) meses.set(m, []);
      semanas.get(s).push(notas[i]); meses.get(m).push(notas[i]);
    });
    repite('constancia', 'semana', '📅', 'Semana completa', 'Los 7 exámenes de lunes a domingo', [...semanas.values()].filter(l => l.length === 7).length);
    repite('constancia', 'mes', '🗓️', 'Mes completo', 'Todos los exámenes de un mes', [...meses].filter(([m, l]) => l.length === diasDelMes(m)).length);
    for (const [n, ico] of [[10, '📘'], [50, '📚'], [100, '🎓'], [250, '🏛️']]) escalon('constancia', 'total' + n, ico, `${n} exámenes`, 'En total, seguidos o no', fechas.length, n);

    for (const m of MEDALLAS.slice().reverse()) repite('nota', m.id, m.ico, m.nombre, m.min === 10 ? 'Un 10' : `Nota de ${m.min} o más`, notas.filter(x => medalla(x) === m).length);
    let seg = 0, mejorSeg = 0;
    for (const x of notas) { seg = x >= 5 ? seg + 1 : 0; mejorSeg = Math.max(mejorSeg, seg); }
    for (const [n, ico] of [[5, '✅'], [15, '🎯'], [30, '🛡️']]) escalon('nota', 'aprobados' + n, ico, `${n} aprobados seguidos`, 'Un suspenso empieza la cuenta de nuevo', mejorSeg, n);
    repite('nota', 'semana7', '⭐', 'Semana de notable', 'Media de 7 o más, con 5 exámenes al menos', [...semanas.values()].filter(l => l.length >= 5 && media(l) >= 7).length);
    /* solo meses ya cerrados: a mitad de mes, la media puede volver a bajar */
    repite('nota', 'mejora', '📈', 'Mes mejor que el anterior', 'Subir la media, con 10 exámenes en cada mes', [...meses].filter(([m, l]) => { const a = meses.get(mesAntes(m)); return m < hoy.slice(0, 7) && a && l.length >= 10 && a.length >= 10 && media(l) > media(a); }).length);
    return out;
  }
  /* Lo ganado desde la última vez que se miró. vistos: { id: veces } */
  const nuevos = (lista, vistos) => lista.filter(p => p.veces > (Number(vistos[p.id]) || 0));
  const comoVistos = lista => Object.fromEntries(lista.filter(p => p.veces).map(p => [p.id, p.veces]));

  /* A qué día se apunta: el de hoy, o el de su fecha si se empezó ese día y se entrega
     pasada la medianoche (hasta 3 horas). */
  function cuandoCuenta(fecha, inicio, ahora) {
    if (fechaDe(new Date(inicio)) === fecha && ahora - inicio >= 0 && ahora - inicio < 3 * 3600000) return fecha;
    return fechaDe(new Date(ahora));
  }

  /* Lo leído del almacén o de una copia: solo entra lo que cuadra */
  function limpiar(x) {
    const r = {};
    if (!x || typeof x !== 'object' || Array.isArray(x)) return r;
    for (const f of Object.keys(x)) {
      const d = x[f];
      if (!valida(f) || !d || typeof d !== 'object' || typeof d.nota !== 'number' || !(d.nota >= 0 && d.nota <= 10) || !valida(d.cuando) || !Array.isArray(d.ids) || !Array.isArray(d.resp) || d.ids.length !== d.resp.length || d.ids.length > 50) continue;
      if (!d.ids.every(i => typeof i === 'string') || !d.resp.every(i => i === null || Number.isInteger(i))) continue;
      const n = v => (Number.isInteger(v) && v >= 0 && v <= 50 ? v : 0);
      r[f] = { nota: d.nota, a: n(d.a), f: n(d.f), b: n(d.b), ids: d.ids, resp: d.resp, cuando: d.cuando };
    }
    return r;
  }

  const api = { DESDE, N, MAX_COMODINES, MEDALLAS, fechaDe, num, mas, valida, lunes, diasDelMes, elegibles, preguntasDe, racha, medalla, premios, nuevos, comoVistos, cuandoCuenta, limpiar, dato2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Dia = api;
})(typeof window !== 'undefined' ? window : globalThis);

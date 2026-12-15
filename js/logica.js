/* Lógica pura del test: sin DOM ni almacenamiento, para poder probarla desde Node.
   Se carga como <script> clásico (no módulo ES) porque los módulos ES no funcionan
   abriendo index.html con file:// en Chrome. */
(function (raiz) {
  'use strict';

  const DIA = 86400000;
  // Días hasta volver a preguntar según la caja de Leitner (índice = caja 1..5).
  const INTERVALOS = [0, 0, 1, 3, 7, 16];

  function barajar(lista, azar = Math.random) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* filtros: { temas: [..] | null, convocatorias: [..] | null, soloImpugnables, ids: Set | null, sinDuplicadas } */
  function filtrar(preguntas, f = {}) {
    return preguntas.filter(p =>
      (!f.sinDuplicadas || !p.duplicadaDe) &&
      (!f.temas || f.temas.length === 0 || f.temas.includes(p.tema)) &&
      (!f.convocatorias || f.convocatorias.length === 0 || f.convocatorias.includes(p.convocatoria)) &&
      (!f.soloImpugnables || p.impugnable) &&
      (!f.ids || f.ids.has(p.id)));
  }

  /* respuestas: array con el índice elegido o null (en blanco), alineado con preguntas.
     Nota sobre 10. Con penalización, cada fallo resta 1/(k−1), siendo k el número de
     opciones: 1/3 con 4 opciones (lo habitual en OPE) y 1/4 con 5. Así contestar al
     azar sale a 0 de media en cualquier pregunta. La nota no baja de 0. */
  function puntuar(preguntas, respuestas, penalizacion) {
    let aciertos = 0, fallos = 0, blancos = 0, descuento = 0;
    preguntas.forEach((p, i) => {
      const r = respuestas[i];
      if (r === null || r === undefined) blancos++;
      else if (r === p.correcta) aciertos++;
      else { fallos++; descuento += 1 / ((p.opciones ? p.opciones.length : 4) - 1); }
    });
    const n = preguntas.length;
    const netas = penalizacion ? aciertos - descuento : aciertos;
    const nota = n ? Math.max(0, (netas / n) * 10) : 0;
    return { n, aciertos, fallos, blancos, descuento, netas, nota: Math.round(nota * 100) / 100 };
  }

  /* Registro por pregunta: { vistas, aciertos, fallos, caja, proxima, ultimoFallo } */
  function registrar(reg, acierto, ahora) {
    const r = Object.assign({ vistas: 0, aciertos: 0, fallos: 0, caja: 0, proxima: 0, ultimoFallo: false }, reg);
    r.vistas++;
    if (acierto) {
      r.aciertos++;
      // Una pregunta nueva acertada salta a la caja 2: en la 1 volvería a salir hoy mismo.
      r.caja = Math.min(5, Math.max(1, r.caja) + 1);
    } else {
      r.fallos++;
      r.caja = 1;
    }
    r.ultimoFallo = !acierto;
    r.proxima = ahora + INTERVALOS[r.caja] * DIA;
    return r;
  }

  /* Repaso espaciado: primero las vencidas (las de caja más baja antes), luego
     preguntas nuevas hasta completar n. */
  function seleccionRepaso(preguntas, stats, n, ahora, azar = Math.random) {
    const vencidas = [], nuevas = [];
    for (const p of preguntas) {
      const r = stats[p.id];
      if (!r) nuevas.push(p);
      else if (r.proxima <= ahora) vencidas.push(p);
    }
    vencidas.sort((a, b) => stats[a.id].caja - stats[b.id].caja || stats[a.id].proxima - stats[b.id].proxima);
    return vencidas.concat(barajar(nuevas, azar)).slice(0, n);
  }

  function falladas(preguntas, stats) {
    return preguntas.filter(p => stats[p.id] && stats[p.id].ultimoFallo);
  }

  function resumenPorTema(preguntas, stats) {
    const m = new Map();
    for (const p of preguntas) {
      const t = m.get(p.tema) || { tema: p.tema, total: 0, vistas: 0, aciertos: 0, fallos: 0 };
      t.total++;
      const r = stats[p.id];
      if (r) { t.vistas++; t.aciertos += r.aciertos; t.fallos += r.fallos; }
      m.set(p.tema, t);
    }
    return [...m.values()];
  }

  function escapar(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  const api = { barajar, filtrar, puntuar, registrar, seleccionRepaso, falladas, resumenPorTema, escapar, INTERVALOS, DIA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else raiz.Logica = api;
})(typeof window !== 'undefined' ? window : globalThis);

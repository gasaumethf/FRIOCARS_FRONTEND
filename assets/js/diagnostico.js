// ══════════════════════════════════════════════════════
//  FRÍO CARS — diagnostico.js
// ══════════════════════════════════════════════════════
const API_DIAG = 'https://friocars-backend.onrender.com/api/diagnostico';
const CAMPOS = ['presion_alta', 'presion_baja', 'temp_evaporador', 'temp_ambiente'];
const $ = id => document.getElementById(id);
const form = $('form');
const bonito = c => c ? c.replaceAll('_', ' ') : '—';
let actual = null;

async function api(ruta = '', opciones = {}) {
    const r = await fetch(API_DIAG + ruta, {
        ...opciones,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `Error ${r.status} del servidor`);
    return data;
}

const elemento = (tag, texto, clase) => {
    const e = document.createElement(tag);
    e.textContent = texto;
    if (clase) e.className = clase;
    return e;
};

function ponerLectura(datos) {
    CAMPOS.concat('placa', 'observaciones').forEach(c => {
        if (datos[c] !== undefined) form.elements[c].value = datos[c];
    });
}

document.querySelectorAll('[data-v]').forEach(btn => btn.addEventListener('click', () => {
    const v = btn.dataset.v.split(',');
    ponerLectura(Object.fromEntries(CAMPOS.map((c, i) => [c, v[i]])));
    form.dataset.origen = 'SIMULADO';
    form.requestSubmit();
}));

// Si el usuario escribe a mano, la lectura deja de ser de sensor o simulada
form.addEventListener('input', e => { if (CAMPOS.includes(e.target.name)) delete form.dataset.origen; });

// Lectura externa: JSON {presion_alta: ...} o CSV con encabezados iguales
$('archivo').addEventListener('change', async e => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    try {
        const texto = (await archivo.text()).replace(/^﻿/, '').trim();
        let datos;
        if (archivo.name.toLowerCase().endsWith('.json')) {
            datos = [].concat(JSON.parse(texto))[0];
        } else {
            const [cab, fila] = texto.split(/\r?\n/);
            const sep = cab.includes(';') ? ';' : ',';
            const valores = fila.split(sep);
            datos = Object.fromEntries(cab.split(sep).map((c, i) => [c.trim(), valores[i]?.trim()]));
        }
        if (!CAMPOS.every(c => datos?.[c] !== undefined)) throw new Error();
        ponerLectura(datos);
        $('error').textContent = '';
    } catch {
        $('error').textContent = `El archivo debe tener: ${CAMPOS.join(', ')}`;
    }
});

form.addEventListener('submit', async e => {
    e.preventDefault();
    const boton = form.querySelector('button[type=submit]');
    if (boton.disabled) return;
    boton.disabled = true;
    boton.textContent = 'Analizando…';
    $('error').textContent = '';
    $('resultado').hidden = true;
    $('vacio').hidden = false;
    const lectura = Object.fromEntries(new FormData(form));
    const origen = form.dataset.origen;
    if (origen) lectura.observaciones = `[${origen}] ${lectura.observaciones}`.trim();
    try {
        actual = await api('', { method: 'POST', body: JSON.stringify(lectura) });
        actual.simulado = origen === 'SIMULADO';
        mostrar(actual, lectura);
        marcarCircuito(actual.diagnostico);
        cargarHistorial();
    } catch (err) {
        $('error').textContent = err.message;
        $('manual').open = true;
    } finally {
        boton.disabled = false;
        boton.textContent = 'Diagnosticar';
    }
});

// ── Gráficas en SVG, sin librerías ─────────────────────
function svg(tag, atributos = {}, texto) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(atributos).forEach(([k, v]) => e.setAttribute(k, v));
    if (texto !== undefined) e.textContent = texto;
    return e;
}

const estadoDe = (v, min, max) =>
    v < min ? { texto: 'Bajo', color: '#d97706' }
        : v > max ? { texto: 'Alto', color: '#dc2626' }
            : { texto: 'Normal', color: '#15803d' };

// Manómetro de 270°: franja verde = rango normal, arco de color = lectura
function manometro(nombre, valor, min, max, tope, color) {
    const angulo = v => (-225 + 270 * Math.max(0, Math.min(1, v / tope))) * Math.PI / 180;
    const punto = (v, r) => [100 + r * Math.cos(angulo(v)), 100 + r * Math.sin(angulo(v))];
    const arco = (desde, hasta, r, atributos) => {
        const [x1, y1] = punto(desde, r), [x2, y2] = punto(hasta, r);
        const largo = angulo(hasta) - angulo(desde) > Math.PI ? 1 : 0;
        return svg('path', { d: `M${x1} ${y1} A${r} ${r} 0 ${largo} 1 ${x2} ${y2}`, fill: 'none', ...atributos });
    };
    const estado = estadoDe(valor, min, max);
    const tono = { Bajo: '#ffb020', Alto: '#ff5d5d', Normal: '#2ee6a6' }[estado.texto];
    const s = svg('svg', { viewBox: '0 0 200 178', role: 'img', 'aria-label': `${nombre}: ${valor} psi, ${estado.texto}` });
    s.append(
        arco(0, tope, 76, { stroke: '#1f2b45', 'stroke-width': 12, 'stroke-linecap': 'round' }),
        arco(min, Math.min(max, tope), 89, { stroke: '#2ee6a6', 'stroke-width': 4 }),
        arco(0, Math.max(tope * .004, Math.min(valor, tope)), 76, { stroke: tono, 'stroke-width': 12, 'stroke-linecap': 'round' }));
    for (let i = 0; i <= 10; i++) {
        const [x1, y1] = punto(tope * i / 10, 64), [x2, y2] = punto(tope * i / 10, i % 5 ? 60 : 56);
        s.append(svg('line', { x1, y1, x2, y2, stroke: '#475569', 'stroke-width': 1.5 }));
    }
    s.append(
        svg('text', { x: 100, y: 108, class: 'valor' }, Math.round(valor)),
        svg('text', { x: 100, y: 126, class: 'unidad' }, 'psi'),
        svg('text', { x: 100, y: 162, class: 'estado', fill: tono }, estado.texto),
        svg('text', { x: 44, y: 175, class: 'eje' }, 0),
        svg('text', { x: 156, y: 175, class: 'eje' }, tope));
    const caja = elemento('div', '', 'reloj');
    const titulo = elemento('b', nombre);
    titulo.style.setProperty('--c', color);
    caja.append(titulo, s);
    return caja;
}

// Velas: el cuerpo verde es el rango normal y la marca es la lectura
function velas(datos, tope, unidad) {
    const ancho = datos.length * 105 + 40;
    const y = v => 200 - (Math.max(0, Math.min(tope, v)) / tope) * 170;
    const s = svg('svg', { viewBox: `0 0 ${ancho} 250`, role: 'img', 'aria-label': `Lecturas en ${unidad} frente al rango normal` });
    [0, tope / 2, tope].forEach(v => s.append(
        svg('line', { x1: 34, x2: ancho, y1: y(v), y2: y(v), stroke: '#cbd5e1', 'stroke-width': 1 }),
        svg('text', { x: 18, y: y(v) + 4, class: 'eje' }, v)));
    datos.forEach((d, i) => {
        const x = 90 + i * 105;
        const estado = estadoDe(d.valor, d.min, d.max);
        const vela = svg('g');
        vela.append(
            svg('title', {}, `${d.nombre}: ${d.valor} ${unidad}. Normal ${d.min} a ${d.max}`),
            svg('line', { x1: x, x2: x, y1: y(tope), y2: y(0), stroke: d.color, 'stroke-width': 2, opacity: .45 }),
            svg('rect', { x: x - 13, width: 26, y: y(d.max), height: y(d.min) - y(d.max), rx: 6, fill: '#a7f3d0', stroke: '#10b981' }),
            svg('rect', { x: x - 22, width: 44, y: y(d.valor) - 2.5, height: 5, rx: 2.5, fill: '#0b1220' }),
            svg('text', { x, y: 219, class: 'nombre' }, d.nombre),
            svg('text', { x, y: 234, class: 'estado', fill: estado.color }, `${d.valor} ${unidad}`),
            svg('text', { x, y: 248, class: 'estado', fill: estado.color }, estado.texto));
        s.append(vela);
    });
    return s;
}

function graficaHistorial(historial) {
    const ultimos = historial.slice(0, 12).reverse();
    if (!ultimos.length) {
        $('grafica').replaceChildren(elemento('p', 'Aún no hay diagnósticos.', 'sub'));
        return;
    }
    const tope = Math.ceil(Math.max(...ultimos.map(d => Number(d.presion_alta)), 100) / 100) * 100;
    const y = v => 170 - (v / tope) * 150;
    const s = svg('svg', { viewBox: '0 0 900 195', role: 'img', 'aria-label': 'Presión de alta y de baja de los últimos diagnósticos' });
    [0, tope / 2, tope].forEach(v => s.append(
        svg('line', { x1: 40, x2: 900, y1: y(v), y2: y(v), stroke: '#e2e8f0' }),
        svg('text', { x: 20, y: y(v) + 4, class: 'eje' }, v)));
    ultimos.forEach((d, i) => {
        const x = 55 + i * 70;
        [[d.presion_alta, '#e5484d', 'Alta', 0], [d.presion_baja, '#2f6fe4', 'Baja', 24]].forEach(([v, color, n, dx]) => {
            const barra = svg('rect', { x: x + dx, width: 22, y: y(Number(v)), height: 170 - y(Number(v)), rx: 4, fill: color });
            barra.append(svg('title', {}, `${n}: ${Number(v)} psi · ${bonito(d.diagnostico)}`));
            s.append(barra);
        });
        s.append(svg('text', { x: x + 23, y: 188, class: 'eje' }, d.placa || `#${d.id}`));
    });
    $('grafica').replaceChildren(s);
}

function mostrar(r, l) {
    $('vacio').hidden = true;
    $('resultado').hidden = false;
    $('banner').className = `banner u-${r.urgencia}`;
    $('diag').textContent = bonito(r.diagnostico);
    $('urgencia').textContent = `Urgencia ${r.urgencia} · respondido en ${r.milisegundos} ms`;
    $('recomendacion').textContent = r.recomendacion;

    const amb = Number(l.temp_ambiente);
    const alta = { nombre: 'Alta', valor: Number(l.presion_alta), min: Math.round(5 * amb + 30), max: Math.round(8 * amb + 20), color: '#e5484d' };
    const baja = { nombre: 'Baja', valor: Number(l.presion_baja), min: 35, max: 55, color: '#2f6fe4' };
    const evap = { nombre: 'Evaporador', valor: Number(l.temp_evaporador), min: 0, max: 8, color: '#0891b2' };
    $('velasPsi').replaceChildren(velas([alta, baja], Math.ceil(Math.max(alta.valor, alta.max) / 100) * 100, 'psi'));
    $('velasTemp').replaceChildren(velas([evap], 40, '°C'));
    $('relacion').textContent = r.relacion_compresion;

    const titulos = { 1: 'Nivel 1 · Hechos observados', 2: 'Nivel 2 · Deducciones', 3: 'Nivel 3 · Diagnóstico' };
    $('traza').replaceChildren(...[1, 2, 3].flatMap(nivel => {
        const reglas = r.traza.filter(t => t.nivel === nivel);
        if (!reglas.length) return [];
        const bloque = elemento('div', '', 'nivel');
        bloque.append(elemento('h3', titulos[nivel]), ...reglas.map(t => {
            const fila = elemento('p', '');
            fila.append(elemento('code', t.regla),
                elemento('span', nivel === 3 ? bonito(t.concluye) : t.texto));
            return fila;
        }));
        return [bloque];
    }));

    const a = r.aprendizaje;
    $('casos').textContent = bonito(a.diagnostico);
    $('confianza').textContent = `${a.confianza} %`;
    $('barraConf').style.width = `${a.confianza}%`;
    $('kMemoria').textContent = a.casos_en_memoria;
    $('segunda').textContent =
        (r.coinciden ? 'Coincide con las reglas.' : `No coincide con las reglas (${bonito(r.diag_reglas)}): verifica antes de intervenir.`) +
        ({ casos: ' Resultado tomado de casos parecidos.', experiencia: ' Resultado corregido por la experiencia del taller.' }[r.fuente] || '') +
        ` ${a.casos_confirmados} casos confirmados en memoria.`;

    $('real').value = r.diagnostico;
    $('nota').value = '';
    $('msgConfirma').textContent = r.id ? '' : 'No se pudo guardar en la base de datos.';
    $('confirmar').disabled = $('enviar').disabled = !r.id;
    $('chat').replaceChildren();
}

$('confirmar').addEventListener('click', async () => {
    try {
        await api(`/${actual.id}/confirmar`, {
            method: 'PATCH',
            body: JSON.stringify({ diagnostico_real: $('real').value, nota: $('nota').value }),
        });
        $('msgConfirma').textContent = actual.simulado
            ? 'Guardado en el historial. Las lecturas simuladas no entrenan el sistema.'
            : 'Guardado. Este caso ya hace parte de la memoria del sistema.';
        cargarHistorial();
    } catch (err) {
        $('msgConfirma').textContent = err.message;
    }
});

async function preguntar() {
    const pregunta = $('pregunta').value.trim();
    if (!pregunta || !actual?.id || $('enviar').disabled) return;
    $('chat').append(elemento('p', pregunta, 'yo'));
    $('pregunta').value = '';
    $('enviar').disabled = true;
    try {
        const r = await api(`/${actual.id}/consulta`, { method: 'POST', body: JSON.stringify({ pregunta }) });
        $('chat').append(elemento('p', r.respuesta));
    } catch (err) {
        $('chat').append(elemento('p', err.message, 'error'));
    } finally {
        $('enviar').disabled = false;
        $('chat').scrollTop = $('chat').scrollHeight;
    }
}
$('enviar').addEventListener('click', preguntar);
document.querySelectorAll('#sugeridas button').forEach(b => b.addEventListener('click', () => {
    $('pregunta').value = b.textContent;
    preguntar();
}));
$('pregunta').addEventListener('keydown', e => { if (e.key === 'Enter') preguntar(); });

async function cargarHistorial() {
    try {
        const { historial, metricas, clases } = await api();
        if (!$('real').options.length)
            $('real').replaceChildren(...clases.map(c => new Option(bonito(c), c)));

        const acierto = metricas.confirmados
            ? `${Math.round(100 * metricas.acertados / metricas.confirmados)} %` : 'sin datos';
        $('metricas').textContent =
            `${metricas.total} diagnósticos · ${metricas.confirmados} confirmados · acierto en confirmados: ${acierto}`;

        $('kTotal').textContent = metricas.total;
        $('kConf').textContent = metricas.confirmados;
        $('kAcierto').textContent = metricas.confirmados ? acierto : '—';
        // 120 casos simulados de base más los confirmados de lecturas no simuladas
        $('kMemoria').textContent = 120 + (metricas.aprendidos ?? metricas.confirmados);

        graficaHistorial(historial);
        $('historial').replaceChildren(...historial.map(d => {
            const tr = document.createElement('tr');
            [new Date(d.fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }),
            d.placa || '—',
            `${Number(d.presion_alta)}/${Number(d.presion_baja)}`,
            `${Number(d.temp_evaporador)}/${Number(d.temp_ambiente)}`,
            bonito(d.diagnostico),
            bonito(d.confirmado)].forEach((v, i) => {
                const td = elemento('td', '');
                td.append(i === 4 ? elemento('span', v, `chip u-${d.urgencia}`) : v);
                tr.append(td);
            });
            return tr;
        }));
    } catch (err) {
        $('metricas').textContent = err.message;
    }
}

// Lista de fallas disponible aunque el historial no cargue
$('real').replaceChildren(...['NORMAL', 'SIN_CARGA', 'CARGA_BAJA', 'SOBRECARGA', 'CONDENSACION_DEFICIENTE',
    'COMPRESOR_DEFICIENTE', 'RESTRICCION', 'VALVULA_EXPANSION_ABIERTA'].map(c => new Option(bonito(c), c)));
cargarHistorial();
$('hoy').textContent = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });

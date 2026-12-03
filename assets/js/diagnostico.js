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
    form.requestSubmit();
}));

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
    try {
        actual = await api('', { method: 'POST', body: JSON.stringify(lectura) });
        mostrar(actual, lectura);
        cargarHistorial();
    } catch (err) {
        $('error').textContent = err.message;
    } finally {
        boton.disabled = false;
        boton.textContent = 'Diagnosticar';
    }
});

function medidor(nombre, valor, unidad, min, max, tope) {
    const pct = v => Math.max(0, Math.min(100, (v / tope) * 100));
    const estado = valor < min ? 'Bajo' : valor > max ? 'Alto' : 'Normal';
    const caja = elemento('div', '', 'medidor');
    const cab = elemento('div', '', 'fila entre');
    cab.append(elemento('span', nombre), elemento('b', `${valor} ${unidad} · ${estado}`, estado === 'Normal' ? 'ok' : 'mal'));
    const pista = elemento('div', '', 'pista');
    const zona = elemento('div', '', 'zona');
    zona.style.left = `${pct(min)}%`;
    zona.style.width = `${pct(max) - pct(min)}%`;
    const marca = elemento('div', '', 'marca-valor');
    marca.style.left = `${pct(valor)}%`;
    pista.append(zona, marca);
    caja.append(cab, pista, elemento('small', `Esperado: ${min} a ${max} ${unidad}`, 'sub'));
    return caja;
}

function mostrar(r, l) {
    $('vacio').hidden = true;
    $('resultado').hidden = false;
    $('banner').className = `banner u-${r.urgencia}`;
    $('diag').textContent = bonito(r.diagnostico);
    $('urgencia').textContent = `Urgencia ${r.urgencia} · respondido en ${r.milisegundos} ms`;
    $('recomendacion').textContent = r.recomendacion;

    const amb = Number(l.temp_ambiente);
    $('medidores').replaceChildren(
        medidor('Presión de alta', Number(l.presion_alta), 'psi', Math.round(5 * amb + 30), Math.round(8 * amb + 20), 500),
        medidor('Presión de baja', Number(l.presion_baja), 'psi', 35, 55, 120),
        medidor('Evaporador', Number(l.temp_evaporador), '°C', 0, 8, 40));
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
        $('msgConfirma').textContent = 'Guardado. Este caso ya hace parte de la memoria del sistema.';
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
        // 120 casos simulados de base más los confirmados por técnicos
        $('kMemoria').textContent = 120 + metricas.confirmados;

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

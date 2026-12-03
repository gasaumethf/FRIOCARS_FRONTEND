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

$('ejemplo').addEventListener('change', e => {
    if (!e.target.value) return;
    const v = e.target.value.split(',');
    ponerLectura(Object.fromEntries(CAMPOS.map((c, i) => [c, v[i]])));
});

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
    boton.disabled = true;
    $('error').textContent = '';
    $('resultado').hidden = true;
    try {
        actual = await api('', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
        mostrar(actual);
        cargarHistorial();
    } catch (err) {
        $('error').textContent = err.message;
    } finally {
        boton.disabled = false;
    }
});

function mostrar(r) {
    $('resultado').hidden = false;
    $('diag').textContent = bonito(r.diagnostico);
    $('urgencia').textContent = `Urgencia ${r.urgencia}`;
    $('urgencia').className = `chip u-${r.urgencia}`;
    $('recomendacion').textContent = r.recomendacion;

    const a = r.aprendizaje;
    $('segunda').textContent =
        `Casos parecidos: ${bonito(a.diagnostico)} (${a.confianza} % de los votos) · ` +
        `${a.casos_en_memoria} casos en memoria, ${a.casos_confirmados} confirmados · ` +
        (r.coinciden ? 'coincide con las reglas' : `NO coincide con las reglas (${bonito(r.diag_reglas)}): verifica antes de intervenir`) +
        ({ casos: ' · resultado tomado de casos parecidos', experiencia: ' · resultado corregido por la experiencia del taller' }[r.fuente] || '') +
        ` · relación de compresión ${r.relacion_compresion} · ${r.milisegundos} ms`;

    $('traza').replaceChildren(...r.traza.map(t =>
        elemento('li', `${t.regla} (nivel ${t.nivel}): ${t.texto} → ${bonito(t.concluye)}`)));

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

        $('historial').replaceChildren(...historial.map(d => {
            const tr = document.createElement('tr');
            [new Date(d.fecha).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }),
            d.placa || '—',
            `${Number(d.presion_alta)}/${Number(d.presion_baja)}`,
            `${Number(d.temp_evaporador)}/${Number(d.temp_ambiente)}`,
            bonito(d.diagnostico),
            bonito(d.confirmado)].forEach(v => tr.append(elemento('td', v)));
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

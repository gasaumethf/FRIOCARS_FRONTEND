// ══════════════════════════════════════════════════════
//  FRÍO CARS — monitor.js : lecturas en vivo y circuito
// ══════════════════════════════════════════════════════
const API_SENSOR = 'https://friocars-backend.onrender.com/api/sensores/ultima';
const ESCENARIOS = {
    normal: [165, 40, 5.1, 24], carga_baja: [120, 25, 14, 30], sin_carga: [10, 6, 29, 30],
    restriccion: [220, 6, 19, 32], compresor: [120, 80, 18, 30], sobrecarga: [370, 70, 13, 33],
};
let fuente = 'SIMULADO';
let enVivo = null;
const serie = [];

const ruido = (v, margen) => Math.max(0, Math.round((v + (Math.random() - 0.5) * margen) * 10) / 10);

async function leerFuente() {
    if (fuente === 'SIMULADO') {
        const [a, b, e, t] = ESCENARIOS[$('escenario').value];
        return { conectado: true, lectura: { presion_alta: ruido(a, 6), presion_baja: Math.min(ruido(b, 2), ruido(a, 1)), temp_evaporador: ruido(e, 0.6), temp_ambiente: ruido(t, 0.4) } };
    }
    const r = await fetch(API_SENSOR, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
    if (!r.ok) throw new Error();
    return r.json();
}

function estadoSenal(texto, clase) {
    $('senal').textContent = texto;
    $('senal').className = `senal ${clase}`;
}

function pintarSerie() {
    const tope = Math.ceil(Math.max(100, ...serie.map(l => l.presion_alta)) / 100) * 100;
    const y = v => 112 - (v / tope) * 100;
    const x = i => 34 + i * (360 / Math.max(12, serie.length - 1));
    const s = svg('svg', { viewBox: '0 0 400 120', role: 'img', 'aria-label': 'Presiones en vivo en psi' });
    [0, tope / 2, tope].forEach(v => s.append(
        svg('line', { x1: 34, x2: 394, y1: y(v), y2: y(v), stroke: '#1f2b45' }),
        svg('text', { x: 15, y: y(v) + 3, class: 'eje' }, v)));
    [['presion_alta', '#ff7a7a'], ['presion_baja', '#5b9dff']].forEach(([campo, color]) => {
        const puntos = serie.map((l, i) => `${x(i)},${y(l[campo])}`).join(' ');
        s.append(
            svg('polygon', { points: `${x(0)},${y(0)} ${puntos} ${x(serie.length - 1)},${y(0)}`, fill: color, opacity: .12 }),
            svg('polyline', { points: puntos, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    });
    $('serie').replaceChildren(s);
}

async function actualizar() {
    const pedida = fuente;
    try {
        const d = await leerFuente();
        if (pedida !== fuente) return;
        if (!d.conectado) {
            enVivo = null;
            estadoSenal(d.lectura ? `Sensor sin señal hace ${d.segundos} s` : 'Esperando el módulo de sensores…', 'mal');
        } else {
            enVivo = d.lectura;
            estadoSenal(fuente === 'SIMULADO' ? 'DATOS SIMULADOS' : 'Sensor conectado', fuente === 'SIMULADO' ? 'sim' : 'ok');
            const l = enVivo;
            const amb = l.temp_ambiente;
            $('vivoRelojes').replaceChildren(
                manometro('Lado de alta', l.presion_alta, Math.round(5 * amb + 30), Math.round(8 * amb + 20), 500, '#ff7a7a'),
                manometro('Lado de baja', l.presion_baja, 35, 55, 150, '#5b9dff'));
            $('vivoEvap').textContent = `${l.temp_evaporador} °C`;
            $('vivoAmb').textContent = `${l.temp_ambiente} °C`;
            $('estEvap').textContent = l.temp_evaporador > 8 ? 'Enfría poco' : 'Normal';
            $('estEvap').className = l.temp_evaporador > 8 ? 'alerta' : 'bien';
            serie.push(l);
            if (serie.length > 60) serie.shift();
            pintarSerie();
        }
    } catch {
        enVivo = null;
        estadoSenal('No se pudo consultar el sensor', 'mal');
    }
    $('usar').disabled = !enVivo;
    publicar();
}

// Comparte la lectura con la vista 3D
function publicar() {
    window.lecturaActual = enVivo;
    window.dispatchEvent(new Event('lectura'));
}

document.querySelectorAll('[data-fuente]').forEach(b => b.addEventListener('click', () => {
    fuente = b.dataset.fuente;
    enVivo = null;
    serie.length = 0;
    $('serie').replaceChildren();
    $('vivoRelojes').replaceChildren();
    $('vivoEvap').textContent = $('vivoAmb').textContent = '—';
    $('estEvap').textContent = '';
    $('usar').disabled = true;
    $('escenario').hidden = fuente !== 'SIMULADO';
    document.querySelectorAll('[data-fuente]').forEach(x => x.classList.toggle('activa', x === b));
    actualizar();
}));
$('escenario').addEventListener('change', () => { serie.length = 0; actualizar(); });

$('usar').addEventListener('click', () => {
    if (!enVivo) return;
    ponerLectura(enVivo);
    form.dataset.origen = fuente;
    form.requestSubmit();
});

// Muestra en la vista 3D la falla supuesta
function marcarCircuito(diagnostico) {
    window.sistema3d?.mostrar(diagnostico);
}

actualizar();
setInterval(() => { if (!document.hidden) actualizar(); }, 2000);

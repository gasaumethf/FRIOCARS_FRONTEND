// ══════════════════════════════════════════════════════
//  FRÍO CARS — sistema3d.js
//  Circuito de A/C en 3D que representa la falla supuesta
// ══════════════════════════════════════════════════════
import * as THREE from '../vendor/three.module.min.js';

// flujo: velocidad; cantidad: refrigerante visible; partes: piezas sospechosas
const SUPUESTOS = {
    NINGUNO: { titulo: 'Sin diagnóstico todavía', texto: 'Diagnostica una lectura para ver aquí lo que el sistema supone que está pasando.', revisar: '', flujo: 1, cantidad: 90, partes: [] },
    NORMAL: { titulo: 'Funcionamiento normal', texto: 'El refrigerante circula de forma continua: sale caliente del compresor, se condensa, se expande y enfría el habitáculo.', revisar: 'Mantenimiento preventivo.', flujo: 1, cantidad: 90, partes: [] },
    SIN_CARGA: { titulo: 'Sin carga de refrigerante', texto: 'Casi no hay refrigerante en el circuito, así que no se puede transportar calor.', revisar: 'Buscar la fuga, repararla, hacer vacío y cargar.', flujo: .5, cantidad: 4, partes: ['condensador', 'evaporador'], fuga: true },
    CARGA_BAJA: { titulo: 'Carga baja de refrigerante', texto: 'Circula poco refrigerante, probablemente por una fuga pequeña.', revisar: 'Uniones, mangueras y retenes. Completar la carga.', flujo: .8, cantidad: 30, partes: ['evaporador'], fuga: true },
    SOBRECARGA: { titulo: 'Sobrecarga de refrigerante', texto: 'Hay más refrigerante del necesario y la presión de alta sube.', revisar: 'Recuperar y cargar la cantidad de la etiqueta del vehículo.', flujo: .8, cantidad: 200, partes: ['condensador', 'compresor'] },
    CONDENSACION_DEFICIENTE: { titulo: 'Condensación deficiente', texto: 'El condensador no logra expulsar el calor y la presión de alta se eleva.', revisar: 'Electroventilador, aletas sucias u obstruidas.', flujo: .7, cantidad: 100, partes: ['condensador'], sinVentilador: true },
    COMPRESOR_DEFICIENTE: { titulo: 'Compresor deficiente', texto: 'El compresor no genera la diferencia de presión y el flujo es muy débil.', revisar: 'Embrague, correa y válvulas del compresor.', flujo: .2, cantidad: 90, partes: ['compresor'] },
    RESTRICCION: { titulo: 'Restricción en el circuito', texto: 'El paso está obstruido: el refrigerante se acumula antes del filtro y llega muy poco al evaporador.', revisar: 'Filtro secador y válvula de expansión.', flujo: .7, cantidad: 110, partes: ['filtro', 'valvula'], tapon: true },
    VALVULA_EXPANSION_ABIERTA: { titulo: 'Válvula de expansión muy abierta', texto: 'Pasa demasiado refrigerante al evaporador y sube la presión de baja.', revisar: 'Válvula de expansión y su bulbo sensor.', flujo: 1.7, cantidad: 140, partes: ['valvula', 'evaporador'] },
};

const caja = document.getElementById('lienzo3d');
const $3 = id => document.getElementById(id);
let estado = SUPUESTOS.NINGUNO;
let diagnosticado = null;

function ficha(clave) {
    estado = SUPUESTOS[clave] || SUPUESTOS.NINGUNO;
    $3('supTitulo').textContent = estado.titulo;
    $3('supTexto').textContent = estado.texto;
    $3('supRevisar').textContent = estado.revisar ? `Revisar: ${estado.revisar}` : '';
    $3('supOrigen').textContent = clave === diagnosticado ? 'Supuesto del diagnóstico' : 'Vista de ejemplo';
    $3('supuesto').className = `supuesto ${estado.partes.length ? 'con-falla' : clave === 'NORMAL' ? 'sin-falla' : ''}`;
}

window.sistema3d = {
    mostrar(diagnostico) {
        diagnosticado = SUPUESTOS[diagnostico] ? diagnostico : 'NINGUNO';
        $3('explorar').value = diagnosticado;
        ficha(diagnosticado);
        $3('vista3d').scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
};
$3('explorar').addEventListener('change', e => ficha(e.target.value));

function iniciar() {
    const render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    caja.append(render.domElement);

    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(40, 1, .1, 100);
    const mundo = new THREE.Group();
    escena.add(mundo);
    escena.add(new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 1.8));
    const sol = new THREE.DirectionalLight(0xffffff, 2);
    sol.position.set(4, 9, 6);
    escena.add(sol);
    const rejilla = new THREE.GridHelper(16, 16, 0x1e3a8a, 0x172554);
    rejilla.position.y = -1.05;
    mundo.add(rejilla);

    const material = color => new THREE.MeshStandardMaterial({ color, metalness: .55, roughness: .4 });
    const malla = (geo, mat, x = 0, y = 0, z = 0, padre = mundo) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        padre.add(m);
        return m;
    };

    // Recorrido del refrigerante: compresor → condensador → filtro → válvula → evaporador
    const esquinas = [[-4.5, 0], [-4.5, -2.2], [4.5, -2.2], [4.5, 2.2], [-4.5, 2.2], [-4.5, 0]]
        .map(([x, z]) => new THREE.Vector3(x, 0, z));
    const ruta = new THREE.CurvePath();
    for (let i = 1; i < esquinas.length; i++) ruta.add(new THREE.LineCurve3(esquinas[i - 1], esquinas[i]));
    const largo = ruta.getLength();
    const uFiltro = 8.7 / largo, uValvula = 13.4 / largo, uEvap = 20.1 / largo, uCond = 5.2 / largo;
    const colorEn = u => u < uCond ? 0xef4444 : u < uValvula ? 0xf59e0b : u < uEvap ? 0x22d3ee : 0x3b82f6;

    // Tubería translúcida por tramos
    [[0, uCond], [uCond, uValvula], [uValvula, uEvap], [uEvap, 1]].forEach(([a, b]) => {
        const puntos = Array.from({ length: 81 }, (_, i) => ruta.getPointAt(a + (b - a) * i / 80));
        const curva = new THREE.CatmullRomCurve3(puntos, false, 'catmullrom', 0);
        const mat = new THREE.MeshStandardMaterial({ color: colorEn((a + b) / 2), transparent: true, opacity: .28, depthWrite: false });
        malla(new THREE.TubeGeometry(curva, 200, .17, 10), mat);
    });

    // ── Piezas ───────────────────────────────────────────
    const piezas = {};
    const pieza = (nombre, titulo, x, z) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        mundo.add(g);
        const mat = material(0x94a3b8);
        const etiqueta = document.createElement('span');
        etiqueta.className = 'rotulo';
        etiqueta.textContent = titulo;
        caja.append(etiqueta);
        piezas[nombre] = { g, mat, etiqueta };
        return piezas[nombre];
    };

    const comp = pieza('compresor', 'Compresor', -4.5, 0);
    malla(new THREE.CylinderGeometry(.65, .65, 1.4, 32), comp.mat, 0, 0, 0, comp.g).rotation.x = Math.PI / 2;
    const polea = new THREE.Group();
    polea.position.z = .85;
    comp.g.add(polea);
    malla(new THREE.TorusGeometry(.5, .11, 12, 32), material(0x334155), 0, 0, 0, polea);
    [0, Math.PI / 2].forEach(a => { malla(new THREE.BoxGeometry(.95, .1, .08), material(0xcbd5e1), 0, 0, 0, polea).rotation.z = a; });

    // Condensador y evaporador: panal de aletas con ventilador
    const intercambiador = (p, ancho) => {
        malla(new THREE.BoxGeometry(ancho, .12, .5), p.mat, 0, .8, 0, p.g);
        malla(new THREE.BoxGeometry(ancho, .12, .5), p.mat, 0, -.8, 0, p.g);
        for (let i = 0; i <= 16; i++) malla(new THREE.BoxGeometry(.05, 1.5, .4), p.mat, -ancho / 2 + i * ancho / 16, 0, 0, p.g);
        const aspas = new THREE.Group();
        aspas.position.z = -.45;
        p.g.add(aspas);
        for (let i = 0; i < 5; i++) {
            const giro = new THREE.Group();
            giro.rotation.z = i * Math.PI * 2 / 5;
            aspas.add(giro);
            malla(new THREE.BoxGeometry(.24, .62, .05), material(0x475569), 0, .36, 0, giro).rotation.y = .4;
        }
        malla(new THREE.CylinderGeometry(.14, .14, .2, 16), material(0x1e293b), 0, 0, 0, aspas).rotation.x = Math.PI / 2;
        return aspas;
    };
    const ventCond = intercambiador(pieza('condensador', 'Condensador', -1.5, -2.2), 2.4);
    const ventEvap = intercambiador(pieza('evaporador', 'Evaporador', 0, 2.2), 2.4);

    const filtro = pieza('filtro', 'Filtro secador', 2, -2.2);
    malla(new THREE.CapsuleGeometry(.38, .8, 8, 24), filtro.mat, 0, 0, 0, filtro.g);

    const valv = pieza('valvula', 'Válvula de expansión', 4.5, 0);
    malla(new THREE.ConeGeometry(.45, .6, 24), valv.mat, 0, 0, -.3, valv.g).rotation.x = Math.PI / 2;
    malla(new THREE.ConeGeometry(.45, .6, 24), valv.mat, 0, 0, .3, valv.g).rotation.x = -Math.PI / 2;
    malla(new THREE.CylinderGeometry(.1, .1, .6, 12), valv.mat, 0, .4, 0, valv.g);
    malla(new THREE.SphereGeometry(.22, 20, 16), valv.mat, 0, .75, 0, valv.g);

    // ── Refrigerante y fuga ──────────────────────────────
    const esfera = new THREE.SphereGeometry(.11, 10, 8);
    const gotas = Array.from({ length: 200 }, () => malla(esfera, new THREE.MeshBasicMaterial()));
    const fuga = Array.from({ length: 24 }, () => malla(esfera, new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true })));
    let avance = 0;

    // Girar arrastrando
    let giro = -.15, arrastre = null;
    caja.addEventListener('pointerdown', e => { arrastre = e.clientX; caja.setPointerCapture(e.pointerId); });
    caja.addEventListener('pointermove', e => { if (arrastre !== null) { giro += (e.clientX - arrastre) * .008; arrastre = e.clientX; } });
    ['pointerup', 'pointercancel'].forEach(n => caja.addEventListener(n, () => { arrastre = null; }));

    const ajustar = () => {
        const w = caja.clientWidth, h = caja.clientHeight;
        if (!w || !h) return;
        render.setSize(w, h);
        camara.aspect = w / h;
        // En pantallas angostas la cámara se aleja para que quepa todo el circuito
        const d = Math.max(1, 1.55 / camara.aspect);
        camara.position.set(0, 7.2 * d, 10 * d);
        camara.lookAt(0, -.3, 0);
        camara.updateProjectionMatrix();
    };
    new ResizeObserver(ajustar).observe(caja);

    const reloj = new THREE.Clock();
    const punto = new THREE.Vector3();
    render.setAnimationLoop(() => {
        const dt = Math.min(reloj.getDelta(), .05);
        const t = reloj.elapsedTime;
        avance += dt * .08 * estado.flujo;
        mundo.rotation.y = giro + Math.sin(t * .25) * .12;

        gotas.forEach((m, i) => {
            m.visible = i < estado.cantidad;
            if (!m.visible) return;
            let u = (i / estado.cantidad + avance) % 1;
            // Restricción: tres de cada cuatro gotas se quedan represadas antes del filtro
            if (estado.tapon && i % 4) u = uFiltro - .015 - ((i * .618) % 1) * .12 + Math.sin(t * 6 + i) * .003;
            ruta.getPointAt(u, m.position);
            m.position.y += Math.sin(i * 7.3) * .07;
            m.material.color.setHex(colorEn(u));
        });
        fuga.forEach((m, i) => {
            m.visible = !!estado.fuga;
            const f = (t * .7 + i / fuga.length) % 1;
            m.position.set(1.7 + Math.sin(i * 3) * f * .6, f * 1.8, 2.2 + Math.cos(i * 5) * f * .6);
            m.scale.setScalar(1 - f * .7);
            m.material.opacity = 1 - f;
        });

        polea.rotation.z -= dt * 9 * (estado.partes.includes('compresor') ? estado.flujo : 1);
        ventCond.rotation.z -= estado.sinVentilador ? 0 : dt * 8;
        ventEvap.rotation.z -= dt * 8;

        const pulso = .35 + Math.sin(t * 5) * .3;
        Object.entries(piezas).forEach(([nombre, p]) => {
            const mala = estado.partes.includes(nombre);
            const sana = estado === SUPUESTOS.NORMAL;
            p.mat.emissive.setHex(mala ? 0xdc2626 : sana ? 0x16a34a : 0x000000);
            p.mat.emissiveIntensity = mala ? pulso + .2 : .35;
            punto.set(0, 1.35, 0);
            p.g.localToWorld(punto).project(camara);
            p.etiqueta.style.left = `${(punto.x + 1) / 2 * caja.clientWidth}px`;
            p.etiqueta.style.top = `${(1 - punto.y) / 2 * caja.clientHeight}px`;
            p.etiqueta.classList.toggle('mala', mala);
        });
        render.render(escena, camara);
    });
}

ficha('NINGUNO');
try { iniciar(); } catch { caja.textContent = 'Este navegador no puede mostrar la vista 3D.'; }

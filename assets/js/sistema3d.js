// ══════════════════════════════════════════════════════
//  FRÍO CARS — sistema3d.js
//  Circuito de A/C en 3D que representa la falla supuesta
// ══════════════════════════════════════════════════════
import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

// flujo: velocidad; cantidad: refrigerante visible; partes: piezas sospechosas
const SUPUESTOS = {
    NINGUNO: { titulo: 'Sin diagnóstico todavía', texto: 'Diagnostica una lectura para ver aquí lo que el sistema supone que está pasando.', revisar: '', flujo: 1, cantidad: 110, partes: [] },
    NORMAL: { titulo: 'Funcionamiento normal', texto: 'El refrigerante sale caliente del compresor, se condensa, se expande y enfría el habitáculo.', revisar: 'Mantenimiento preventivo.', flujo: 1, cantidad: 110, partes: [] },
    SIN_CARGA: { titulo: 'Sin carga de refrigerante', texto: 'Casi no hay refrigerante en el circuito, así que no se puede transportar calor.', revisar: 'Buscar la fuga, repararla, hacer vacío y cargar.', flujo: .5, cantidad: 5, partes: ['condensador', 'evaporador'], fuga: true },
    CARGA_BAJA: { titulo: 'Carga baja de refrigerante', texto: 'Circula poco refrigerante, probablemente por una fuga pequeña.', revisar: 'Uniones, mangueras y retenes. Completar la carga.', flujo: .8, cantidad: 36, partes: ['evaporador'], fuga: true },
    SOBRECARGA: { titulo: 'Sobrecarga de refrigerante', texto: 'Hay más refrigerante del necesario y la presión de alta sube.', revisar: 'Recuperar y cargar la cantidad de la etiqueta del vehículo.', flujo: .8, cantidad: 240, partes: ['condensador', 'compresor'] },
    CONDENSACION_DEFICIENTE: { titulo: 'Condensación deficiente', texto: 'El condensador no logra expulsar el calor y la presión de alta se eleva.', revisar: 'Electroventilador y aletas sucias u obstruidas.', flujo: .7, cantidad: 120, partes: ['condensador'], sinVentilador: true },
    COMPRESOR_DEFICIENTE: { titulo: 'Compresor deficiente', texto: 'El compresor no genera diferencia de presión y el flujo es muy débil.', revisar: 'Embrague, correa y válvulas del compresor.', flujo: .2, cantidad: 110, partes: ['compresor'] },
    RESTRICCION: { titulo: 'Restricción en el circuito', texto: 'El paso está obstruido: el refrigerante se acumula antes del filtro y llega muy poco al evaporador.', revisar: 'Filtro secador y válvula de expansión.', flujo: .7, cantidad: 140, partes: ['filtro', 'valvula'], tapon: true },
    VALVULA_EXPANSION_ABIERTA: { titulo: 'Válvula de expansión muy abierta', texto: 'Pasa demasiado refrigerante al evaporador y sube la presión de baja.', revisar: 'Válvula de expansión y su bulbo sensor.', flujo: 1.8, cantidad: 170, partes: ['valvula', 'evaporador'] },
};

const caja = document.getElementById('lienzo3d');
const $3 = id => document.getElementById(id);
let estado = SUPUESTOS.NINGUNO;
let diagnosticado = null;
let enfocar = () => {};

function ficha(clave) {
    estado = SUPUESTOS[clave] || SUPUESTOS.NINGUNO;
    $3('supTitulo').textContent = estado.titulo;
    $3('supTexto').textContent = estado.texto;
    $3('supRevisar').textContent = estado.revisar ? `Revisar: ${estado.revisar}` : '';
    $3('supOrigen').textContent = clave === diagnosticado ? 'Supuesto del diagnóstico' : 'Vista de ejemplo';
    $3('supuesto').className = `supuesto ${estado.partes.length ? 'con-falla' : clave === 'NORMAL' ? 'sin-falla' : ''}`;
    enfocar();
}

window.sistema3d = {
    mostrar(diagnostico) {
        diagnosticado = SUPUESTOS[diagnostico] ? diagnostico : 'NINGUNO';
        $3('explorar').value = diagnosticado;
        ficha(diagnosticado);
        $3('consola').scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
};
$3('explorar').addEventListener('change', e => ficha(e.target.value));

function iniciar() {
    const render = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    render.toneMapping = THREE.ACESFilmicToneMapping;
    render.toneMappingExposure = 1.05;
    render.shadowMap.enabled = true;
    render.shadowMap.type = THREE.PCFSoftShadowMap;
    caja.append(render.domElement);

    const escena = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(render);
    escena.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    escena.environmentIntensity = .55;
    const camara = new THREE.PerspectiveCamera(34, 1, .1, 100);

    const sol = new THREE.DirectionalLight(0xffffff, 2.2);
    sol.position.set(4, 9, 5);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6 });
    sol.shadow.radius = 5;
    escena.add(sol);
    const contra = new THREE.DirectionalLight(0x4f8dff, 1.4);
    contra.position.set(-6, 3, -6);
    escena.add(contra);

    // ── Materiales ───────────────────────────────────────
    const metal = (color, roughness = .35, metalness = .9) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const aluminio = () => metal(0xc3ccd8, .32);
    const acero = () => metal(0x7c8797, .42);
    const negro = () => metal(0x1a2030, .55, .5);
    const cobre = () => metal(0xc7804a, .28);
    const laton = () => metal(0xc9a45a, .3);

    const malla = (geo, mat, x = 0, y = 0, z = 0, padre = escena) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = m.receiveShadow = true;
        padre.add(m);
        return m;
    };
    const cilindro = (r, largo, mat, x, y, z, padre, eje = 'y', lados = 48) => {
        const m = malla(new THREE.CylinderGeometry(r, r, largo, lados), mat, x, y, z, padre);
        if (eje === 'x') m.rotation.z = Math.PI / 2;
        if (eje === 'z') m.rotation.x = Math.PI / 2;
        return m;
    };
    const bloque = (w, h, d, r, mat, x, y, z, padre) => malla(new RoundedBoxGeometry(w, h, d, 4, r), mat, x, y, z, padre);

    // Plataforma
    const SUELO = -1.12;
    const base = cilindro(6.6, .16, metal(0x121b31, .65, .4), 0, SUELO - .09, 0, escena, 'y', 96);
    base.scale.z = .66;
    base.castShadow = false;
    const aro = malla(new THREE.TorusGeometry(6.6, .018, 8, 160), new THREE.MeshBasicMaterial({ color: 0x2c63c9 }), 0, SUELO, 0);
    aro.rotation.x = Math.PI / 2;
    aro.scale.y = .66;

    // ── Tubería con codos redondeados ────────────────────
    const V = (x, z) => new THREE.Vector3(x, 0, z);
    const R = .55, X = 4.4, Z = 2.1;
    const ruta = new THREE.CurvePath();
    const recta = (a, b) => ruta.add(new THREE.LineCurve3(a, b));
    const codo = (a, c, b) => ruta.add(new THREE.QuadraticBezierCurve3(a, c, b));
    recta(V(-X, 0), V(-X, -Z + R)); codo(V(-X, -Z + R), V(-X, -Z), V(-X + R, -Z));
    recta(V(-X + R, -Z), V(X - R, -Z)); codo(V(X - R, -Z), V(X, -Z), V(X, -Z + R));
    recta(V(X, -Z + R), V(X, Z - R)); codo(V(X, Z - R), V(X, Z), V(X - R, Z));
    recta(V(X - R, Z), V(-X + R, Z)); codo(V(-X + R, Z), V(-X, Z), V(-X, Z - R));
    recta(V(-X, Z - R), V(-X, 0));
    const largo = ruta.getLength();

    // Posición (0 a 1) del punto del recorrido más cercano a cada pieza
    const uDe = (x, z) => {
        const p = V(x, z);
        let mejor = 0, dist = Infinity;
        for (let i = 0; i < 600; i++) {
            const d = ruta.getPointAt(i / 600).distanceToSquared(p);
            if (d < dist) { dist = d; mejor = i / 600; }
        }
        return mejor;
    };
    const uCond = uDe(-1.5, -Z), uFiltro = uDe(1.8, -Z), uValvula = uDe(X, 0), uEvap = uDe(-.2, Z);
    const colorEn = u => u < uCond ? 0xff5d5d : u < uValvula ? 0xffb020 : u < uEvap ? 0x35e0f0 : 0x4f8dff;

    [[0, uCond], [uCond, uValvula], [uValvula, uEvap], [uEvap, 1]].forEach(([a, b]) => {
        const puntos = Array.from({ length: 121 }, (_, i) => ruta.getPointAt((a + (b - a) * i / 120) % 1));
        const curva = new THREE.CatmullRomCurve3(puntos, false, 'catmullrom', 0);
        const color = colorEn((a + b) / 2);
        const vidrio = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: .24, roughness: .08, metalness: .1, clearcoat: 1, depthWrite: false, emissive: color, emissiveIntensity: .12 });
        const t = malla(new THREE.TubeGeometry(curva, 240, .15, 24), vidrio);
        t.castShadow = false;
    });
    // Abrazaderas y soportes
    [.04, .13, uCond + .09, uFiltro + .08, uValvula - .07, uValvula + .07, uEvap - .13, uEvap + .13, .94].forEach(u => {
        const p = ruta.getPointAt(u % 1), t = ruta.getTangentAt(u % 1);
        const anillo = malla(new THREE.TorusGeometry(.17, .045, 12, 32), aluminio(), p.x, p.y, p.z);
        anillo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t);
        cilindro(.035, -SUELO - .2, negro(), p.x, (SUELO - .18) / 2, p.z);
    });

    // Resplandor para las piezas sospechosas
    const lienzo = document.createElement('canvas');
    lienzo.width = lienzo.height = 128;
    const c2d = lienzo.getContext('2d');
    const grad = c2d.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(.35, 'rgba(255,255,255,.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    c2d.fillStyle = grad;
    c2d.fillRect(0, 0, 128, 128);
    const brillo = new THREE.CanvasTexture(lienzo);
    const resplandor = (color, tam) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.scale.setScalar(tam);
        return s;
    };

    // ── Piezas ───────────────────────────────────────────
    const piezas = {};
    const pieza = (nombre, titulo, x, z, alto) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        escena.add(g);
        const etiqueta = document.createElement('div');
        etiqueta.className = 'rotulo';
        etiqueta.append(Object.assign(document.createElement('span'), { textContent: titulo }));
        caja.append(etiqueta);
        const halo = resplandor(0xff3b4e, 3.6);
        g.add(halo);
        const apoyo = bloque(.9, .1, .7, .04, negro(), 0, SUELO + .06, 0, g);
        piezas[nombre] = { g, etiqueta, halo, alto, apoyo, materiales: [] };
        return piezas[nombre];
    };
    // Registra el material principal de la pieza para poder encenderlo
    const propio = (p, mat) => { p.materiales.push(mat); return mat; };

    // Compresor
    const comp = pieza('compresor', 'Compresor', -X, 0, 1.15);
    const cuerpoComp = propio(comp, metal(0x8e99a8, .45));
    cilindro(.58, 1.15, cuerpoComp, 0, 0, -.12, comp.g, 'z');
    for (let i = 0; i < 5; i++) cilindro(.63, .07, cuerpoComp, 0, 0, -.55 + i * .2, comp.g, 'z');
    cilindro(.5, .16, aluminio(), 0, 0, -.78, comp.g, 'z');
    for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        cilindro(.055, .08, acero(), Math.cos(a) * .36, Math.sin(a) * .36, -.88, comp.g, 'z', 12);
    }
    cilindro(.2, .3, acero(), 0, 0, .55, comp.g, 'z');
    const polea = new THREE.Group();
    polea.position.z = .74;
    comp.g.add(polea);
    cilindro(.56, .24, negro(), 0, 0, 0, polea, 'z');
    [-.08, 0, .08].forEach(z => malla(new THREE.TorusGeometry(.57, .025, 10, 64), acero(), 0, 0, z, polea));
    cilindro(.4, .27, aluminio(), 0, 0, 0, polea, 'z');
    for (let i = 0; i < 3; i++) bloque(.68, .09, .05, .02, negro(), 0, 0, .15, polea).rotation.z = i * Math.PI / 3;
    cilindro(.11, .36, laton(), 0, 0, 0, polea, 'z', 6);
    bloque(.5, .55, .7, .05, negro(), 0, -.72, -.1, comp.g);

    // Intercambiadores: tanques, aletas, serpentín de cobre y ventilador
    const intercambiador = (p, ancho, alto, tono) => {
        const marco = propio(p, metal(tono, .4, .75));
        [alto / 2, -alto / 2].forEach(y => bloque(ancho + .1, .1, .42, .03, marco, 0, y, 0, p.g));
        [ancho / 2 + .12, -ancho / 2 - .12].forEach(x => {
            cilindro(.14, alto + .08, marco, x, 0, 0, p.g);
            [alto / 2 + .06, -alto / 2 - .06].forEach(y => cilindro(.155, .07, aluminio(), x, y, 0, p.g));
        });
        const cuantas = 70;
        const aletas = new THREE.InstancedMesh(new THREE.BoxGeometry(.012, alto - .1, .24), propio(p, metal(0x9aa7ba, .5, .8)), cuantas);
        const m = new THREE.Matrix4();
        for (let i = 0; i < cuantas; i++) aletas.setMatrixAt(i, m.makeTranslation(-ancho / 2 + .03 + i * (ancho - .06) / (cuantas - 1), 0, 0));
        aletas.castShadow = true;
        p.g.add(aletas);
        for (let i = 0; i < 6; i++) cilindro(.04, ancho, cobre(), 0, -alto / 2 + .2 + i * (alto - .4) / 5, .14, p.g, 'x', 16);
        bloque(.14, -SUELO - alto / 2, .2, .03, negro(), -ancho / 2, (SUELO - alto / 2) / 2, 0, p.g);
        bloque(.14, -SUELO - alto / 2, .2, .03, negro(), ancho / 2, (SUELO - alto / 2) / 2, 0, p.g);

        const radio = alto * .43;
        malla(new THREE.TorusGeometry(radio + .05, .035, 12, 64), negro(), 0, 0, -.34, p.g);
        const aspas = new THREE.Group();
        aspas.position.z = -.34;
        p.g.add(aspas);
        const forma = new THREE.Shape();
        forma.moveTo(.05, .08);
        forma.bezierCurveTo(.34, radio * .4, .3, radio * .95, .06, radio);
        forma.bezierCurveTo(-.18, radio * .85, -.1, radio * .4, -.07, .08);
        const geo = new THREE.ExtrudeGeometry(forma, { depth: .02, bevelEnabled: false, curveSegments: 16 });
        for (let i = 0; i < 7; i++) {
            const giro = new THREE.Group();
            giro.rotation.z = i * Math.PI * 2 / 7;
            aspas.add(giro);
            malla(geo, metal(0x2b3548, .35, .6), 0, 0, 0, giro).rotation.y = .35;
        }
        cilindro(.15, .14, aluminio(), 0, 0, 0, aspas, 'z');
        p.apoyo.visible = false;
        return aspas;
    };
    const ventCond = intercambiador(pieza('condensador', 'Condensador', -1.5, -Z, 1.15), 2.3, 1.55, 0x56647c);
    const ventEvap = intercambiador(pieza('evaporador', 'Evaporador', -.2, Z, .95), 2.2, 1.25, 0x66778f);

    // Filtro secador
    const filtro = pieza('filtro', 'Filtro secador', 1.8, -Z, 1.15);
    const cuerpoFiltro = propio(filtro, metal(0xb9c3d1, .22));
    const perfil = [[0, -.75], [.22, -.73], [.34, -.64], [.37, -.5], [.37, .5], [.34, .64], [.22, .73], [0, .75]].map(([x, y]) => new THREE.Vector2(x, y));
    malla(new THREE.LatheGeometry(perfil, 48), cuerpoFiltro, 0, 0, 0, filtro.g);
    cilindro(.378, .34, metal(0x1d4ed8, .4, .4), 0, .06, 0, filtro.g);
    [-.46, .52].forEach(y => malla(new THREE.TorusGeometry(.375, .016, 8, 48), acero(), 0, y, 0, filtro.g).rotation.x = Math.PI / 2);
    cilindro(.09, .14, laton(), 0, .8, 0, filtro.g, 'y', 6);
    bloque(.5, .12, .5, .04, negro(), 0, -.84, 0, filtro.g);

    // Válvula de expansión termostática
    const valv = pieza('valvula', 'Válvula de expansión', X, 0, 1.2);
    const cuerpoValv = propio(valv, laton());
    bloque(.62, .62, .72, .09, cuerpoValv, 0, 0, 0, valv.g);
    [-.46, .46].forEach(z => cilindro(.22, .22, cuerpoValv, 0, 0, z, valv.g, 'z', 6));
    cilindro(.15, .26, aluminio(), 0, .4, 0, valv.g);
    cilindro(.38, .14, aluminio(), 0, .58, 0, valv.g);
    const cupula = malla(new THREE.SphereGeometry(.34, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), aluminio(), 0, .65, 0, valv.g);
    cupula.scale.y = .45;
    const capilar = new THREE.CatmullRomCurve3([[0, .8, 0], [.4, 1, .25], [.65, .55, .8], [.35, .2, 1.35]].map(p => new THREE.Vector3(...p)));
    malla(new THREE.TubeGeometry(capilar, 60, .022, 10), cobre(), 0, 0, 0, valv.g);
    cilindro(.08, .42, cobre(), .35, .2, 1.45, valv.g, 'z');

    // ── Refrigerante y fuga ──────────────────────────────
    const esfera = new THREE.SphereGeometry(.068, 14, 10);
    const gotas = Array.from({ length: 240 }, () => {
        const m = new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ toneMapped: false }));
        const halo = resplandor(0xffffff, .42);
        halo.material.opacity = .55;
        m.add(halo);
        escena.add(m);
        return m;
    });
    const fuga = Array.from({ length: 36 }, () => {
        const s = resplandor(0xffd25e, .35);
        escena.add(s);
        return s;
    });

    // ── Cámara ───────────────────────────────────────────
    const control = new OrbitControls(camara, render.domElement);
    control.enableZoom = false;
    control.enablePan = false;
    control.enableDamping = true;
    control.minPolarAngle = .45;
    control.maxPolarAngle = 1.35;
    const destino = new THREE.Vector3(0, -.15, 0);
    let distancia = 13.5, viajando = true, d0 = 13.5;
    control.addEventListener('start', () => { viajando = false; control.autoRotate = false; });

    const mirar = general => {
        const sospechosas = general ? [] : estado.partes.map(n => piezas[n].g.position);
        destino.set(0, -.15, 0);
        if (sospechosas.length) {
            const centro = sospechosas.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(sospechosas.length);
            destino.lerp(centro, .1);
        }
        distancia = d0 * (sospechosas.length ? .98 : 1);
        viajando = true;
    };
    enfocar = () => mirar(false);
    $3('vistaGeneral').addEventListener('click', () => {
        camara.position.set(0, d0 * .55, d0 * .84);
        mirar(true);
    });

    const ajustar = () => {
        const w = caja.clientWidth, h = caja.clientHeight;
        if (!w || !h) return;
        render.setSize(w, h);
        camara.aspect = w / h;
        camara.updateProjectionMatrix();
        // La cámara se aleja lo necesario para que quepa todo el circuito
        d0 = 15.2 * Math.max(1, 1.62 / camara.aspect);
        camara.position.set(d0 * .1, d0 * .55, d0 * .83);
        mirar(false);
    };
    new ResizeObserver(ajustar).observe(caja);

    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(caja);

    const reloj = new THREE.Clock();
    const punto = new THREE.Vector3(), desde = new THREE.Vector3();
    let avance = 0;
    render.setAnimationLoop(() => {
        const dt = Math.min(reloj.getDelta(), .05);
        const t = reloj.elapsedTime;
        if (!visible) return;
        avance += dt * .075 * estado.flujo;

        gotas.forEach((m, i) => {
            m.visible = i < estado.cantidad;
            if (!m.visible) return;
            let u = (i / estado.cantidad + avance) % 1;
            // Restricción: tres de cada cuatro gotas quedan represadas antes del filtro
            if (estado.tapon && i % 4) u = uFiltro - .018 - ((i * .618) % 1) * .1 + Math.sin(t * 6 + i) * .002;
            ruta.getPointAt(u, m.position);
            m.position.y += Math.sin(i * 7.3) * .045;
            const color = colorEn(u);
            m.material.color.setHex(color);
            m.children[0].material.color.setHex(color);
        });
        fuga.forEach((s, i) => {
            s.visible = !!estado.fuga;
            const f = (t * .55 + i / fuga.length) % 1;
            s.position.set(1.05 + f * .5 + Math.sin(i * 3) * f * .5, f * 1.7, Z + Math.cos(i * 5) * f * .5);
            s.material.opacity = 1 - f;
        });

        polea.rotation.z -= dt * 9 * (estado.partes.includes('compresor') ? estado.flujo : 1);
        if (!estado.sinVentilador) ventCond.rotation.z -= dt * 9;
        ventEvap.rotation.z -= dt * 9;

        const pulso = .5 + Math.sin(t * 4) * .5;
        const sana = estado === SUPUESTOS.NORMAL;
        Object.entries(piezas).forEach(([nombre, p]) => {
            const mala = estado.partes.includes(nombre);
            p.materiales.forEach(m => {
                m.emissive.setHex(mala ? 0xff2338 : sana ? 0x0f9d6b : 0x000000);
                m.emissiveIntensity = mala ? .25 + pulso * .55 : .22;
            });
            p.halo.visible = mala;
            p.halo.material.opacity = .25 + pulso * .3;
        });

        if (viajando) {
            control.target.lerp(destino, .06);
            desde.copy(camara.position).sub(control.target);
            desde.setLength(THREE.MathUtils.lerp(desde.length(), distancia, .06));
            camara.position.copy(control.target).add(desde);
        }
        control.update();

        Object.entries(piezas).forEach(([nombre, p]) => {
            punto.copy(p.g.position);
            punto.y = p.alto;
            punto.project(camara);
            p.etiqueta.style.left = `${(punto.x + 1) / 2 * caja.clientWidth}px`;
            p.etiqueta.style.top = `${(1 - punto.y) / 2 * caja.clientHeight}px`;
            p.etiqueta.classList.toggle('mala', estado.partes.includes(nombre));
        });
        render.render(escena, camara);
    });
}

ficha('NINGUNO');
try { iniciar(); } catch (e) { console.error(e); caja.textContent = 'Este navegador no puede mostrar la vista 3D.'; }

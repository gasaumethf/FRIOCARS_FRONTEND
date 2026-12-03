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

// Qué hace cada pieza y cada línea del circuito
const PARTES = {
    compresor: { titulo: 'Compresor', funcion: 'Aspira el gas y lo comprime. Lo mueve la correa del motor a través del embrague.', entra: 'Gas a baja presión (línea de succión)', sale: 'Gas muy caliente a alta presión' },
    condensador: { titulo: 'Condensador', funcion: 'Va al frente del vehículo y expulsa el calor al exterior con ayuda del electroventilador.', entra: 'Gas caliente a alta presión', sale: 'Líquido a alta presión; calor al exterior' },
    filtro: { titulo: 'Filtro secador', funcion: 'Retiene humedad y partículas y guarda una reserva de líquido.', entra: 'Líquido a alta presión', sale: 'Líquido limpio y seco' },
    valvula: { titulo: 'Válvula de expansión', funcion: 'Baja la presión y dosifica el refrigerante según la temperatura a la salida del evaporador.', entra: 'Líquido a alta presión', sale: 'Mezcla fría de líquido y gas a baja presión' },
    evaporador: { titulo: 'Evaporador', funcion: 'Va dentro del tablero. El refrigerante se evapora y absorbe el calor del habitáculo. El aire lo empuja el soplador, que es una pieza aparte.', entra: 'Mezcla fría a baja presión', sale: 'Gas a baja presión; aire frío al habitáculo y agua condensada' },
    descarga: { titulo: 'Línea de descarga (alta)', funcion: 'Une el compresor con el condensador. Está muy caliente. Aquí está el puerto de servicio de alta.', entra: 'Salida del compresor', sale: 'Gas caliente hacia el condensador', lado: 'alta' },
    liquido: { titulo: 'Línea de líquido (alta)', funcion: 'Tubería delgada que lleva el líquido del condensador a la válvula, pasando por el filtro.', entra: 'Salida del condensador', sale: 'Líquido tibio hacia la válvula', lado: 'alta' },
    mezcla: { titulo: 'Entrada al evaporador (baja)', funcion: 'Tramo corto entre la válvula y el evaporador, donde el refrigerante ya está frío.', entra: 'Salida de la válvula', sale: 'Mezcla fría hacia el evaporador', lado: 'baja' },
    succion: { titulo: 'Línea de succión (baja)', funcion: 'La tubería más gruesa. Devuelve el gas al compresor. Aquí está el puerto de servicio de baja.', entra: 'Salida del evaporador', sale: 'Gas frío hacia el compresor', lado: 'baja' },
};
// Texto corto que se ve junto a cada pieza
const SALIDAS = { compresor: 'sale gas caliente', condensador: 'sale líquido', filtro: 'sale líquido seco', valvula: 'sale mezcla fría', evaporador: 'sale gas y aire frío' };

// Qué se observa en cada parte según la falla supuesta
const EN_FALLA = {
    SIN_CARGA: {
        compresor: 'No tiene qué comprimir. No debe seguir funcionando así porque pierde lubricación.',
        condensador: 'Casi no recibe refrigerante. Buscar manchas de aceite que delaten la fuga.',
        evaporador: 'No enfría. Es un punto posible de fuga: revisar el desagüe con detector.',
        valvula: 'No le llega líquido para dosificar.', filtro: 'Sin reserva de líquido. Si el circuito quedó abierto, se cambia.',
        descarga: 'Presión muy baja.', succion: 'Presión casi nula.',
        salidas: { compresor: 'casi no sale gas', condensador: 'no sale líquido', valvula: 'no sale nada útil', evaporador: 'sale aire caliente' },
    },
    CARGA_BAJA: {
        evaporador: 'Le llega poco refrigerante y enfría poco. Revisar fugas en el evaporador y sus uniones.',
        compresor: 'Comprime menos gas del normal; la presión de alta no sube.',
        valvula: 'Le llega poco líquido, a veces con burbujas.', liquido: 'Puede pasar líquido con burbujas.',
        succion: 'Presión de baja por debajo de lo normal.', descarga: 'Presión de alta por debajo de lo normal.',
        salidas: { valvula: 'sale poca mezcla', evaporador: 'sale aire poco frío' },
    },
    SOBRECARGA: {
        compresor: 'Trabaja forzado por la presión alta. Puede hacer ruido o desconectarse.',
        condensador: 'Se inunda de líquido y le queda menos espacio para expulsar calor.',
        descarga: 'Presión muy por encima de lo normal.', liquido: 'Exceso de líquido.', succion: 'La presión de baja también sube.',
        salidas: { condensador: 'exceso de líquido', evaporador: 'sale aire poco frío' },
    },
    CONDENSACION_DEFICIENTE: {
        condensador: 'No expulsa el calor. Probar el electroventilador, el relé y limpiar las aletas.',
        compresor: 'Descarga contra una presión elevada y se calienta.',
        descarga: 'Presión y temperatura muy altas.', liquido: 'El líquido sale más caliente, a veces con gas.',
        salidas: { condensador: 'sale líquido muy caliente', evaporador: 'sale aire poco frío' },
    },
    COMPRESOR_DEFICIENTE: {
        compresor: 'No crea diferencia de presión. Revisar embrague, correa y válvulas internas.',
        descarga: 'Presión de alta más baja de lo normal.', succion: 'Presión de baja más alta de lo normal.',
        condensador: 'Recibe poco gas comprimido.',
        salidas: { compresor: 'sale gas sin presión', evaporador: 'sale aire poco frío' },
    },
    RESTRICCION: {
        filtro: 'Posible obstrucción. Si hay diferencia de temperatura o escarcha entre entrada y salida, está tapado.',
        valvula: 'Posible obstrucción en la malla o el orificio. Puede aparecer escarcha a la salida.',
        liquido: 'El líquido se represa antes del punto tapado.', mezcla: 'Llega muy poco refrigerante.',
        succion: 'Presión de baja muy baja, incluso cercana al vacío.', evaporador: 'Casi no recibe refrigerante y por eso no enfría.',
        compresor: 'Aspira muy poco gas.',
        salidas: { filtro: 'sale muy poco líquido', valvula: 'sale muy poca mezcla', evaporador: 'sale aire poco frío' },
    },
    VALVULA_EXPANSION_ABIERTA: {
        valvula: 'Deja pasar demasiado. Revisar el bulbo sensor, su contacto y aislamiento.',
        evaporador: 'Se inunda y parte del líquido no alcanza a evaporarse.',
        succion: 'Presión de baja alta; puede regresar líquido al compresor.', compresor: 'Riesgo de daño si recibe líquido.',
        salidas: { valvula: 'sale demasiado líquido', evaporador: 'sale gas con líquido' },
    },
};

// R-134a: temperatura (°C) y presión absoluta de saturación (kPa)
const TABLA_PT = [[-40, 51.2], [-30, 84.4], [-20, 132.7], [-10, 200.6], [0, 292.8], [10, 414.6], [20, 571.7], [30, 770.2], [40, 1016.6], [50, 1317.9], [60, 1681.8], [70, 2116.8], [80, 2633.2]];
function saturacion(psi) {
    const kpa = psi * 6.89476 + 101.325;
    const i = TABLA_PT.findIndex(([, p]) => p >= kpa);
    if (i <= 0) return null;
    const [t0, p0] = TABLA_PT[i - 1], [t1, p1] = TABLA_PT[i];
    return Math.round(t0 + (t1 - t0) * (kpa - p0) / (p1 - p0));
}

const caja = document.getElementById('lienzo3d');
const $3 = id => document.getElementById(id);
let estado = SUPUESTOS.NINGUNO;
let clave = 'NINGUNO';
let diagnosticado = null;
let elegida = null;
let refrescar = () => {};

const lecturaDe = lado => {
    const l = window.lecturaActual;
    return l ? (lado === 'alta' ? l.presion_alta : l.presion_baja) : null;
};
function medida(lado) {
    const psi = lecturaDe(lado);
    if (psi === null) return '';
    const t = clave === 'SIN_CARGA' ? null : saturacion(psi);
    return `${Math.round(psi)} psi${t === null ? '' : ` · ${lado === 'alta' ? 'condensa' : 'evapora'} ≈ ${t} °C`}`;
}

function detalle() {
    const panel = $3('ficha3d');
    panel.hidden = !elegida;
    if (!elegida) return;
    const p = PARTES[elegida];
    const falla = EN_FALLA[clave]?.[elegida];
    const sospechosa = estado.partes.includes(elegida);
    $3('fTitulo').textContent = p.titulo;
    $3('fFuncion').textContent = p.funcion;
    $3('fEntra').textContent = p.entra;
    $3('fSale').textContent = p.sale;
    $3('fMedida').textContent = p.lado && lecturaDe(p.lado) !== null ? `Lectura actual: ${medida(p.lado)}` : '';
    $3('fCaso').textContent = clave === 'NINGUNO' ? 'Sin diagnóstico' : estado.titulo;
    $3('fNota').textContent = falla || (clave === 'NINGUNO' ? 'Diagnostica una lectura o elige una falla para ver cómo afecta esta parte.' : clave === 'NORMAL' ? 'Trabajando con normalidad.' : 'En esta falla no es la parte señalada.');
    panel.classList.toggle('sospechosa', sospechosa);
}

function elegir(id, aLaIzquierda) {
    elegida = id;
    if (id) $3('ficha3d').classList.toggle('izq', aLaIzquierda);
    detalle();
    refrescar();
}

function ficha(nueva) {
    clave = SUPUESTOS[nueva] ? nueva : 'NINGUNO';
    estado = SUPUESTOS[clave];
    $3('supTitulo').textContent = estado.titulo;
    $3('supTexto').textContent = estado.texto;
    $3('supRevisar').textContent = estado.revisar ? `Revisar: ${estado.revisar}` : '';
    $3('supOrigen').textContent = clave === diagnosticado ? 'Supuesto del diagnóstico' : 'Vista de ejemplo';
    $3('supuesto').className = `supuesto ${estado.partes.length ? 'con-falla' : clave === 'NORMAL' ? 'sin-falla' : ''}`;
    detalle();
    refrescar();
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
$3('fCerrar').addEventListener('click', () => elegir(null));
window.addEventListener('lectura', () => { detalle(); refrescar(); });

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

    // Plataforma dividida en lado de baja (izquierda) y de alta (derecha)
    const SUELO = -1.12;
    const base = cilindro(6.9, .16, metal(0x121b31, .65, .4), 0, SUELO - .09, 0, escena, 'y', 96);
    base.scale.z = .64;
    base.castShadow = false;
    [[0x2f6fe4, Math.PI / 2], [0xe5484d, -Math.PI / 2]].forEach(([color, inicio]) => {
        const m = new THREE.Mesh(new THREE.CircleGeometry(6.75, 64, inicio, Math.PI), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .13, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.scale.y = .64;
        m.position.y = SUELO + .004;
        escena.add(m);
    });
    for (let z = -4.1; z <= 4.1; z += .4) {
        if (Math.abs(z - 2.2) > .5 && Math.abs(z + 2.2) > .5) bloque(.035, .012, .22, .005, aluminio(), 0, SUELO + .01, z);
    }
    const rotuloSuelo = (texto, color, x) => {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 128;
        const g = c.getContext('2d');
        g.font = '800 66px "Plus Jakarta Sans", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = color;
        g.fillText(texto, 512, 64);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .45), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, SUELO + .02, 3.3);
        escena.add(m);
    };
    rotuloSuelo('LADO DE BAJA PRESIÓN', '#7fb0ff', -2.7);
    rotuloSuelo('LADO DE ALTA PRESIÓN', '#ff9ca0', 2.7);

    // ── Recorrido del refrigerante ───────────────────────
    const V = (x, z, y = 0) => new THREE.Vector3(x, y, z);
    // Une puntos con rectas y codos redondeados
    const trazo = (puntos, radio) => {
        const c = new THREE.CurvePath();
        let desde = puntos[0];
        for (let i = 1; i < puntos.length - 1; i++) {
            const p = puntos[i];
            const r = Math.min(radio, p.distanceTo(puntos[i - 1]) / 2, p.distanceTo(puntos[i + 1]) / 2);
            const a = p.clone().add(puntos[i - 1].clone().sub(p).setLength(r));
            const b = p.clone().add(puntos[i + 1].clone().sub(p).setLength(r));
            if (desde.distanceTo(a) > .001) c.add(new THREE.LineCurve3(desde, a));
            c.add(new THREE.QuadraticBezierCurve3(a, p, b));
            desde = b;
        }
        c.add(new THREE.LineCurve3(desde, puntos[puntos.length - 1]));
        return c;
    };
    const CALIENTE = 0xff5d5d, LIQUIDO = 0xffb020, FRIO = 0x35e0f0, GAS = 0x4f8dff;
    const tramos = [
        { id: 'descarga', radio: .15, colores: [CALIENTE], curva: trazo([V(0, 2.2), V(4.95, 2.2), V(4.95, 0), V(4.47, 0)], .4) },
        { id: 'condensador', radio: .075, colores: [CALIENTE, LIQUIDO], curva: trazo([V(4.47, 0), V(4.4, .2, .55), V(2.2, .2, .55), V(2.2, .2, 0), V(4.4, .2, 0), V(4.4, .2, -.55), V(2.2, .2, -.55), V(2.13, 0)], .2) },
        { id: 'liquido', radio: .105, colores: [LIQUIDO], curva: trazo([V(2.13, 0), V(1.6, 0), V(1.6, -2.2), V(0, -2.2)], .35) },
        { id: 'mezcla', radio: .13, colores: [FRIO], curva: trazo([V(0, -2.2), V(-1.6, -2.2), V(-1.6, 0), V(-2.13, 0)], .35) },
        { id: 'evaporador', radio: .075, colores: [FRIO, GAS], curva: trazo([V(-2.13, 0), V(-2.2, .38, -.5), V(-4.4, .38, -.5), V(-4.4, .38, 0), V(-2.2, .38, 0), V(-2.2, .38, .5), V(-4.4, .38, .5), V(-4.47, 0)], .2) },
        { id: 'succion', radio: .21, colores: [GAS], curva: trazo([V(-4.47, 0), V(-4.95, 0), V(-4.95, 2.2), V(0, 2.2)], .4) },
    ];
    const total = tramos.reduce((s, t) => s + t.curva.getLength(), 0);
    let acumulado = 0;
    tramos.forEach(t => { t.desde = acumulado / total; acumulado += t.curva.getLength(); t.hasta = acumulado / total; });
    const tramoDe = u => tramos.find(t => u < t.hasta) || tramos[tramos.length - 1];
    const enRuta = (u, destino) => {
        const t = tramoDe(u);
        return t.curva.getPointAt(Math.min(1, Math.max(0, (u - t.desde) / (t.hasta - t.desde))), destino);
    };
    const colorEn = u => {
        const t = tramoDe(u);
        return t.colores.length > 1 && (u - t.desde) / (t.hasta - t.desde) > .55 ? t.colores[1] : t.colores[0];
    };

    const clicables = [];
    const marcar = (objeto, id) => objeto.traverse(o => { if (o.isMesh) { o.userData.id = id; clicables.push(o); } });

    tramos.forEach(t => {
        const partes = t.colores.length > 1 ? [[0, .55, t.colores[0]], [.55, 1, t.colores[1]]] : [[0, 1, t.colores[0]]];
        partes.forEach(([a, b, color]) => {
            const puntos = Array.from({ length: 141 }, (_, i) => t.curva.getPointAt(a + (b - a) * i / 140));
            const curva = new THREE.CatmullRomCurve3(puntos, false, 'catmullrom', 0);
            const vidrio = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: .3, roughness: .08, metalness: .1, clearcoat: 1, depthWrite: false, emissive: color, emissiveIntensity: .18 });
            const m = malla(new THREE.TubeGeometry(curva, 200, t.radio, 20), vidrio);
            m.castShadow = false;
            if (PARTES[t.id].lado) marcar(m, t.id);
        });
    });
    // Abrazaderas, soportes y puertos de servicio
    [['descarga', .16], ['descarga', .84], ['liquido', .82], ['mezcla', .18], ['succion', .2], ['succion', .84]].forEach(([id, f]) => {
        const t = tramos.find(x => x.id === id);
        const p = t.curva.getPointAt(f), d = t.curva.getTangentAt(f);
        const anillo = malla(new THREE.TorusGeometry(t.radio + .02, .035, 12, 32), aluminio(), p.x, p.y, p.z);
        anillo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
        cilindro(.03, -SUELO - t.radio, negro(), p.x, (SUELO - t.radio) / 2, p.z);
    });
    [[3.4, .15, 0xe5484d], [-3.4, .21, 0x2f6fe4]].forEach(([x, r, color]) => {
        cilindro(.07, .22, laton(), x, r + .08, 2.2);
        cilindro(.12, .14, metal(color, .4, .3), x, r + .24, 2.2, escena, 'y', 10);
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
    const rotulo = (titulo, id, clase) => {
        const e = document.createElement('button');
        e.type = 'button';
        e.className = clase;
        e.append(Object.assign(document.createElement('span'), { textContent: titulo }), document.createElement('small'));
        e.addEventListener('click', () => elegir(id, anclaX[id] > .1));
        caja.append(e);
        return e;
    };
    const anclaX = {};
    const pieza = (nombre, titulo, x, z, alto) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        escena.add(g);
        const etiqueta = rotulo(titulo, nombre, 'rotulo');
        anclaX[nombre] = x;
        const halo = resplandor(0xff3b4e, 3.6);
        g.add(halo);
        const apoyo = bloque(.9, .1, .7, .04, negro(), 0, SUELO + .06, 0, g);
        piezas[nombre] = { g, etiqueta, halo, alto, apoyo, materiales: [] };
        return piezas[nombre];
    };
    // Registra el material principal de la pieza para poder encenderlo
    const propio = (p, mat) => { p.materiales.push(mat); return mat; };

    // Compresor
    const comp = pieza('compresor', 'Compresor', 0, 2.2, .85);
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

    // Condensador: tanques laterales, aletas, serpentín y electroventilador
    const cond = pieza('condensador', 'Condensador', 3.3, 0, 1.12);
    const marcoCond = propio(cond, metal(0x56647c, .4, .75));
    [.8, -.8].forEach(y => bloque(2.2, .1, .34, .03, marcoCond, 0, y, 0, cond.g));
    [1.15, -1.15].forEach(x => {
        cilindro(.13, 1.68, marcoCond, x, 0, 0, cond.g);
        [.86, -.86].forEach(y => cilindro(.145, .07, aluminio(), x, y, 0, cond.g));
    });
    const aletas = (grupo, cuantas, ancho, alto, fondo, mat) => {
        const mallaAletas = new THREE.InstancedMesh(new THREE.BoxGeometry(.012, alto, fondo), mat, cuantas);
        const m = new THREE.Matrix4();
        for (let i = 0; i < cuantas; i++) mallaAletas.setMatrixAt(i, m.makeTranslation(-ancho / 2 + i * ancho / (cuantas - 1), 0, 0));
        mallaAletas.castShadow = true;
        grupo.add(mallaAletas);
    };
    aletas(cond.g, 64, 2.1, 1.5, .18, propio(cond, metal(0x8d9bb0, .5, .8)));
    [-.5, .5].forEach(x => bloque(.14, -SUELO - .84, .2, .03, negro(), x, (SUELO - .84) / 2, 0, cond.g));
    malla(new THREE.TorusGeometry(.72, .035, 12, 64), negro(), 0, 0, -.3, cond.g);
    const ventCond = new THREE.Group();
    ventCond.position.z = -.3;
    cond.g.add(ventCond);
    const forma = new THREE.Shape();
    forma.moveTo(.05, .08);
    forma.bezierCurveTo(.34, .27, .3, .64, .06, .67);
    forma.bezierCurveTo(-.18, .57, -.1, .27, -.07, .08);
    const geoAspa = new THREE.ExtrudeGeometry(forma, { depth: .02, bevelEnabled: false, curveSegments: 16 });
    for (let i = 0; i < 7; i++) {
        const giro = new THREE.Group();
        giro.rotation.z = i * Math.PI * 2 / 7;
        ventCond.add(giro);
        malla(geoAspa, metal(0x2b3548, .35, .6), 0, 0, 0, giro).rotation.y = .35;
    }
    cilindro(.15, .14, aluminio(), 0, 0, 0, ventCond, 'z');
    cond.apoyo.visible = false;

    // Evaporador: panal de placas con tanques arriba y abajo y bandeja de drenaje (sin ventilador)
    const evap = pieza('evaporador', 'Evaporador', -3.3, 0, 1.12);
    const tanque = propio(evap, metal(0x7f93ae, .38));
    [.72, -.72].forEach(y => {
        bloque(2.34, .24, .62, .11, tanque, 0, y, 0, evap.g);
        [1.19, -1.19].forEach(x => bloque(.06, .26, .64, .02, acero(), x, y, 0, evap.g));
    });
    aletas(evap.g, 40, 2.24, 1.22, .5, propio(evap, metal(0x6f819a, .5, .85)));
    [1.17, -1.17].forEach(x => bloque(.08, 1.24, .56, .02, tanque, x, 0, 0, evap.g));
    bloque(2.55, .06, .86, .02, negro(), 0, -.93, 0, evap.g);
    [.43, -.43].forEach(z => bloque(2.55, .14, .04, .015, negro(), 0, -.89, z, evap.g));
    cilindro(.05, -SUELO - .93, negro(), -1.05, (SUELO - .93) / 2, .2, evap.g);
    evap.apoyo.visible = false;

    // Filtro secador
    const filtro = pieza('filtro', 'Filtro secador', 1.6, -1.25, 1.05);
    const cuerpoFiltro = propio(filtro, metal(0xb9c3d1, .22));
    const perfil = [[0, -.75], [.22, -.73], [.34, -.64], [.37, -.5], [.37, .5], [.34, .64], [.22, .73], [0, .75]].map(([x, y]) => new THREE.Vector2(x, y));
    malla(new THREE.LatheGeometry(perfil, 48), cuerpoFiltro, 0, 0, 0, filtro.g);
    cilindro(.378, .34, metal(0x1d4ed8, .4, .4), 0, .06, 0, filtro.g);
    [-.46, .52].forEach(y => malla(new THREE.TorusGeometry(.375, .016, 8, 48), acero(), 0, y, 0, filtro.g).rotation.x = Math.PI / 2);
    cilindro(.09, .14, laton(), 0, .8, 0, filtro.g, 'y', 6);
    bloque(.5, .12, .5, .04, negro(), 0, -.84, 0, filtro.g);

    // Válvula de expansión termostática
    const valv = pieza('valvula', 'Válvula de expansión', 0, -2.2, 1.12);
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
    valv.g.rotation.y = Math.PI / 2;
    Object.entries(piezas).forEach(([id, p]) => marcar(p.g, id));

    // Etiquetas de las líneas
    const lineas = [['descarga', 'Línea de descarga', 3.3, .1, 2.2], ['liquido', 'Línea de líquido', 3.9, 0, -2.2], ['mezcla', 'Entrada al evaporador', -2.7, 0, -2.2], ['succion', 'Línea de succión', -3.3, .1, 2.2]]
        .map(([id, titulo, x, y, z]) => {
            anclaX[id] = x;
            return { id, punto: new THREE.Vector3(x, y, z), etiqueta: rotulo(titulo, id, `linea ${PARTES[id].lado}${z < 0 ? ' fondo' : ''}`) };
        });

    refrescar = () => {
        Object.entries(piezas).forEach(([id, p]) => {
            p.etiqueta.lastChild.textContent = EN_FALLA[clave]?.salidas?.[id] || SALIDAS[id];
            p.etiqueta.classList.toggle('mala', estado.partes.includes(id));
            p.etiqueta.classList.toggle('elegida', elegida === id);
        });
        lineas.forEach(l => {
            l.etiqueta.lastChild.textContent = medida(PARTES[l.id].lado);
            l.etiqueta.classList.toggle('elegida', elegida === l.id);
        });
    };
    refrescar();

    // Clic sobre una pieza o una tubería
    const rayo = new THREE.Raycaster(), cursor = new THREE.Vector2();
    const bajoElCursor = e => {
        const r = render.domElement.getBoundingClientRect();
        cursor.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
        rayo.setFromCamera(cursor, camara);
        return rayo.intersectObjects(clicables, false)[0]?.object.userData.id;
    };
    let inicioClic = null;
    render.domElement.addEventListener('pointerdown', e => { inicioClic = [e.clientX, e.clientY]; });
    render.domElement.addEventListener('pointerup', e => {
        if (!inicioClic || Math.hypot(e.clientX - inicioClic[0], e.clientY - inicioClic[1]) > 6) return;
        const id = bajoElCursor(e);
        elegir(id || null, anclaX[id] > .1);
    });
    render.domElement.addEventListener('pointermove', e => { if (!e.buttons) caja.style.cursor = bajoElCursor(e) ? 'pointer' : ''; });

    // ── Refrigerante, fuga, aire y agua ──────────────────
    const esfera = new THREE.SphereGeometry(.058, 12, 10);
    const gotas = Array.from({ length: 240 }, () => {
        const m = new THREE.Mesh(esfera, new THREE.MeshBasicMaterial({ toneMapped: false }));
        const halo = resplandor(0xffffff, .34);
        halo.material.opacity = .5;
        m.add(halo);
        escena.add(m);
        return m;
    });
    const nube = (n, color, tam) => Array.from({ length: n }, () => {
        const s = resplandor(color, tam);
        escena.add(s);
        return s;
    });
    const fuga = nube(26, 0xffd25e, .26);
    const aire = nube(36, 0x7fe8ff, .42);
    const calor = nube(30, 0xff8a4c, .5);
    const agua = nube(5, 0x9bd8ff, .17);

    // ── Cámara ───────────────────────────────────────────
    const control = new OrbitControls(camara, render.domElement);
    control.enableZoom = false;
    control.enablePan = false;
    control.enableDamping = true;
    control.minPolarAngle = .35;
    control.maxPolarAngle = 1.15;
    control.minAzimuthAngle = -.55;
    control.maxAzimuthAngle = .55;
    control.target.set(0, -.2, .15);
    let d0 = 15;
    const centrar = () => {
        camara.position.set(0, d0 * .75, d0 * .66);
        control.update();
    };
    $3('vistaGeneral').addEventListener('click', () => { elegir(null); centrar(); });

    const ajustar = () => {
        const w = caja.clientWidth, h = caja.clientHeight;
        if (!w || !h) return;
        render.setSize(w, h);
        camara.aspect = w / h;
        camara.updateProjectionMatrix();
        d0 = 14.2 * Math.max(1, 1.65 / camara.aspect);
        centrar();
    };
    new ResizeObserver(ajustar).observe(caja);

    let visible = true;
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(caja);

    const reloj = new THREE.Clock();
    const punto = new THREE.Vector3();
    const uFiltro = (() => {
        const t = tramos.find(x => x.id === 'liquido');
        for (let i = 0; i <= 200; i++) {
            const u = t.desde + (t.hasta - t.desde) * i / 200;
            if (enRuta(u).z < -.75) return u;
        }
        return t.desde;
    })();
    const ubicar = (elemento, posicion) => {
        punto.copy(posicion).project(camara);
        elemento.style.left = `${(punto.x + 1) / 2 * caja.clientWidth}px`;
        elemento.style.top = `${(1 - punto.y) / 2 * caja.clientHeight}px`;
    };
    const arriba = new THREE.Vector3();
    let avance = 0;
    render.setAnimationLoop(() => {
        const dt = Math.min(reloj.getDelta(), .05);
        const t = reloj.elapsedTime;
        if (!visible) return;
        avance += dt * .055 * estado.flujo;

        gotas.forEach((m, i) => {
            m.visible = i < estado.cantidad;
            if (!m.visible) return;
            let u = (i / estado.cantidad + avance) % 1;
            // Restricción: tres de cada cuatro gotas quedan represadas antes del filtro
            if (estado.tapon && i % 4) u = uFiltro - ((i * .618) % 1) * .07 + Math.sin(t * 6 + i) * .001;
            enRuta(u, m.position);
            const color = colorEn(u);
            m.material.color.setHex(color);
            m.children[0].material.color.setHex(color);
        });
        fuga.forEach((s, i) => {
            s.visible = !!estado.fuga;
            const f = (t * .55 + i / fuga.length) % 1;
            s.position.set(-2.1 + f * .4 + Math.sin(i * 3) * f * .4, f * 1.5, .45 + Math.cos(i * 5) * f * .4);
            s.material.opacity = 1 - f;
        });
        // Aire que sale del evaporador: frío si el sistema está bien, tibio si hay falla
        const enfria = clave === 'NORMAL' || clave === 'NINGUNO';
        aire.forEach((s, i) => {
            s.visible = clave !== 'SIN_CARGA' ? enfria || i % 3 === 0 : i % 6 === 0;
            const f = (t * .35 + i * .618) % 1;
            s.position.set(-4.25 + (i % 7) * .32, -.5 + (i % 5) * .25, .55 + f * 1.1);
            s.material.color.setHex(enfria ? 0x7fe8ff : 0xffd9a0);
            s.material.opacity = (1 - f) * .28;
        });
        calor.forEach((s, i) => {
            const f = (t * (estado.sinVentilador ? .12 : .4) + i * .618) % 1;
            s.visible = clave !== 'SIN_CARGA';
            s.position.set(2.4 + (i % 6) * .36, .8 + f * (estado.sinVentilador ? .35 : 1), -.35 - (i % 3) * .1);
            s.material.color.setHex(estado.sinVentilador ? 0xff2d3d : 0xff8a4c);
            s.material.opacity = (1 - f) * .45;
        });
        agua.forEach((s, i) => {
            const f = (t * .8 + i / agua.length) % 1;
            s.visible = enfria;
            s.position.set(-4.35, -.95 - f * .17, .2);
            s.material.opacity = 1 - f * .5;
        });

        polea.rotation.z -= dt * 9 * (estado.partes.includes('compresor') ? estado.flujo : 1);
        if (!estado.sinVentilador) ventCond.rotation.z -= dt * 9;

        const pulso = .5 + Math.sin(t * 4) * .5;
        const sana = estado === SUPUESTOS.NORMAL;
        Object.entries(piezas).forEach(([nombre, p]) => {
            const mala = estado.partes.includes(nombre);
            p.materiales.forEach(m => {
                m.emissive.setHex(mala ? 0xff2338 : sana ? 0x0f9d6b : elegida === nombre ? 0x2563eb : 0x000000);
                m.emissiveIntensity = mala ? .25 + pulso * .55 : .25;
            });
            p.halo.visible = mala;
            p.halo.material.opacity = .25 + pulso * .3;
        });

        control.update();
        Object.values(piezas).forEach(p => ubicar(p.etiqueta, arriba.copy(p.g.position).setY(p.alto)));
        lineas.forEach(l => ubicar(l.etiqueta, l.punto));
        render.render(escena, camara);
    });
}

ficha('NINGUNO');
try { iniciar(); } catch (e) { console.error(e); caja.textContent = 'Este navegador no puede mostrar la vista 3D.'; }

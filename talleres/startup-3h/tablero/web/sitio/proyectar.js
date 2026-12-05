// Vista para proyectar: carrera de cohetes en vivo.
// Consulta /api/tablero cada 2 s y anima solo lo que cambió.

const INTERVALO_MS = 2000;
const reloj = crearReloj();
let config = null;
let ultimaActividad = null; // id de la última actividad vista (null = primera carga, no celebrar)
let ultimoTablero = null;
const carriles = new Map(); // id del equipo → elementos del carril
const cola = []; // celebraciones en espera
let celebrando = false;
const CLAVE_SONIDO = "tablero-startup-sonido";
// Encendido por defecto; se recuerda si el facilitador lo apaga en este computador
let sonido = (() => { try { return localStorage.getItem(CLAVE_SONIDO) !== "apagado"; } catch { return true; } })();

// ---------- Utilidades de dibujo ----------

function el(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

// Posición de la punta del cohete para una fracción 0..1 de la pista (misma fórmula para hitos y rótulos)
const posicion = (f) => `calc(${f} * (100% - var(--w)) + var(--w))`;

function prepararPista() {
  const pista = $("pista");
  pista.style.setProperty("--ancho-info", "clamp(200px, 17vw, 340px)");
  pista.style.setProperty("--w", "min(9vh, 5.2vw)");
  $("encabezado-pista").style.padding = "0 0.8vw";

  // Hitos: el final de cada misión, según cuántos pasos lleva acumulados
  let acumulado = 0;
  config.hitos = config.misiones.map((m) => {
    acumulado += m.pasos.length;
    return { mision: m, fraccion: acumulado / config.totalPasos };
  });

  const rotulos = $("rotulos");
  rotulos.innerHTML = "";
  for (const h of config.hitos) {
    const ultimo = h.fraccion === 1;
    const r = el("div", `rotulo-hito ${ultimo ? "final" : ""}`);
    r.style.left = posicion(h.fraccion);
    if (ultimo) r.style.transform = "translateX(-100%)";
    const b = el("b", null, ultimo ? "🪐 Órbita" : `M${h.mision.numero}`);
    r.append(b, document.createTextNode(ultimo ? `M${h.mision.numero} ${h.mision.plataforma}` : h.mision.plataforma));
    rotulos.append(r);
  }
}

function crearCarril(equipo) {
  const carril = el("div", "carril");
  const info = el("div", "carril-info");
  const lugar = el("span", "carril-lugar", "–");
  const icono = el("span", "carril-icono");
  const nombre = el("div", "carril-nombre");
  const titulo = el("strong");
  const detalle = el("small");
  nombre.append(titulo, detalle);
  info.append(lugar, icono, nombre);

  const pista = el("div", "carril-pista");
  pista.append(el("div", "linea-pista"));
  const hitos = config.hitos.slice(0, -1).map((h) => {
    const p = el("span", "hito");
    p.style.left = posicion(h.fraccion);
    pista.append(p);
    return { ...h, punto: p };
  });
  const estela = el("div", "estela");
  const cohete = el("div", "cohete quieto");
  const orbita = el("div", "orbita");
  const vaiven = el("div", "vaiven");
  orbita.append(vaiven);
  cohete.append(orbita);
  const planeta = el("div", "planeta", "🪐");
  pista.append(estela, cohete, planeta);

  const pct = el("div", "carril-pct", "0%");
  carril.append(info, pista, pct);
  $("carriles").append(carril);

  const c = { carril, lugar, icono, titulo, detalle, hitos, estela, cohete, vaiven, pct, color: null, progreso: -1 };
  carriles.set(equipo.id, c);
  return c;
}

function pintarCarriles(equipos) {
  const contenedor = $("carriles");
  const vacio = contenedor.querySelector(".vacio-pista");
  if (!equipos.length) {
    if (!vacio) {
      contenedor.innerHTML = "";
      carriles.clear();
      const v = el("div", "vacio-pista");
      v.append(el("span", "grande", "🚀"), document.createTextNode("Esperando a los equipos… escaneen el código QR para registrarse"));
      contenedor.append(v);
    }
    return;
  }
  if (vacio) vacio.remove();

  const ids = new Set(equipos.map((e) => e.id));
  for (const [id, c] of carriles) if (!ids.has(id)) { c.carril.remove(); carriles.delete(id); }

  for (const e of equipos) {
    const c = carriles.get(e.id) || crearCarril(e);
    if (c.color !== e.color) {
      c.carril.style.setProperty("--color", e.color);
      c.vaiven.innerHTML = svgCohete(e.color);
      c.color = e.color;
    }
    c.icono.textContent = e.icono;
    c.titulo.textContent = e.nombre;
    const mision = config.misiones.find((m) => m.id === e.misionActual);
    c.detalle.textContent = `${e.participantes.length} ${e.participantes.length === 1 ? "persona" : "personas"} · ${mision ? `M${mision.numero} ${mision.plataforma}` : "¡En órbita!"}`;
    c.lugar.textContent = e.lugar ? `${e.lugar}º` : "–";
    c.pct.textContent = `${Math.round(e.progreso)}%`;
    c.carril.classList.toggle("en-orbita", e.enOrbita);
    c.cohete.classList.toggle("quieto", e.hechos === 0);
    for (const h of c.hitos) h.punto.classList.toggle("logrado", e.misionesCompletas.includes(h.mision.id));

    if (c.progreso !== e.progreso) {
      const f = e.progreso / 100;
      c.cohete.style.left = `calc(${f} * (100% - var(--w)))`;
      c.estela.style.width = posicion(f);
      if (c.progreso >= 0 && e.progreso > c.progreso) {
        c.cohete.classList.remove("impulso");
        void c.cohete.offsetWidth; // reinicia la animación
        c.cohete.classList.add("impulso");
      }
      c.progreso = e.progreso;
    }
  }
}

function pintarRanking(equipos) {
  const lista = $("ranking");
  lista.innerHTML = "";
  const medallas = ["🥇", "🥈", "🥉"];
  const orden = equipos.filter((e) => e.lugar).sort((a, b) => a.lugar - b.lugar).slice(0, 5);
  if (!orden.length) {
    const li = el("li", null, "Aún nadie ha despegado");
    li.style.gridTemplateColumns = "1fr";
    lista.append(li);
    return;
  }
  for (const e of orden) {
    const li = el("li");
    li.style.setProperty("--color", e.color);
    li.append(el("span", "medalla", medallas[e.lugar - 1] || `${e.lugar}º`), el("span", "n", `${e.icono} ${e.nombre}`), el("b", null, e.enOrbita ? "🪐" : `${Math.round(e.progreso)}%`));
    lista.append(li);
  }
}

function pintarActividad(actividad) {
  const lista = $("actividad");
  const ids = actividad.map((a) => a.id).join();
  if (lista.dataset.ids === ids) return;
  lista.dataset.ids = ids;
  lista.innerHTML = "";
  for (const a of actividad.slice(0, 12)) {
    const li = el("li");
    if (a.color) li.style.setProperty("--color", a.color);
    const hora = new Date(a.creado_en).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" });
    const emoji = { registro: "👋", mision: "🚀", orbita: "🪐", reloj: "⏱️" }[a.tipo];
    li.append(el("b", null, `${emoji} `), document.createTextNode(a.mensaje), el("time", null, hora));
    lista.append(li);
  }
}

// ---------- Celebraciones ----------

function encolar(fn) {
  cola.push(fn);
  if (!celebrando) siguiente();
}
async function siguiente() {
  const fn = cola.shift();
  if (!fn) { celebrando = false; return; }
  celebrando = true;
  await fn();
  siguiente();
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function avisoMision(a) {
  const aviso = el("div", "aviso-mision");
  aviso.style.setProperty("--color", a.color || "#ff7a12");
  aviso.append(el("span", "emoji", a.icono || "🚀"), document.createTextNode(a.mensaje));
  $("avisos").append(aviso);
  setTimeout(() => aviso.remove(), 5200);
}

function celebrarMision(a) {
  return encolar(async () => {
    avisoMision(a);
    sonar("mision");
    const equipo = ultimoTablero && ultimoTablero.equipos.find((e) => e.nombre === a.equipo);
    const c = equipo && carriles.get(equipo.id);
    if (c) {
      c.carril.classList.add("brillo");
      setTimeout(() => c.carril.classList.remove("brillo"), 2600);
      const caja = c.cohete.getBoundingClientRect();
      confeti({ x: caja.right, y: caja.top + caja.height / 2, cantidad: 90, fuerza: 10, color: a.color });
    }
    await esperar(1800);
  });
}

function pantallaCompleta(contenido, ms) {
  const p = el("div", "pantalla");
  p.append(contenido);
  document.body.append(p);
  return esperar(ms).then(async () => {
    p.classList.add("saliendo");
    await esperar(800);
    p.remove();
  });
}

function celebrarOrbita(a) {
  return encolar(async () => {
    sonar("orbita");
    const equipo = ultimoTablero && ultimoTablero.equipos.find((e) => e.nombre === a.equipo);
    const caja = el("div");
    const cohete = el("div", "cohete-grande");
    cohete.innerHTML = svgCohete(a.color || "#ff7a12");
    const titulo = el("p", "titulo-grande", `${a.icono || "🚀"} ¡EN ÓRBITA!`);
    titulo.style.color = a.color || "#ff7a12";
    const detalle = el("p", "detalle", a.mensaje + (equipo && equipo.lugar ? ` · ${equipo.lugar}º lugar` : ""));
    caja.append(cohete, titulo, detalle);
    setTimeout(() => confeti({ lluvia: true, cantidad: 320, color: a.color }), 900);
    await pantallaCompleta(caja, 5200);
  });
}

function cuentaRegresiva() {
  return encolar(async () => {
    for (const n of ["3", "2", "1"]) {
      sonar("pip");
      const numero = el("div", "cuenta", n);
      const p = el("div", "pantalla");
      p.append(numero);
      document.body.append(p);
      await esperar(900);
      p.remove();
    }
    sonar("orbita");
    const caja = el("div");
    const cohete = el("div", "cohete-grande");
    cohete.innerHTML = svgCohete("#ff7a12");
    const titulo = el("p", "titulo-grande", "¡DESPEGUE!");
    titulo.style.color = "var(--c-naranja)";
    caja.append(cohete, titulo, el("p", "detalle", "Arrancó el reloj. ¡A sus misiones!"));
    await pantallaCompleta(caja, 3600);
  });
}

function mostrarPodio() {
  if (!ultimoTablero) return;
  const existente = document.querySelector(".pantalla.podio-final");
  if (existente) return existente.remove();
  const top = ultimoTablero.equipos.filter((e) => e.lugar).sort((a, b) => a.lugar - b.lugar).slice(0, 3);
  const p = el("div", "pantalla podio-final");
  p.title = "Clic para cerrar";
  p.onclick = () => p.remove();
  const caja = el("div");
  caja.append(el("p", "titulo-grande", "🏆 PODIO"));
  const podio = el("div", "podio");
  const alturas = { 1: "30vh", 2: "21vh", 3: "14vh" };
  for (const lugar of [2, 1, 3]) {
    const e = top.find((x) => x.lugar === lugar);
    if (!e) continue;
    const puesto = el("div", "puesto");
    puesto.style.setProperty("--color", e.color);
    const bloque = el("div", "bloque-podio", `${lugar}º`);
    bloque.style.height = alturas[lugar];
    puesto.append(el("div", "icono-podio", e.icono), el("strong", null, e.nombre), el("small", null, e.url_app || `${Math.round(e.progreso)}% completado`), bloque);
    podio.append(puesto);
  }
  if (!top.length) podio.append(el("p", "detalle", "Aún no hay equipos con avance."));
  caja.append(podio);
  p.append(caja);
  document.body.append(p);
  if (top.length) confeti({ lluvia: true, cantidad: 260 });
}

// ---------- Sonido (síntesis simple, sin archivos) ----------

// Cada tipo de notificación tiene su melodía (frecuencias en Hz, una nota cada 0,11 s)
const MELODIAS = {
  pip: [880],
  registro: [784, 1047],              // alguien se unió: «ding-ding»
  mision: [523, 659, 784],            // misión completa: arpegio
  orbita: [523, 659, 784, 1047, 1319], // en órbita: arpegio largo
  pausa: [784, 523],                  // el reloj se detiene: baja
  reanudar: [523, 784],               // el reloj vuelve: sube
  fin: [784, 784, 784, 1047],         // ¡tiempo!: fanfarria
  nubi: [1175, 1568],                // aparece Nubi: «bip-bop» suave
};

let audio = null;
function sonar(tipo) {
  if (!sonido) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  if (audio.state === "suspended") audio.resume().catch(() => {});
  const t = audio.currentTime;
  const notas = MELODIAS[tipo] || MELODIAS.pip;
  notas.forEach((f, i) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + i * 0.11);
    g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.11 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.35);
    o.connect(g).connect(audio.destination);
    o.start(t + i * 0.11);
    o.stop(t + i * 0.11 + 0.4);
  });
}

// Los navegadores no dejan sonar una página hasta que alguien la toca.
// Mientras el sonido esté encendido y bloqueado, se muestra un aviso; el primer clic o tecla lo desbloquea.
function audioBloqueado() {
  return !audio || audio.state !== "running";
}
function pintarAvisoSonido() {
  $("aviso-sonido").classList.toggle("oculto", !(sonido && audioBloqueado()));
}
function desbloquearAudio() {
  if (!sonido || !audioBloqueado()) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume().then(() => {
      pintarAvisoSonido();
      sonar("pip"); // confirma que ya suena
    }, () => {});
  } catch {}
}
["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, desbloquearAudio, { capture: true }));

// ---------- Reloj ----------

function pintarReloj() {
  const restante = reloj.restante();
  if (restante === null) return;
  const estado = reloj.estado();
  const caja = $("caja-reloj");
  $("reloj").textContent = estado === "espera" ? formatearTiempo(reloj.duracion()) : formatearTiempo(restante);
  const textos = { espera: "LISTOS PARA DESPEGAR", corriendo: "TIEMPO RESTANTE", pausado: "EN PAUSA", terminado: "¡TIEMPO!" };
  $("reloj-estado").textContent = estado === "corriendo" && restante < 0 ? "TIEMPO EXTRA" : textos[estado];
  caja.classList.toggle("alerta", estado === "corriendo" && restante <= 600 && restante > 120);
  caja.classList.toggle("critico", (estado === "corriendo" && restante <= 120) || estado === "terminado");
  caja.classList.toggle("pausado", estado === "pausado");
}

// ---------- Ciclo principal ----------

async function actualizar() {
  try {
    const t = await api("/api/tablero");
    $("conexion").classList.add("oculto");
    ultimoTablero = t;
    reloj.actualizar(t.evento);
    $("evento").textContent = t.evento.nombre;
    document.title = `Carrera en vivo · ${t.evento.nombre}`;
    $("g-equipos").textContent = t.global.equipos;
    $("g-personas").textContent = t.global.personas;
    $("g-progreso").textContent = `${Math.round(t.global.progreso)}%`;
    $("g-orbita").textContent = t.global.enOrbita;
    pintarCarriles(t.equipos);
    pintarRanking(t.equipos);
    pintarActividad(t.actividad);

    const nuevas = ultimaActividad === null ? [] : t.actividad.filter((a) => a.id > ultimaActividad).reverse();
    if (t.actividad.length) ultimaActividad = Math.max(ultimaActividad || 0, ...t.actividad.map((a) => a.id));
    else if (ultimaActividad === null) ultimaActividad = 0;
    for (const a of nuevas) {
      if (a.tipo === "mision") celebrarMision(a);
      else if (a.tipo === "orbita") celebrarOrbita(a);
      else if (a.tipo === "registro") encolar(async () => { avisoMision({ ...a, icono: a.icono }); sonar("registro"); await esperar(700); });
      else if (a.tipo === "reloj" && /Despegue/.test(a.mensaje)) cuentaRegresiva();
      else if (a.tipo === "reloj" && /Tiempo/.test(a.mensaje)) encolar(async () => { sonar("fin"); mostrarPodio(); await esperar(500); });
      else if (a.tipo === "reloj" && /pausa/i.test(a.mensaje)) sonar("pausa");
      else if (a.tipo === "reloj" && /Seguimos/.test(a.mensaje)) sonar("reanudar");
      else sonar("pip"); // cualquier otra notificación (reloj reiniciado, tipos nuevos)
    }
  } catch (err) {
    $("conexion").textContent = err.message.startsWith("Falta API_URL") ? err.message : "Reconectando con la API…";
    $("conexion").classList.remove("oculto");
  }
}

function pintarQr() {
  const url = `${location.origin}/equipo`;
  $("url-equipo").textContent = url.replace(/^https?:\/\//, "");
  try {
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    $("qr").innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  } catch {
    $("qr").remove();
  }
}

// ---------- Controles ----------

function pintarBotonSonido() {
  $("btn-sonido").textContent = sonido ? "🔊 Sonido encendido" : "🔇 Sonido apagado";
  pintarAvisoSonido();
}
$("btn-sonido").onclick = () => {
  sonido = !sonido;
  try { localStorage.setItem(CLAVE_SONIDO, sonido ? "encendido" : "apagado"); } catch {}
  if (sonido) {
    if (audioBloqueado()) desbloquearAudio();
    else sonar("pip");
  }
  pintarBotonSonido();
};
$("aviso-sonido").onclick = desbloquearAudio;
pintarBotonSonido();
$("btn-podio").onclick = mostrarPodio;
$("btn-pantalla").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
document.addEventListener("keydown", (e) => {
  if (e.key === "f" || e.key === "F") $("btn-pantalla").click();
  if (e.key === "p" || e.key === "P") mostrarPodio();
  if (e.key === "s" || e.key === "S") $("btn-sonido").click();
  if (e.key === "Escape") document.querySelectorAll(".pantalla").forEach((p) => p.remove());
});

(async () => {
  pintarCielo($("pista"), 140);
  pintarQr();
  setInterval(pintarReloj, 250);
  while (!config) {
    try {
      config = await api("/api/config");
    } catch (err) {
      $("conexion").textContent = err.message;
      $("conexion").classList.remove("oculto");
      await esperar(3000);
    }
  }
  prepararPista();
  await actualizar();
  setInterval(actualizar, INTERVALO_MS);
})();

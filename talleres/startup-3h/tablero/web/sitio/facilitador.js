// Panel del facilitador: reloj, duración, nombre del evento y equipos. Protegido con ADMIN_PIN.
const CLAVE_PIN = "tablero-startup-pin";
let pin = (() => { try { return sessionStorage.getItem(CLAVE_PIN); } catch { return null; } })();
const reloj = crearReloj();
let totalTocado = false;

function mensaje(id, texto, tipo = "error") {
  $(id).className = `mensaje ${texto ? tipo : ""}`;
  $(id).textContent = texto || "";
}

async function entrar(valor) {
  await api("/api/admin/verificar", { metodo: "POST", pin: valor });
  pin = valor;
  try { sessionStorage.setItem(CLAVE_PIN, pin); } catch {}
  $("form-pin").classList.add("oculto");
  $("panel").classList.remove("oculto");
  await refrescar();
}

$("form-pin").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await entrar($("pin").value.trim());
  } catch (err) {
    mensaje("msg-pin", err.message);
  }
};

async function refrescar() {
  const t = await api("/api/tablero");
  reloj.actualizar(t.evento);
  $("estado-texto").textContent = { espera: "En espera: aún no arranca", corriendo: "Corriendo", pausado: "En pausa", terminado: "Terminado" }[t.evento.estado];
  $("duracion-texto").textContent = `Duración total: ${Math.round(t.evento.duracion_s / 60)} min`;
  if (!totalTocado) $("total").value = Math.round(t.evento.duracion_s / 60);
  if (document.activeElement !== $("nombre-evento")) $("nombre-evento").value = t.evento.nombre;

  const botones = { iniciar: ["espera"], pausar: ["corriendo"], reanudar: ["pausado"], terminar: ["corriendo", "pausado"], reiniciar: ["corriendo", "pausado", "terminado"] };
  document.querySelectorAll("[data-accion]").forEach((b) => (b.disabled = !botones[b.dataset.accion].includes(t.evento.estado)));

  $("n-equipos").textContent = t.equipos.length;
  const lista = $("equipos");
  lista.innerHTML = t.equipos.length ? "" : "<p class='sub'>Aún no hay equipos registrados.</p>";
  for (const e of t.equipos) {
    const fila = document.createElement("div");
    fila.className = "fila-equipo";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.style.background = e.color;
    avatar.textContent = e.icono;
    const info = document.createElement("div");
    const nombre = document.createElement("strong");
    nombre.textContent = e.nombre;
    const detalle = document.createElement("small");
    detalle.textContent = e.participantes.join(", ");
    info.append(nombre, detalle);
    const pct = document.createElement("strong");
    pct.textContent = e.enOrbita ? "🪐 100%" : `${Math.round(e.progreso)}%`;
    const borrar = document.createElement("button");
    borrar.type = "button";
    borrar.textContent = "Borrar";
    borrar.onclick = async () => {
      if (!confirm(`¿Borrar el equipo «${e.nombre}» y todo su avance?`)) return;
      try {
        await api(`/api/admin/equipos/${e.id}`, { metodo: "DELETE", pin });
        refrescar();
      } catch (err) {
        mensaje("msg-equipos", err.message);
      }
    };
    fila.append(avatar, info, pct, borrar);
    lista.append(fila);
  }
}

document.querySelectorAll("[data-accion]").forEach((b) => {
  b.onclick = async () => {
    const accion = b.dataset.accion;
    if (accion === "terminar" && !confirm("¿Terminar el taller? Se congela el reloj y se muestra el podio.")) return;
    if (accion === "reiniciar" && !confirm("¿Reiniciar el reloj? Los avances de los equipos se conservan.")) return;
    try {
      await api("/api/admin/reloj", { metodo: "POST", pin, cuerpo: { accion } });
      mensaje("msg-reloj", "");
      refrescar();
    } catch (err) {
      mensaje("msg-reloj", err.message);
    }
  };
});

document.querySelectorAll("[data-min]").forEach((b) => {
  b.onclick = async () => {
    try {
      await api("/api/admin/duracion", { metodo: "POST", pin, cuerpo: { minutos: Number(b.dataset.min) } });
      totalTocado = false;
      mensaje("msg-reloj", `Listo: ${b.textContent}`, "exito");
      refrescar();
    } catch (err) {
      mensaje("msg-reloj", err.message);
    }
  };
});

$("total").oninput = () => (totalTocado = true);
$("form-total").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api("/api/admin/duracion", { metodo: "POST", pin, cuerpo: { totalMinutos: Number($("total").value) } });
    totalTocado = false;
    mensaje("msg-reloj", "Duración actualizada.", "exito");
    refrescar();
  } catch (err) {
    mensaje("msg-reloj", err.message);
  }
};

$("form-evento").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api("/api/admin/evento", { metodo: "PUT", pin, cuerpo: { nombre: $("nombre-evento").value } });
    $("nombre-evento").blur();
    mensaje("msg-evento", "Nombre guardado.", "exito");
  } catch (err) {
    mensaje("msg-evento", err.message);
  }
};

$("limpiar").onclick = async () => {
  const palabra = prompt("Esto borra todos los equipos y su avance. Escribe BORRAR para confirmar.");
  if (palabra === null) return;
  try {
    await api("/api/admin/limpiar", { metodo: "POST", pin, cuerpo: { confirmar: palabra.trim() } });
    mensaje("msg-limpiar", "Todo limpio. Listos para un taller nuevo.", "exito");
    refrescar();
  } catch (err) {
    mensaje("msg-limpiar", err.message);
  }
};

setInterval(() => {
  const r = reloj.restante();
  if (r === null) return;
  $("reloj").textContent = formatearTiempo(reloj.estado() === "espera" ? reloj.duracion() : r);
}, 250);
setInterval(() => { if (pin && !document.hidden) refrescar().catch(() => {}); }, 4000);

if (pin) entrar(pin).catch(() => { pin = null; try { sessionStorage.removeItem(CLAVE_PIN); } catch {} });

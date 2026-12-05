// API del tablero del taller «Startup en 3 horas» · Estud-IA
//
// Públicas
//   GET  /salud                          ¿viva? ¿llega a la base de datos?
//   GET  /api/config                     misiones, pasos, íconos, colores y variantes
//   GET  /api/tablero                    todo lo que muestra la proyección (se consulta cada 2 s)
//   POST /api/equipos                    registra un equipo → devuelve su código de 4 letras
// Del equipo (encabezado X-Codigo-Equipo)
//   GET  /api/equipos/yo                 datos del equipo y pasos hechos
//   POST /api/equipos/yo/participantes   agrega una persona
//   PUT  /api/equipos/yo/pasos/:paso     { hecho: true | false }
//   PUT  /api/equipos/yo/app             { url } enlace de la app en Vercel
// Del facilitador (encabezado X-Pin)
//   POST   /api/admin/verificar          ¿el PIN es correcto?
//   POST   /api/admin/reloj              { accion: iniciar | pausar | reanudar | terminar | reiniciar }
//   POST   /api/admin/duracion           { minutos: +5 | -5 } o { totalMinutos: 150 }
//   PUT    /api/admin/evento             { nombre }
//   GET    /api/admin/equipos            equipos con sus participantes (con id, para poder quitarlos)
//   POST   /api/admin/equipos/:id/participantes          { nombre } agrega una persona a ese equipo
//   DELETE /api/admin/equipos/:id/participantes/:pid     quita una persona (el equipo conserva al menos una)
//   DELETE /api/admin/equipos/:id        borra un equipo
//   POST   /api/admin/limpiar            { confirmar: "BORRAR" } borra equipos y actividad

const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const M = require("./misiones");
const { calcularReloj, accionReloj, ajustarDuracion, formatear } = require("./reloj");

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sin O, 0, I, 1, L: no se confunden al dictarlas

class ErrorHttp extends Error {
  constructor(estado, mensaje) {
    super(mensaje);
    this.estado = estado;
  }
}

function crearApp({ db, adminPin = "", origenesPermitidos = [], version = "local", reloj = () => new Date() }) {
  const app = express();
  app.use(express.json({ limit: "20kb" }));
  app.use(cors({ origin: origenesPermitidos.length ? origenesPermitidos : "*" }));

  const q = async (sql, valores) => (await db.consultar(sql, valores)).rows;
  const envolver = (fn) => (req, res) =>
    fn(req, res).catch((err) => {
      if (err instanceof ErrorHttp) return res.status(err.estado).json({ error: err.message });
      console.error("[error]", err);
      res.status(500).json({ error: "Algo falló en el servidor. Intenta de nuevo." });
    });

  async function leerEvento() {
    const [evento] = await q("select * from evento where id = 1");
    if (!evento) throw new ErrorHttp(500, "Falta la fila del evento: corre db/tablero.sql en Supabase");
    return evento;
  }

  async function equipoDelCodigo(req) {
    const codigo = String(req.get("X-Codigo-Equipo") || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(codigo)) throw new ErrorHttp(401, "Falta el código del equipo");
    const [equipo] = await q("select * from equipos where codigo = $1", [codigo]);
    if (!equipo) throw new ErrorHttp(404, "No existe un equipo con ese código");
    return equipo;
  }

  function exigirPin(req) {
    if (!adminPin) throw new ErrorHttp(503, "El facilitador no está configurado: falta ADMIN_PIN en Render");
    const dado = Buffer.from(String(req.get("X-Pin") || ""));
    const real = Buffer.from(adminPin);
    if (dado.length !== real.length || !crypto.timingSafeEqual(dado, real)) throw new ErrorHttp(401, "PIN incorrecto");
  }

  async function registrarActividad(equipoId, tipo, mensaje, clave = null) {
    await q(
      `insert into actividad (equipo_id, tipo, mensaje, clave) values ($1, $2, $3, $4)
       on conflict (equipo_id, clave) do nothing`,
      [equipoId, tipo, mensaje, clave]
    );
  }

  const MAX_PARTICIPANTES = 6;

  // Agrega una persona validando nombre y cupo. La usan el equipo y el facilitador.
  async function agregarParticipante(equipoId, nombreCrudo) {
    const nombre = String(nombreCrudo || "").trim();
    if (nombre.length < 2 || nombre.length > 60) throw new ErrorHttp(400, "El nombre debe tener entre 2 y 60 caracteres");
    // Insert condicionado: no pasa del cupo aunque dos personas agreguen al mismo tiempo
    const insertados = await q(
      `insert into participantes (equipo_id, nombre)
       select $1, $2 where (select count(*) from participantes where equipo_id = $1) < $3
       returning id`,
      [equipoId, nombre, MAX_PARTICIPANTES]
    );
    if (!insertados.length) throw new ErrorHttp(400, `Un equipo tiene máximo ${MAX_PARTICIPANTES} participantes`);
    return nombre;
  }

  async function equipoPorId(idCrudo) {
    const [equipo] = await q("select * from equipos where id = $1", [Number(idCrudo) || 0]);
    if (!equipo) throw new ErrorHttp(404, "Ese equipo no existe");
    return equipo;
  }

  async function participantesConId(equipoId) {
    const filas = await q("select id, nombre from participantes where equipo_id = $1 order by id", [equipoId]);
    return filas.map((p) => ({ id: Number(p.id), nombre: p.nombre }));
  }

  async function datosEquipo(equipo) {
    const participantes = await q("select nombre from participantes where equipo_id = $1 order by id", [equipo.id]);
    const avances = await q("select paso_id, hecho_en from avances where equipo_id = $1", [equipo.id]);
    const hechos = avances.map((a) => a.paso_id).filter((id) => M.pasoPorId.has(id));
    return {
      id: Number(equipo.id),
      codigo: equipo.codigo,
      nombre: equipo.nombre,
      icono: equipo.icono,
      color: equipo.color,
      variante: equipo.variante,
      url_app: equipo.url_app,
      participantes: participantes.map((p) => p.nombre),
      pasosHechos: hechos,
      ...M.resumen(hechos),
    };
  }

  // ---------- Públicas ----------

  app.get("/", (req, res) => res.json({ mensaje: "API del tablero Startup en 3 horas. Prueba /salud o /api/tablero" }));

  app.get("/salud", async (req, res) => {
    let baseDeDatos = "conectada";
    try {
      await leerEvento();
    } catch (err) {
      baseDeDatos = `sin conexión: ${err.message}`;
    }
    res.json({ estado: "ok", version, baseDeDatos, facilitador: adminPin ? "configurado" : "falta ADMIN_PIN" });
  });

  app.get("/api/config", (req, res) => {
    res.json({
      misiones: M.misiones,
      totalPasos: M.TOTAL_PASOS,
      iconos: M.iconos,
      colores: M.colores,
      variantes: M.variantes,
    });
  });

  app.get(
    "/api/tablero",
    envolver(async (req, res) => {
      const ahora = reloj();
      const evento = await leerEvento();
      const [equipos, participantes, avances, actividad] = await Promise.all([
        q("select id, nombre, icono, color, variante, url_app, creado_en from equipos order by creado_en"),
        q("select equipo_id, nombre from participantes order by id"),
        q("select equipo_id, paso_id, hecho_en from avances"),
        q(`select a.id, a.tipo, a.mensaje, a.creado_en, e.nombre as equipo, e.icono, e.color
           from actividad a left join equipos e on e.id = a.equipo_id
           order by a.id desc limit 25`),
      ]);

      const lista = equipos.map((e) => {
        const mios = avances.filter((a) => String(a.equipo_id) === String(e.id) && M.pasoPorId.has(a.paso_id));
        const hechos = mios.map((a) => a.paso_id);
        const r = M.resumen(hechos);
        const ultimo = mios.reduce((max, a) => (new Date(a.hecho_en) > max ? new Date(a.hecho_en) : max), new Date(0));
        return {
          id: Number(e.id),
          nombre: e.nombre,
          icono: e.icono,
          color: e.color,
          variante: e.variante,
          url_app: e.url_app,
          participantes: participantes.filter((p) => String(p.equipo_id) === String(e.id)).map((p) => p.nombre),
          pasosHechos: hechos,
          ...r,
          enOrbita: r.misionActual === null,
          ultimoAvance: mios.length ? ultimo.toISOString() : null,
        };
      });

      // Ranking: más avance primero; empate → quien llegó antes
      const ranking = [...lista].sort(
        (a, b) => b.hechos - a.hechos || new Date(a.ultimoAvance || 0) - new Date(b.ultimoAvance || 0)
      );
      ranking.forEach((e, i) => (e.lugar = e.hechos > 0 ? i + 1 : null));

      const total = lista.length * M.TOTAL_PASOS;
      res.json({
        ahora: new Date(ahora).toISOString(),
        evento: { nombre: evento.nombre, ...calcularReloj(evento, ahora) },
        global: {
          equipos: lista.length,
          personas: participantes.length,
          enOrbita: lista.filter((e) => e.enOrbita).length,
          progreso: total ? Math.round((avances.filter((a) => M.pasoPorId.has(a.paso_id)).length / total) * 1000) / 10 : 0,
        },
        equipos: lista,
        actividad: actividad.map((a) => ({ ...a, id: Number(a.id) })),
      });
    })
  );

  app.post(
    "/api/equipos",
    envolver(async (req, res) => {
      const b = req.body || {};
      const nombre = String(b.nombre || "").trim();
      const participantes = (Array.isArray(b.participantes) ? b.participantes : [])
        .map((p) => String(p || "").trim())
        .filter(Boolean);

      if (nombre.length < 2 || nombre.length > 40) throw new ErrorHttp(400, "El nombre del equipo debe tener entre 2 y 40 caracteres");
      if (!M.iconos.includes(b.icono)) throw new ErrorHttp(400, "Elige un ícono de la lista");
      if (!M.colores.includes(b.color)) throw new ErrorHttp(400, "Elige un color de la lista");
      if (!M.variantes.includes(b.variante)) throw new ErrorHttp(400, "Elige una variante de la lista");
      if (participantes.length < 1 || participantes.length > 6) throw new ErrorHttp(400, "Registra entre 1 y 6 participantes");
      if (participantes.some((p) => p.length < 2 || p.length > 60)) throw new ErrorHttp(400, "Cada nombre debe tener entre 2 y 60 caracteres");

      for (let intento = 0; intento < 5; intento++) {
        const codigo = Array.from(crypto.randomBytes(4), (n) => LETRAS[n % LETRAS.length]).join("");
        try {
          const [equipo] = await q(
            `with e as (
               insert into equipos (codigo, nombre, icono, color, variante) values ($1, $2, $3, $4, $5) returning *
             ), p as (
               insert into participantes (equipo_id, nombre) select e.id, unnest($6::text[]) from e
             ), a as (
               insert into actividad (equipo_id, tipo, mensaje, clave) select e.id, 'registro', $7, 'registro' from e
             )
             select * from e`,
            [codigo, nombre, b.icono, b.color, b.variante, participantes, `${nombre} se unió a la carrera`]
          );
          return res.status(201).json({ codigo, equipo: await datosEquipo(equipo) });
        } catch (err) {
          if (err.code === "23505" && /nombre/.test(err.message + (err.constraint || ""))) {
            throw new ErrorHttp(409, "Ya existe un equipo con ese nombre");
          }
          if (err.code !== "23505") throw err; // código repetido: intenta con otro
        }
      }
      throw new ErrorHttp(500, "No se pudo generar un código. Intenta de nuevo.");
    })
  );

  // ---------- Del equipo ----------

  app.get(
    "/api/equipos/yo",
    envolver(async (req, res) => {
      const equipo = await datosEquipo(await equipoDelCodigo(req));
      const evento = await leerEvento();
      res.json({ equipo, evento: { nombre: evento.nombre, ...calcularReloj(evento, reloj()) } });
    })
  );

  app.post(
    "/api/equipos/yo/participantes",
    envolver(async (req, res) => {
      const equipo = await equipoDelCodigo(req);
      await agregarParticipante(equipo.id, (req.body || {}).nombre);
      res.status(201).json({ equipo: await datosEquipo(equipo) });
    })
  );

  app.put(
    "/api/equipos/yo/pasos/:paso",
    envolver(async (req, res) => {
      const equipo = await equipoDelCodigo(req);
      const paso = M.pasoPorId.get(req.params.paso);
      if (!paso) throw new ErrorHttp(404, "Ese paso no existe");
      const evento = await leerEvento();
      if (evento.estado !== "corriendo") {
        const motivo = { espera: "El taller aún no empieza", pausado: "El reloj está en pausa", terminado: "El taller terminó" };
        throw new ErrorHttp(409, `${motivo[evento.estado]}: espera la señal del facilitador`);
      }

      const hecho = (req.body || {}).hecho !== false;
      if (hecho) {
        await q("insert into avances (equipo_id, paso_id) values ($1, $2) on conflict do nothing", [equipo.id, paso.id]);
      } else {
        await q("delete from avances where equipo_id = $1 and paso_id = $2", [equipo.id, paso.id]);
      }

      const datos = await datosEquipo(equipo);
      if (hecho) {
        for (const m of M.misiones.filter((m) => datos.misionesCompletas.includes(m.id))) {
          await registrarActividad(equipo.id, "mision", `${equipo.nombre} completó la Misión ${m.numero}: ${m.titulo}`, `mision:${m.id}`);
        }
        if (datos.misionActual === null) {
          const r = calcularReloj(evento, reloj());
          await registrarActividad(equipo.id, "orbita", `${equipo.nombre} entró en órbita en ${formatear(r.transcurrido_s)}`, "orbita");
        }
      }
      res.json({ equipo: datos });
    })
  );
  app.put(
    "/api/equipos/yo/app",
    envolver(async (req, res) => {
      const equipo = await equipoDelCodigo(req);
      const url = String((req.body || {}).url || "").trim();
      if (url && !/^https:\/\/[^\s]+$/.test(url)) throw new ErrorHttp(400, "El enlace debe empezar por https://");
      if (url.length > 200) throw new ErrorHttp(400, "El enlace es demasiado largo");
      await q("update equipos set url_app = $1 where id = $2", [url || null, equipo.id]);
      res.json({ equipo: await datosEquipo({ ...equipo, url_app: url || null }) });
    })
  );

  // ---------- Del facilitador ----------

  app.post("/api/admin/verificar", envolver(async (req, res) => (exigirPin(req), res.json({ ok: true }))));

  async function actualizarEvento(campos) {
    const nombres = Object.keys(campos);
    const sets = nombres.map((c, i) => `${c} = $${i + 1}`).join(", ");
    const [evento] = await q(`update evento set ${sets} where id = 1 returning *`, nombres.map((c) => campos[c]));
    return evento;
  }

  app.post(
    "/api/admin/reloj",
    envolver(async (req, res) => {
      exigirPin(req);
      const accion = String((req.body || {}).accion || "");
      let cambios;
      try {
        cambios = accionReloj(await leerEvento(), accion, reloj());
      } catch (err) {
        throw new ErrorHttp(409, err.message);
      }
      const evento = await actualizarEvento(cambios);
      const mensajes = {
        iniciar: "¡Despegue! Arrancó el reloj",
        pausar: "Reloj en pausa",
        reanudar: "Seguimos: el reloj vuelve a correr",
        terminar: "¡Tiempo! Terminó el taller",
        reiniciar: "Reloj reiniciado",
      };
      await registrarActividad(null, "reloj", mensajes[accion]);
      res.json({ evento: { nombre: evento.nombre, ...calcularReloj(evento, reloj()) } });
    })
  );

  app.post(
    "/api/admin/duracion",
    envolver(async (req, res) => {
      exigirPin(req);
      let cambios;
      try {
        cambios = ajustarDuracion(await leerEvento(), req.body || {});
      } catch (err) {
        throw new ErrorHttp(400, err.message);
      }
      const evento = await actualizarEvento(cambios);
      res.json({ evento: { nombre: evento.nombre, ...calcularReloj(evento, reloj()) } });
    })
  );

  app.put(
    "/api/admin/evento",
    envolver(async (req, res) => {
      exigirPin(req);
      const nombre = String((req.body || {}).nombre || "").trim();
      if (nombre.length < 2 || nombre.length > 60) throw new ErrorHttp(400, "El nombre debe tener entre 2 y 60 caracteres");
      const evento = await actualizarEvento({ nombre });
      res.json({ evento: { nombre: evento.nombre, ...calcularReloj(evento, reloj()) } });
    })
  );

  app.get(
    "/api/admin/equipos",
    envolver(async (req, res) => {
      exigirPin(req);
      const equipos = await q("select id, nombre, icono, color from equipos order by creado_en");
      const lista = [];
      for (const e of equipos) lista.push({ ...e, id: Number(e.id), participantes: await participantesConId(e.id) });
      res.json({ equipos: lista });
    })
  );

  app.post(
    "/api/admin/equipos/:id/participantes",
    envolver(async (req, res) => {
      exigirPin(req);
      const equipo = await equipoPorId(req.params.id);
      await agregarParticipante(equipo.id, (req.body || {}).nombre);
      res.status(201).json({ participantes: await participantesConId(equipo.id) });
    })
  );

  app.delete(
    "/api/admin/equipos/:id/participantes/:pid",
    envolver(async (req, res) => {
      exigirPin(req);
      const equipo = await equipoPorId(req.params.id);
      // Solo borra si el equipo queda con al menos una persona
      const borrados = await q(
        `delete from participantes
         where id = $1 and equipo_id = $2 and (select count(*) from participantes where equipo_id = $2) > 1
         returning id`,
        [Number(req.params.pid) || 0, equipo.id]
      );
      if (!borrados.length) {
        const [existe] = await q("select 1 from participantes where id = $1 and equipo_id = $2", [Number(req.params.pid) || 0, equipo.id]);
        if (existe) throw new ErrorHttp(400, "El equipo debe quedar con al menos una persona");
        throw new ErrorHttp(404, "Esa persona no está en el equipo");
      }
      res.json({ participantes: await participantesConId(equipo.id) });
    })
  );

  app.delete(
    "/api/admin/equipos/:id",
    envolver(async (req, res) => {
      exigirPin(req);
      const borrados = await q("delete from equipos where id = $1 returning id", [Number(req.params.id) || 0]);
      if (!borrados.length) throw new ErrorHttp(404, "Ese equipo no existe");
      res.json({ ok: true });
    })
  );

  app.post(
    "/api/admin/limpiar",
    envolver(async (req, res) => {
      exigirPin(req);
      if ((req.body || {}).confirmar !== "BORRAR") throw new ErrorHttp(400, 'Escribe BORRAR para confirmar');
      await q("delete from equipos");
      await q("delete from actividad");
      await actualizarEvento(accionReloj({}, "reiniciar"));
      res.json({ ok: true });
    })
  );

  return app;
}

module.exports = { crearApp, LETRAS };

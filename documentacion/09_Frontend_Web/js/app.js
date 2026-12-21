/**
 * app.js — Controlador principal de FotoBioPremium
 * Coordina la navegación entre secciones y delega a los módulos.
 */

/* ==============================
   ESTADO GLOBAL DE LA APP
   ============================== */
const AppState = {
  seccionActual: "dashboard",
  pacientes: [],
  diagnosticos: [],
  turnos: [],
  fechaTurnos: hoy()
};

function hoy() {
  return new Date().toISOString().slice(0, 10);
}

/* ==============================
   NAVEGACIÓN
   ============================== */
function navegar(seccion) {
  AppState.seccionActual = seccion;

  // Actualizar nav activo
  document.querySelectorAll(".nav-item").forEach(el => {
    el.classList.toggle("active", el.dataset.seccion === seccion);
  });

  // Actualizar título del topbar
  const titulos = {
    dashboard:    "Panel Principal",
    pacientes:    "Pacientes",
    turnos:       "Agenda de Turnos",
    asistencia:   "Control de Asistencia",
    diagnosticos: "Gestión de Diagnósticos",
    visitas:      "Registro de Visitas",
    fotobio:      "Control de Fotobiomodulación (ESP32)"
  };
  document.getElementById("topbar-title").textContent = titulos[seccion] || seccion;

  // Ocultar todas las secciones y mostrar la actual
  document.querySelectorAll(".seccion").forEach(el => {
    el.style.display = "none";
  });
  const target = document.getElementById("sec-" + seccion);
  if (target) {
    target.style.display = "block";
    cargarSeccion(seccion);
  }

  // Cerrar sidebar en móvil
  cerrarSidebarMovil();
}

function cargarSeccion(sec) {
  switch (sec) {
    case "dashboard":    cargarDashboard();    break;
    case "pacientes":    cargarPacientes();    break;
    case "turnos":       cargarTurnos();       break;
    case "asistencia":   cargarAsistencia();   break;
    case "diagnosticos": cargarDiagnosticos(); break;
    case "visitas":      cargarVisitas();      break;
    case "fotobio":      if (window.FotobioController) FotobioController.init(); break;
  }
}

/* ==============================
   SIDEBAR MÓVIL
   ============================== */
function toggleSidebar() {
  document.querySelector(".sidebar").classList.toggle("open");
  document.querySelector(".sidebar-overlay").classList.toggle("show");
}
function cerrarSidebarMovil() {
  document.querySelector(".sidebar").classList.remove("open");
  document.querySelector(".sidebar-overlay").classList.remove("show");
}

/* ==============================
   DASHBOARD
   ============================== */
async function cargarDashboard() {
  try {
    const [turnos, pacientes, visitas] = await Promise.all([
      API.Turnos.dia(),
      API.Pacientes.listar(),
      API.Visitas.listar()
    ]);

    document.getElementById("stat-turnos-hoy").textContent =
      turnos.filter(t => t.estado === "Pendiente").length;
    document.getElementById("stat-asistieron").textContent =
      turnos.filter(t => t.estado === "Asistió").length;
    document.getElementById("stat-pacientes").textContent = pacientes.length;
    document.getElementById("stat-visitas-mes").textContent = visitas.filter(v => {
      const d = new Date(v.fecha_visita);
      const hoyD = new Date();
      return d.getMonth() === hoyD.getMonth() && d.getFullYear() === hoyD.getFullYear();
    }).length;

    // Próximos turnos del día
    const tbody = document.getElementById("dash-turnos-body");
    if (turnos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5">${UI.emptyState("Sin turnos para hoy", "📅")}</td></tr>`;
      return;
    }
    tbody.innerHTML = turnos.slice(0, 8).map(t => `
      <tr>
        <td>${UI.horaStr(t.fecha_hora)}</td>
        <td class="td-name">${t.paciente_nombre}</td>
        <td>${t.paciente_dni || "—"}</td>
        <td>${t.motivo || "—"}</td>
        <td>${UI.badgeTurno(t.estado)}</td>
      </tr>
    `).join("");
  } catch (e) {
    console.error("Error cargando dashboard:", e);
  }
}

/* ==============================
   PACIENTES
   ============================== */
let busqPacienteTimer = null;

async function cargarPacientes(q = "") {
  const tbody = document.getElementById("pac-tbody");
  tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px">${UI.spinner()}</td></tr>`;
  try {
    const data = await API.Pacientes.listar(q);
    AppState.pacientes = data;
    if (data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6">${UI.emptyState("No se encontraron pacientes", "👤")}</td></tr>`;
      return;
    }
    tbody.innerHTML = data.map(p => `
      <tr data-id="${p.id}">
        <td class="td-name">${p.apellido}, ${p.nombre}</td>
        <td>${p.dni}</td>
        <td>${p.telefono || "—"}</td>
        <td>${p.obra_social || "—"}</td>
        <td>${UI.fechaCorta(p.fecha_nacimiento)}</td>
        <td>
          <div class="flex-row">
            <button class="btn btn-sm btn-secondary" onclick="verHistorialPaciente(${p.id},'${p.nombre} ${p.apellido}')">📋 Historial</button>
            <button class="btn btn-sm btn-secondary" onclick="editarPaciente(${p.id})">✏️</button>
            <button class="btn btn-sm btn-danger" onclick="eliminarPaciente(${p.id},'${p.apellido}, ${p.nombre}')">🗑</button>
          </div>
        </td>
      </tr>
    `).join("");
  } catch (e) {
    UI.toast("Error al cargar pacientes: " + e.message, "error");
  }
}

function nuevoPaciente() {
  document.getElementById("form-paciente").reset();
  document.getElementById("pac-modal-id").value = "";
  document.getElementById("pac-modal-title").textContent = "Nuevo Paciente";
  UI.abrirModal("modal-paciente");
}

async function editarPaciente(id) {
  try {
    const p = await API.Pacientes.obtener(id);
    UI.objToForm("form-paciente", p);
    document.getElementById("pac-modal-id").value = id;
    document.getElementById("pac-modal-title").textContent = "Editar Paciente";
    UI.abrirModal("modal-paciente");
  } catch (e) {
    UI.toast("Error al cargar paciente: " + e.message, "error");
  }
}

async function guardarPaciente() {
  const id = document.getElementById("pac-modal-id").value;
  const data = UI.formToObj("form-paciente");
  try {
    if (id) {
      await API.Pacientes.actualizar(id, data);
      UI.toast("Paciente actualizado correctamente", "success");
    } else {
      await API.Pacientes.crear(data);
      UI.toast("Paciente creado correctamente", "success");
    }
    UI.cerrarModal("modal-paciente");
    cargarPacientes();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function eliminarPaciente(id, nombre) {
  if (!confirm(`¿Desactivar paciente "${nombre}"? Esta acción es reversible desde la base de datos.`)) return;
  try {
    await API.Pacientes.eliminar(id);
    UI.toast("Paciente desactivado correctamente", "success");
    cargarPacientes();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function verHistorialPaciente(id, nombre) {
  document.getElementById("hist-titulo").textContent = `Historial — ${nombre}`;
  document.getElementById("hist-body").innerHTML = `<div style="text-align:center;padding:24px">${UI.spinner()}</div>`;
  UI.abrirModal("modal-historial");
  try {
    const visitas = await API.Pacientes.historial(id);
    if (visitas.length === 0) {
      document.getElementById("hist-body").innerHTML = UI.emptyState("Sin visitas registradas", "📋");
      return;
    }
    document.getElementById("hist-body").innerHTML = `
      <div class="timeline">
        ${visitas.map(v => `
          <div class="timeline-item">
            <div class="timeline-dot"></div>
            <div class="timeline-content">
              <div class="timeline-date">${UI.fechaHora(v.fecha_visita)}
                ${v.diag_codigo ? `· <span class="badge badge-blue">${v.diag_codigo}</span>` : ""}
              </div>
              <div class="timeline-title">${v.diag_nombre || v.motivo_consulta || "Visita clínica"}</div>
              <div class="timeline-body">${v.comentario}</div>
              ${v.tratamiento_indicado ? `<div class="timeline-body" style="margin-top:4px;color:#8b92a9">🩺 ${v.tratamiento_indicado}</div>` : ""}
            </div>
          </div>
        `).join("")}
      </div>
    `;
  } catch (e) {
    UI.toast("Error al cargar historial: " + e.message, "error");
  }
}

/* ==============================
   TURNOS
   ============================== */
async function cargarTurnos() {
  const fecha = document.getElementById("turnos-fecha")?.value || hoy();
  AppState.fechaTurnos = fecha;
  const tbody = document.getElementById("turnos-tbody");
  tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px">${UI.spinner()}</td></tr>`;
  try {
    const data = await API.Turnos.dia(fecha);
    AppState.turnos = data;
    if (data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6">${UI.emptyState("No hay turnos para esta fecha", "📅")}</td></tr>`;
      return;
    }
    tbody.innerHTML = data.map(t => `
      <tr>
        <td>${UI.horaStr(t.fecha_hora)}</td>
        <td class="td-name">${t.paciente_nombre}</td>
        <td>${t.paciente_dni || "—"}</td>
        <td>${t.motivo || "—"}</td>
        <td>${UI.badgeTurno(t.estado)}</td>
        <td>
          <div class="flex-row">
            <button class="btn btn-sm btn-secondary" onclick="editarTurno(${t.id})">✏️</button>
            <button class="btn btn-sm btn-danger" onclick="cancelarTurno(${t.id})">⊘</button>
          </div>
        </td>
      </tr>
    `).join("");
  } catch (e) {
    UI.toast("Error al cargar turnos: " + e.message, "error");
  }
}

async function abrirModalTurno() {
  document.getElementById("form-turno").reset();
  document.getElementById("turno-modal-id").value = "";
  document.getElementById("turno-modal-title").textContent = "Nuevo Turno";
  // Cargar select de pacientes
  const pacs = await API.Pacientes.listar();
  UI.llenarSelect("turno-paciente", pacs, "id",
    p => `${p.apellido}, ${p.nombre} — DNI ${p.dni}`,
    "Seleccionar paciente..."
  );
  UI.abrirModal("modal-turno");
}

async function editarTurno(id) {
  try {
    const t = await API.Turnos.obtener(id);
    const pacs = await API.Pacientes.listar();
    UI.llenarSelect("turno-paciente", pacs, "id",
      p => `${p.apellido}, ${p.nombre} — DNI ${p.dni}`,
      "Seleccionar paciente..."
    );
    document.getElementById("turno-modal-id").value = id;
    document.getElementById("turno-modal-title").textContent = "Editar Turno";
    UI.objToForm("form-turno", { ...t, paciente_id: t.paciente_id || "" });
    document.getElementById("turno-paciente").value = t.paciente_id;
    UI.abrirModal("modal-turno");
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function guardarTurno() {
  const id = document.getElementById("turno-modal-id").value;
  const data = UI.formToObj("form-turno");
  data.paciente_id = document.getElementById("turno-paciente").value;
  if (!data.paciente_id) { UI.toast("Debe seleccionar un paciente", "error"); return; }
  if (!data.fecha_hora)  { UI.toast("Debe indicar la fecha y hora del turno", "error"); return; }
  try {
    if (id) {
      await API.Turnos.actualizar(id, data);
      UI.toast("Turno actualizado correctamente", "success");
    } else {
      await API.Turnos.crear(data);
      UI.toast("Turno creado correctamente", "success");
    }
    UI.cerrarModal("modal-turno");
    cargarTurnos();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function cancelarTurno(id) {
  if (!confirm("¿Cancelar este turno?")) return;
  try {
    await API.Turnos.cancelar(id);
    UI.toast("Turno cancelado", "success");
    cargarTurnos();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

/* ==============================
   ASISTENCIA
   ============================== */
async function cargarAsistencia() {
  const fecha = document.getElementById("asist-fecha")?.value || hoy();
  const tbody = document.getElementById("asist-tbody");
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px">${UI.spinner()}</td></tr>`;
  try {
    const data = await API.Turnos.dia(fecha);
    if (data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5">${UI.emptyState("No hay turnos para esta fecha", "📅")}</td></tr>`;
      return;
    }
    tbody.innerHTML = data.map(t => `
      <tr>
        <td>${UI.horaStr(t.fecha_hora)}</td>
        <td class="td-name">${t.paciente_nombre}</td>
        <td>${t.motivo || "—"}</td>
        <td>${UI.badgeTurno(t.estado)}</td>
        <td>
          <div class="flex-row">
            ${t.estado === "Pendiente" ? `
              <button class="btn btn-sm btn-success" onclick="registrarAsistencia(${t.id},'Asistió')">✓ Asistió</button>
              <button class="btn btn-sm btn-danger" onclick="registrarAsistencia(${t.id},'Ausente')">✗ Ausente</button>
            ` : `<span class="text-muted">Registrado</span>`}
          </div>
        </td>
      </tr>
    `).join("");
  } catch (e) {
    UI.toast("Error al cargar asistencia: " + e.message, "error");
  }
}

async function registrarAsistencia(id, estado) {
  try {
    await API.Turnos.asistencia(id, { estado });
    UI.toast(`Asistencia registrada: ${estado}`, "success");
    cargarAsistencia();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

/* ==============================
   DIAGNÓSTICOS
   ============================== */
async function cargarDiagnosticos(q = "") {
  const tbody = document.getElementById("diag-tbody");
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px">${UI.spinner()}</td></tr>`;
  try {
    const data = await API.Diagnosticos.listar(q, false);
    AppState.diagnosticos = data;
    if (data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5">${UI.emptyState("No se encontraron diagnósticos", "🏷️")}</td></tr>`;
      return;
    }
    tbody.innerHTML = data.map(d => `
      <tr>
        <td><code style="color:var(--accent);font-size:0.8rem">${d.codigo}</code></td>
        <td class="td-name">${d.nombre}</td>
        <td>${d.categoria || "—"}</td>
        <td>${UI.badgeActivo(d.activo)}</td>
        <td>
          <div class="flex-row">
            <button class="btn btn-sm btn-secondary" onclick="editarDiagnostico(${d.id})">✏️ Editar</button>
            <button class="btn btn-sm btn-danger" onclick="eliminarDiagnostico(${d.id},'${d.nombre}')">🗑</button>
          </div>
        </td>
      </tr>
    `).join("");
  } catch (e) {
    UI.toast("Error al cargar diagnósticos: " + e.message, "error");
  }
}

function nuevoDiagnostico() {
  document.getElementById("form-diagnostico").reset();
  document.getElementById("diag-modal-id").value = "";
  document.getElementById("diag-modal-title").textContent = "Nuevo Diagnóstico";
  UI.abrirModal("modal-diagnostico");
}

async function editarDiagnostico(id) {
  try {
    const d = await API.Diagnosticos.obtener(id);
    UI.objToForm("form-diagnostico", d);
    document.getElementById("diag-activo").checked = !!d.activo;
    document.getElementById("diag-modal-id").value = id;
    document.getElementById("diag-modal-title").textContent = "Editar Diagnóstico";
    UI.abrirModal("modal-diagnostico");
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function guardarDiagnostico() {
  const id = document.getElementById("diag-modal-id").value;
  const data = UI.formToObj("form-diagnostico");
  data.activo = document.getElementById("diag-activo").checked;
  try {
    if (id) {
      await API.Diagnosticos.actualizar(id, data);
      UI.toast("Diagnóstico actualizado", "success");
    } else {
      await API.Diagnosticos.crear(data);
      UI.toast("Diagnóstico creado", "success");
    }
    UI.cerrarModal("modal-diagnostico");
    cargarDiagnosticos();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function eliminarDiagnostico(id, nombre) {
  if (!confirm(`¿Desactivar diagnóstico "${nombre}"?`)) return;
  try {
    await API.Diagnosticos.eliminar(id);
    UI.toast("Diagnóstico desactivado", "success");
    cargarDiagnosticos();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

/* ==============================
   VISITAS
   ============================== */
async function cargarVisitas() {
  const tbody = document.getElementById("vis-tbody");
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:24px">${UI.spinner()}</td></tr>`;
  try {
    const data = await API.Visitas.listar();
    if (data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5">${UI.emptyState("No hay visitas registradas", "🩺")}</td></tr>`;
      return;
    }
    tbody.innerHTML = data.slice(0, 50).map(v => `
      <tr>
        <td>${UI.fechaHora(v.fecha_visita)}</td>
        <td class="td-name">${v.paciente_nombre}</td>
        <td>${v.diag_nombre ? `<span class="badge badge-blue">${v.diag_codigo}</span> ${v.diag_nombre}` : "—"}</td>
        <td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${v.comentario}">${v.comentario}</td>
        <td><button class="btn btn-sm btn-secondary" onclick="editarVisita(${v.id})">✏️</button></td>
      </tr>
    `).join("");
  } catch (e) {
    UI.toast("Error al cargar visitas: " + e.message, "error");
  }
}

async function abrirModalVisita() {
  document.getElementById("form-visita").reset();
  document.getElementById("vis-modal-id").value = "";
  document.getElementById("vis-modal-title").textContent = "Registrar Visita";

  // Cargar selects
  const [pacs, diags] = await Promise.all([API.Pacientes.listar(), API.Diagnosticos.listar()]);
  UI.llenarSelect("vis-paciente", pacs, "id",
    p => `${p.apellido}, ${p.nombre} — DNI ${p.dni}`, "Seleccionar paciente...");
  UI.llenarSelect("vis-diagnostico", diags, "id",
    d => `[${d.codigo}] ${d.nombre}`, "Sin diagnóstico");
  UI.abrirModal("modal-visita");
}

async function editarVisita(id) {
  try {
    const v = await API.Visitas.obtener(id);
    const [pacs, diags] = await Promise.all([API.Pacientes.listar(), API.Diagnosticos.listar()]);
    UI.llenarSelect("vis-paciente", pacs, "id",
      p => `${p.apellido}, ${p.nombre} — DNI ${p.dni}`, "Seleccionar paciente...");
    UI.llenarSelect("vis-diagnostico", diags, "id",
      d => `[${d.codigo}] ${d.nombre}`, "Sin diagnóstico");
    document.getElementById("vis-modal-id").value = id;
    document.getElementById("vis-modal-title").textContent = "Editar Visita";
    UI.objToForm("form-visita", v);
    document.getElementById("vis-paciente").value = v.paciente_id;
    document.getElementById("vis-diagnostico").value = v.diagnostico_id || "";
    UI.abrirModal("modal-visita");
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

async function guardarVisita() {
  const id = document.getElementById("vis-modal-id").value;
  const data = UI.formToObj("form-visita");
  data.paciente_id = document.getElementById("vis-paciente").value;
  data.diagnostico_id = document.getElementById("vis-diagnostico").value || null;
  if (!data.paciente_id) { UI.toast("Debe seleccionar un paciente", "error"); return; }
  if (!data.comentario)  { UI.toast("El comentario clínico es obligatorio", "error"); return; }
  try {
    if (id) {
      await API.Visitas.actualizar(id, data);
      UI.toast("Visita actualizada correctamente", "success");
    } else {
      await API.Visitas.crear(data);
      UI.toast("Visita registrada correctamente", "success");
    }
    UI.cerrarModal("modal-visita");
    cargarVisitas();
  } catch (e) {
    UI.toast("Error: " + e.message, "error");
  }
}

/* ==============================
   INICIALIZACIÓN
   ============================== */
document.addEventListener("DOMContentLoaded", () => {
  // Setear fechas de hoy en inputs de fecha
  const hoyStr = hoy();
  ["turnos-fecha", "asist-fecha"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = hoyStr;
  });

  // Busqueda en tiempo real de pacientes
  const busqPac = document.getElementById("busq-pacientes");
  if (busqPac) {
    busqPac.addEventListener("input", () => {
      clearTimeout(busqPacienteTimer);
      busqPacienteTimer = setTimeout(() => cargarPacientes(busqPac.value), 350);
    });
  }

  // Búsqueda de diagnósticos
  const busqDiag = document.getElementById("busq-diagnosticos");
  if (busqDiag) {
    busqDiag.addEventListener("input", () => {
      clearTimeout(busqPacienteTimer);
      busqPacienteTimer = setTimeout(() => cargarDiagnosticos(busqDiag.value), 350);
    });
  }

  // Cambio de fecha en turnos
  const fechaTurnos = document.getElementById("turnos-fecha");
  if (fechaTurnos) fechaTurnos.addEventListener("change", cargarTurnos);

  // Cambio de fecha en asistencia
  const fechaAsist = document.getElementById("asist-fecha");
  if (fechaAsist) fechaAsist.addEventListener("change", cargarAsistencia);

  // Navegar al dashboard inicial
  navegar("dashboard");
});


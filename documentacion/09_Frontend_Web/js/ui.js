/**
 * ui.js — Helpers de UI reutilizables para FotoBioPremium
 * Modales, alertas, formatos de fecha, badges de estado.
 */

/* ---- Formato de fecha/hora ---- */
const UI = {

  fechaCorta(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
  },

  fechaHora(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    return d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" })
      + " " + d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  },

  horaStr(isoStr) {
    if (!isoStr) return "—";
    const d = new Date(isoStr);
    return d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  },

  /* ---- Badges de estado de turno ---- */
  badgeTurno(estado) {
    const map = {
      "Pendiente":    ["badge-blue",   "🕐"],
      "Asistió":      ["badge-green",  "✓"],
      "Ausente":      ["badge-red",    "✗"],
      "Cancelado":    ["badge-gray",   "⊘"],
      "Reprogramado": ["badge-yellow", "↺"]
    };
    const [cls, ico] = map[estado] || ["badge-gray", "?"];
    return `<span class="badge ${cls}">${ico} ${estado}</span>`;
  },

  /* ---- Badge activo/inactivo ---- */
  badgeActivo(activo) {
    return activo
      ? `<span class="badge badge-green">Activo</span>`
      : `<span class="badge badge-gray">Inactivo</span>`;
  },

  /* ---- Spinner de carga ---- */
  spinner() {
    return `<span class="spinner"></span>`;
  },

  /* ---- Estado vacío ---- */
  emptyState(msg = "Sin resultados", icon = "🗂️") {
    return `<div class="empty-state"><div class="empty-icon">${icon}</div>${msg}</div>`;
  },

  /* ---- Alerta temporal ---- */
  toast(msg, tipo = "success", duracion = 3200) {
    let toast = document.getElementById("app-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "app-toast";
      toast.style.cssText = `
        position:fixed;bottom:24px;right:24px;z-index:9999;
        display:none;padding:12px 18px;border-radius:8px;
        font-size:0.86rem;font-weight:500;
        box-shadow:0 4px 24px rgba(0,0,0,0.5);
        max-width:340px;line-height:1.4;
        animation: slideUp 0.2s ease;
      `;
      document.body.appendChild(toast);
    }
    const styles = {
      success: "background:#0d2e22;color:#2dd4a0;border:1px solid #2dd4a0",
      error:   "background:#2e0d0d;color:#ef4444;border:1px solid #ef4444",
      info:    "background:#0d1a2e;color:#4f8ef7;border:1px solid #4f8ef7"
    };
    toast.style.cssText += ";" + (styles[tipo] || styles.info) + ";display:block";
    toast.textContent = msg;
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.display = "none"; }, duracion);
  },

  /* ---- Modal genérico ---- */
  abrirModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("show");
  },
  cerrarModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("show");
  },
  cerrarTodosModales() {
    document.querySelectorAll(".modal-backdrop.show").forEach(m => m.classList.remove("show"));
  },

  /* ---- Cargar opciones en un <select> ---- */
  llenarSelect(selectId, items, valueKey, labelFn, placeholder = "Seleccionar...") {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    sel.innerHTML = `<option value="">${placeholder}</option>` +
      items.map(it => `<option value="${it[valueKey]}">${labelFn(it)}</option>`).join("");
  },

  /* ---- Leer formulario como objeto ---- */
  formToObj(formId) {
    const form = document.getElementById(formId);
    if (!form) return {};
    const data = {};
    new FormData(form).forEach((val, key) => {
      data[key] = val.trim() === "" ? null : val.trim();
    });
    return data;
  },

  /* ---- Poblar formulario con datos ---- */
  objToForm(formId, obj) {
    const form = document.getElementById(formId);
    if (!form) return;
    Object.entries(obj).forEach(([k, v]) => {
      const el = form.elements[k];
      if (!el || v === null || v === undefined) return;
      if (el.tagName === "TEXTAREA" || el.type === "text" || el.type === "email"
        || el.type === "tel" || el.type === "date" || el.type === "datetime-local"
        || el.tagName === "SELECT") {
        // Ajustar datetime-local si viene con 'T'
        if (el.type === "datetime-local" && typeof v === "string") {
          el.value = v.slice(0, 16);
        } else if (el.type === "date" && typeof v === "string") {
          el.value = v.slice(0, 10);
        } else {
          el.value = v;
        }
      } else if (el.type === "checkbox") {
        el.checked = !!v;
      }
    });
  }
};

window.UI = UI;

/* Cerrar modales al hacer click en el backdrop */
document.addEventListener("click", e => {
  if (e.target.classList.contains("modal-backdrop")) {
    e.target.classList.remove("show");
  }
});


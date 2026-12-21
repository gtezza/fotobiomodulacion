/**
 * api.js — Cliente HTTP centralizado para FotoBioPremium
 * Todas las llamadas al backend Flask pasan por este módulo.
 */

const API_BASE = "";   // mismo origen — Flask sirve el HTML

const api = {
  async request(method, path, body = null) {
    const opts = {
      method,
      headers: { "Content-Type": "application/json" }
    };
    if (body !== null) opts.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  },
  get: (path)        => api.request("GET", path),
  post: (path, body) => api.request("POST", path, body),
  put: (path, body)  => api.request("PUT", path, body),
  patch: (path, body)=> api.request("PATCH", path, body),
  del: (path)        => api.request("DELETE", path)
};

// ---- Pacientes ----
const Pacientes = {
  listar: (q = "")       => api.get(`/api/pacientes/${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  obtener: (id)          => api.get(`/api/pacientes/${id}`),
  historial: (id)        => api.get(`/api/pacientes/${id}/historial`),
  crear: (data)          => api.post("/api/pacientes/", data),
  actualizar: (id, data) => api.put(`/api/pacientes/${id}`, data),
  eliminar: (id)         => api.del(`/api/pacientes/${id}`)
};

// ---- Diagnósticos ----
const Diagnosticos = {
  listar: (q = "", soloActivos = true) =>
    api.get(`/api/diagnosticos/?activos=${soloActivos}&q=${encodeURIComponent(q)}`),
  obtener: (id)          => api.get(`/api/diagnosticos/${id}`),
  crear: (data)          => api.post("/api/diagnosticos/", data),
  actualizar: (id, data) => api.put(`/api/diagnosticos/${id}`, data),
  eliminar: (id)         => api.del(`/api/diagnosticos/${id}`)
};

// ---- Turnos ----
const Turnos = {
  listar: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/api/turnos/${qs ? "?" + qs : ""}`);
  },
  dia: (fecha = "")       => api.get(`/api/turnos/dia${fecha ? "?fecha=" + fecha : ""}`),
  obtener: (id)           => api.get(`/api/turnos/${id}`),
  crear: (data)           => api.post("/api/turnos/", data),
  actualizar: (id, data)  => api.put(`/api/turnos/${id}`, data),
  asistencia: (id, data)  => api.patch(`/api/turnos/${id}/asistencia`, data),
  cancelar: (id)          => api.del(`/api/turnos/${id}`)
};

// ---- Visitas ----
const Visitas = {
  listar: (paciente_id = null) =>
    api.get(`/api/visitas/${paciente_id ? "?paciente_id=" + paciente_id : ""}`),
  obtener: (id)           => api.get(`/api/visitas/${id}`),
  crear: (data)           => api.post("/api/visitas/", data),
  actualizar: (id, data)  => api.put(`/api/visitas/${id}`, data)
};

// ---- Fotobiomodulación (ESP32) ----
const Fotobio = {
  obtenerEstado: ()      => api.get("/api/fotobio/estado"),
  configurar: (data)     => api.post("/api/fotobio/config", data),
  iniciar: (data = {})   => api.post("/api/fotobio/iniciar", data),
  detener: ()            => api.post("/api/fotobio/detener"),
  osciloscopio: ()       => api.get("/api/fotobio/osciloscopio")
};

window.API = { Pacientes, Diagnosticos, Turnos, Visitas, Fotobio };


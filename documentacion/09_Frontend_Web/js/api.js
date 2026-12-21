/**
api.js — Cliente HTTP centralizado para FotoBioPremium
Modo dual: Flask (mismo origen) + ESP32 directo (IP configurable)
*/
const API_BASE = "";   // Flask (mismo origen)
const ESP32_BASE = "http://192.168.1.150";  // ESP32 directo (default)

const api = {
  async request(method, path, body = null, base = API_BASE) {
    const opts = {
      method,
      headers: { "Content-Type": "application/json" }
    };
    if (body !== null) opts.body = JSON.stringify(body);
    const res = await fetch(base + path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    return data;
  },
  get: (path, base = API_BASE) => api.request("GET", path, null, base),
  post: (path, body, base = API_BASE) => api.request("POST", path, body, base),
  put: (path, body) => api.request("PUT", path, body),
  patch: (path, body) => api.request("PATCH", path, body),
  del: (path) => api.request("DELETE", path)
};

// ---- Pacientes ----
const Pacientes = {
  listar: (q = "") => api.get(`/api/pacientes/${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  obtener: (id) => api.get(`/api/pacientes/${id}`),
  historial: (id) => api.get(`/api/pacientes/${id}/historial`),
  crear: (data) => api.post("/api/pacientes/", data),
  actualizar: (id, data) => api.put(`/api/pacientes/${id}`, data),
  eliminar: (id) => api.del(`/api/pacientes/${id}`)
};

// ---- Diagnósticos ----
const Diagnosticos = {
  listar: (q = "", soloActivos = true) =>
    api.get(`/api/diagnosticos/?activos=${soloActivos}&q=${encodeURIComponent(q)}`),
  obtener: (id) => api.get(`/api/diagnosticos/${id}`),
  crear: (data) => api.post("/api/diagnosticos/", data),
  actualizar: (id, data) => api.put(`/api/diagnosticos/${id}`, data),
  eliminar: (id) => api.del(`/api/diagnosticos/${id}`)
};

// ---- Turnos ----
const Turnos = {
  listar: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/api/turnos/${qs ? "?" + qs : ""}`);
  },
  dia: (fecha = "") => api.get(`/api/turnos/dia${fecha ? "?fecha=" + fecha : ""}`),
  obtener: (id) => api.get(`/api/turnos/${id}`),
  crear: (data) => api.post("/api/turnos/", data),
  actualizar: (id, data) => api.put(`/api/turnos/${id}`, data),
  asistencia: (id, data) => api.patch(`/api/turnos/${id}/asistencia`, data),
  cancelar: (id) => api.del(`/api/turnos/${id}`)
};

// ---- Visitas ----
const Visitas = {
  listar: (paciente_id = null) =>
    api.get(`/api/visitas/${paciente_id ? "?paciente_id=" + paciente_id : ""}`),
  obtener: (id) => api.get(`/api/visitas/${id}`),
  crear: (data) => api.post("/api/visitas/", data),
  actualizar: (id, data) => api.put(`/api/visitas/${id}`, data)
};

// ---- Fotobiomodulación (ESP32 directo, base configurable) ----
const Fotobio = {
  _base: ESP32_BASE,
  setBase: (url) => { Fotobio._base = url; },
  obtenerEstado: () => api.get("/api/fotobio/estado", Fotobio._base),
  configurar: (data) => api.post("/api/fotobio/config", data, Fotobio._base),
  iniciar: (data = {}) => api.post("/api/fotobio/iniciar", data, Fotobio._base),
  detener: () => api.post("/api/fotobio/detener", null, Fotobio._base),
  osciloscopio: () => api.get("/api/fotobio/osciloscopio", Fotobio._base)
};

window.API = { Pacientes, Diagnosticos, Turnos, Visitas, Fotobio };
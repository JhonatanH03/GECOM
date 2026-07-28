// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyCoJ_1CWWVkPQsTTYby8nsUKAQrK1bY26I",
  authDomain: "gecom-a721e.firebaseapp.com",
  projectId: "gecom-a721e",
  storageBucket: "gecom-a721e.firebasestorage.app",
  messagingSenderId: "1058349745158",
  appId: "1:1058349745158:web:924e4b88bcc538598e2f87"
};

const app = firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(app);
const db = firebase.firestore(app);
const uid = localStorage.getItem("uid");
const rolLocal = localStorage.getItem("rol");
const alertContainer = document.getElementById("alertContainer");
const modalAlertContainer = document.getElementById("modalAlertContainer");
const juntasBody = document.getElementById("juntasBody");
const form = document.getElementById("formCrearJunta");
const modalElement = document.getElementById("modalCrearJunta");
const modal = new bootstrap.Modal(modalElement);
const modalTitle = document.getElementById("modalCrearJuntaLabel");
const submitBtn = document.getElementById("submitBtn");
const juntaIdInput = document.getElementById("juntaId");
const passwordField = document.getElementById("passwordField");
const usuarioInput = document.getElementById("usuario");
const JUNTA_USUARIO_PREFIX = "jvl_";
const actionModalElement = document.getElementById("modalAccionesJunta");
const actionModal = actionModalElement ? new bootstrap.Modal(actionModalElement) : null;
const actionJuntaIdInput = document.getElementById("actionJuntaId");
const actionJuntaNombre = document.getElementById("actionJuntaNombre");
let provinciaAyuntamiento = null;
let municipioAyuntamiento = null;
const municipiosSelect = document.getElementById("municipio");
const provinciaSelect = document.getElementById("provincia");

function openActionModal(id, nombre) {
  if (!actionModal || !actionJuntaIdInput || !actionJuntaNombre) return;
  actionJuntaIdInput.value = id || "";
  actionJuntaNombre.textContent = nombre || "-";
  actionModal.show();
}

function usuarioAEmailInterno(usuario) {
  return String(usuario || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "") + "@gecom.internal";
}

function asegurarPrefijoUsuario(usuario, prefijo) {
  const normalizado = String(usuario || "").trim().toLowerCase();
  if (!normalizado) return prefijo;
  return normalizado.startsWith(prefijo) ? normalizado : `${prefijo}${normalizado}`;
}

function inicializarUsuarioConPrefijo() {
  if (!usuarioInput || juntaIdInput.value) return;
  usuarioInput.value = asegurarPrefijoUsuario(usuarioInput.value, JUNTA_USUARIO_PREFIX);
}

function protegerPrefijoUsuario() {
  if (!usuarioInput) return;

  usuarioInput.addEventListener("input", () => {
    if (juntaIdInput.value) return;
    const valorActual = usuarioInput.value;
    const valorConPrefijo = asegurarPrefijoUsuario(valorActual, JUNTA_USUARIO_PREFIX);
    if (valorActual !== valorConPrefijo) {
      const cursor = usuarioInput.selectionStart || valorConPrefijo.length;
      usuarioInput.value = valorConPrefijo;
      const nuevaPosicion = Math.max(JUNTA_USUARIO_PREFIX.length, cursor);
      usuarioInput.setSelectionRange(nuevaPosicion, nuevaPosicion);
    }
  });

  usuarioInput.addEventListener("keydown", (event) => {
    if (juntaIdInput.value) return;
    const cursor = usuarioInput.selectionStart || 0;
    const seleccion = (usuarioInput.selectionEnd || 0) - cursor;
    const quiereBorrarPrefijo =
      (event.key === "Backspace" && cursor <= JUNTA_USUARIO_PREFIX.length && seleccion === 0) ||
      (event.key === "Delete" && cursor < JUNTA_USUARIO_PREFIX.length);
    if (quiereBorrarPrefijo) {
      event.preventDefault();
    }
  });

  usuarioInput.addEventListener("focus", () => {
    if (juntaIdInput.value) return;
    inicializarUsuarioConPrefijo();
  });
}

function formatearCedulaInput(event) {
  let digits = event.target.value.replace(/\D/g, "").slice(0, 11);
  let formatted = "";
  if (digits.length > 0) formatted += digits.slice(0, 3);
  if (digits.length > 3) formatted += `-${digits.slice(3, 10)}`;
  if (digits.length > 10) formatted += `-${digits.slice(10)}`;
  event.target.value = formatted;
}

function generarContrasenaTemporal(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const cryptoApi = window.crypto || window.msCrypto;
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
    const values = new Uint32Array(length);
    cryptoApi.getRandomValues(values);
    return Array.from(values, (v) => chars[v % chars.length]).join("");
  }
  return Array.from({ length }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

async function cargarMunicipiosDesdeFirestore(provincia, municipioSeleccionado = "") {
  if (!municipiosSelect) return;

  municipiosSelect.innerHTML = '<option value="" selected>Cargando municipios...</option>';

  if (!provincia) {
    municipiosSelect.innerHTML = '<option value="" selected>Seleccionar municipio</option>';
    return;
  }

  try {
    let municipios = [];

    const docSnap = await db.collection("provincias").doc(provincia).get();
    if (docSnap.exists) {
      const data = docSnap.data() || {};
      if (Array.isArray(data.municipios)) {
        municipios = data.municipios;
      }
    }

    if (municipios.length === 0) {
      const querySnap = await db.collection("provincias").where("nombre", "==", provincia).limit(1).get();
      if (!querySnap.empty) {
        const data = querySnap.docs[0].data() || {};
        if (Array.isArray(data.municipios)) {
          municipios = data.municipios;
        }
      }
    }

    municipiosSelect.innerHTML = '<option value="" selected>Seleccionar municipio</option>';

    municipios.forEach((municipio) => {
      const opt = document.createElement("option");
      opt.value = municipio;
      opt.textContent = municipio;
      municipiosSelect.appendChild(opt);
    });

    if (municipioSeleccionado) {
      const existe = municipios.some((m) => m === municipioSeleccionado);
      if (!existe) {
        const opt = document.createElement("option");
        opt.value = municipioSeleccionado;
        opt.textContent = municipioSeleccionado;
        municipiosSelect.appendChild(opt);
      }
      municipiosSelect.value = municipioSeleccionado;
    }
  } catch (error) {
    console.error("Error al cargar municipios desde Firestore:", error);
    municipiosSelect.innerHTML = '<option value="" selected>Error al cargar municipios</option>';
  }
}

function esMismaUbicacion(data) {
  if (rolLocal !== "ayuntamiento") return true;
  return (
    (data.provincia || "") === (provinciaAyuntamiento || "") &&
    (data.municipio || "") === (municipioAyuntamiento || "")
  );
}

async function bloquearUbicacionAyuntamiento() {
  if (rolLocal !== "ayuntamiento" || !provinciaAyuntamiento || !municipioAyuntamiento) return;
  if (!provinciaSelect || !municipiosSelect) return;

  provinciaSelect.innerHTML = `<option value="${provinciaAyuntamiento}" selected>${provinciaAyuntamiento}</option>`;
  provinciaSelect.disabled = true;

  await cargarMunicipiosDesdeFirestore(provinciaAyuntamiento, municipioAyuntamiento);
  municipiosSelect.disabled = true;
}

window.addEventListener("DOMContentLoaded", async () => {
  if (!uid || !rolLocal) {
    window.location.href = "index.html";
    return;
  }
  try {
    let collectionName = "";
    if (rolLocal === "ayuntamiento") {
      collectionName = "Ayuntamientos";
    } else if (rolLocal === "admin") {
      collectionName = "Administradores";
    } else {
      window.location.href = "dashboard.html";
      return;
    }
    const usuarioDoc = await db.collection(collectionName).doc(uid).get();
    if (!usuarioDoc.exists) {
      window.location.href = "dashboard.html";
      return;
    }
    if (rolLocal === "ayuntamiento") {
      const data = usuarioDoc.data() || {};
      provinciaAyuntamiento = data.provincia || null;
      municipioAyuntamiento = data.municipio || null;
      await bloquearUbicacionAyuntamiento();
    }
    await cargarJuntas();
  } catch (error) {
    console.error("Error al validar acceso:", error);
    window.location.href = "index.html";
  }
  
  modalElement.addEventListener("hide.bs.modal", () => {
    form.reset();
    juntaIdInput.value = "";
    modalTitle.textContent = "Crear Junta de Vecinos";
    submitBtn.textContent = "Guardar";
    passwordField.style.display = "block";
    inicializarUsuarioConPrefijo();
    clearModalAlert();
  });

  modalElement.addEventListener("show.bs.modal", async () => {
    inicializarUsuarioConPrefijo();
    if (rolLocal === "ayuntamiento") {
      await bloquearUbicacionAyuntamiento();
      return;
    }
    await cargarMunicipiosDesdeFirestore(provinciaSelect ? provinciaSelect.value : "");
  });

  protegerPrefijoUsuario();

  const cedulaInput = document.getElementById("cedula");
  if (cedulaInput) {
    cedulaInput.placeholder = "000-0000000-0";
    cedulaInput.maxLength = 13;
    cedulaInput.addEventListener("input", formatearCedulaInput);
  }

  juntasBody.addEventListener("click", (event) => {
    const btn = event.target.closest(".gecom-open-actions-btn");
    if (!btn || rolLocal !== "ayuntamiento") return;
    const id = btn.dataset.id || "";
    const nombre = decodeURIComponent(btn.dataset.nombre || "");
    openActionModal(id, nombre);
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearModalAlert();
  
  const juntaId = juntaIdInput.value;
  const nombre = document.getElementById("nombre").value.trim();
  const usuarioIngresado = document.getElementById("usuario").value.trim();
  const usuario = juntaId
    ? usuarioIngresado
    : asegurarPrefijoUsuario(usuarioIngresado, JUNTA_USUARIO_PREFIX);
  const emailInterno = usuarioAEmailInterno(usuario);
  const telefono = document.getElementById("telefono").value.trim();
  const comunidad = document.getElementById("comunidad").value.trim();
  const provincia = document.getElementById("provincia").value;
  const municipio = document.getElementById("municipio").value;
  const provinciaFinal = rolLocal === "ayuntamiento" ? (provinciaAyuntamiento || "") : provincia;
  const municipioFinal = rolLocal === "ayuntamiento" ? (municipioAyuntamiento || "") : municipio;
  const cedula = document.getElementById("cedula").value.trim();
  
  if (!nombre || !usuario || !telefono || !comunidad || !provinciaFinal || !municipioFinal) {
    showModalAlert("Todos los campos son obligatorios.", "danger");
    return;
  }
  
  const telefonoValido = /^1-\d{3}-\d{3}-\d{4}$/;
  if (!telefonoValido.test(telefono)) {
    showModalAlert("El teléfono debe tener el formato 1-000-000-0000.", "danger");
    return;
  }

  const cedulaValido = /^\d{3}-\d{7}-\d$/;
  if (cedula && !cedulaValido.test(cedula)) {
    showModalAlert("La cédula debe tener el formato 000-0000000-0.", "danger");
    return;
  }

  const usuarioNormalizado = usuario.toLowerCase();
  
  try {
    if (juntaId) {
      const previoDoc = await db.collection("JuntasDeVecinos").doc(juntaId).get();
      const previoData = previoDoc.exists ? (previoDoc.data() || {}) : {};
      // Editar junta existente - no cambiar usuario
      const juntaData = {
        nombre,
        usuario,
        telefono,
        comunidad,
        provincia: provinciaFinal,
        municipio: municipioFinal,
        cedula
      };
      await db.collection("JuntasDeVecinos").doc(juntaId).set(juntaData, { merge: true });
      showAlert("Junta actualizada correctamente.", "success");
    } else {
      const duplicadoSnap = await db.collection("JuntasDeVecinos")
        .where("usuario", "==", usuarioNormalizado)
        .limit(1)
        .get();
      if (!duplicadoSnap.empty) {
        showModalAlert("Ya existe un usuario con ese nombre y ese rol.", "danger");
        return;
      }

      // Crear nueva junta via backend (Admin SDK, sin cambiar la sesión activa).
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(window.gecomBuildBackendUrl("/api/juntas/crear"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ nombre, usuario: usuarioNormalizado, telefono, comunidad, provincia: provinciaFinal, municipio: municipioFinal, cedula })
      });

      const responseData = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (responseData.error?.code === "already-exists") {
          showModalAlert("Ya existe un usuario con ese nombre y ese rol.", "danger");
          return;
        }
        throw new Error(responseData.error?.message || "Error al crear la junta.");
      }

      const { contrasenaTemporal } = responseData;
      showAlert(`Junta creada correctamente. Usuario: ${usuario}, Contraseña temporal: ${contrasenaTemporal}`, "success");
    }
    
    form.reset();
    juntaIdInput.value = "";
    modal.hide();
    await cargarJuntas();
  } catch (error) {
    console.error("ERROR:", error);
    if (error.code === "auth/weak-password") {
      showModalAlert("Error con la contraseña temporal. Contacta al administrador.", "danger");
    } else {
      showModalAlert(error.message || "Ocurrió un error.", "danger");
    }
  }
});

async function cargarJuntas() {
  const _skRow7 = `<tr class="skeleton-row">
    <td><span class="skeleton-cell skeleton-wide"></span></td>
    <td><span class="skeleton-cell skeleton-medium"></span></td>
    <td><span class="skeleton-cell skeleton-wide"></span></td>
    <td><span class="skeleton-cell skeleton-narrow"></span></td>
    <td><span class="skeleton-cell skeleton-medium"></span></td>
    <td><span class="skeleton-cell skeleton-medium"></span></td>
    <td><span class="skeleton-cell skeleton-pill"></span></td>
  </tr>`;
  juntasBody.innerHTML = _skRow7.repeat(5);
  try {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error("Sesión no válida.");
    }

    const idToken = await currentUser.getIdToken(true);
    const response = await fetch(window.gecomBuildBackendUrl("/api/juntas/listar"), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${idToken}`
      }
    });

    const responseData = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(responseData.error?.message || "No se pudo cargar la lista.");
      error.code = responseData.error?.code || "request-failed";
      throw error;
    }

    const juntas = Array.isArray(responseData.juntas) ? responseData.juntas : [];

    if (!juntas.length) {
      juntasBody.innerHTML = '<tr class="table-feedback-row"><td colspan="7"><div class="empty-state">No hay juntas registradas en tu alcance.</div></td></tr>';
      return;
    }

    juntasBody.innerHTML = "";
    juntas.forEach((data) => {
      const label = data.estado ? "Activa" : "Inactiva";
      const estadoClass = data.estado ? "status-resuelta" : "status-pendiente";
      const chipIcon = data.estado ? "bi-check-circle-fill" : "bi-x-circle-fill";
      const accionesHtml = rolLocal === "ayuntamiento"
        ? `<button
              class="btn btn-sm gecom-action-menu-btn gecom-open-actions-btn"
              type="button"
              data-id="${escapeHtml(data.id)}"
              data-nombre="${encodeURIComponent(data.nombre || "")}">
              <i class="bi bi-three-dots-vertical"></i>
            </button>`
        : `<div class="dropdown">
            <button class="btn btn-sm gecom-action-menu-btn dropdown-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false">
              <i class="bi bi-three-dots-vertical"></i>
            </button>
            <ul class="dropdown-menu dropdown-menu-end gecom-action-menu">
              <li>
                <button class="dropdown-item" type="button" onclick="editarJunta('${data.id}')">
                  <i class="bi bi-pencil-fill gecom-action-icon gecom-action-icon--edit"></i>Editar
                </button>
              </li>
              <li>
                <button class="dropdown-item" type="button" onclick="abrirModalResetContrasenaJunta('${data.id}', '${escapeHtml(data.nombre)}')">
                  <i class="bi bi-key-fill gecom-action-icon gecom-action-icon--key"></i>Restablecer contraseña
                </button>
              </li>
              <li><hr class="dropdown-divider"></li>
              <li>
                <button class="dropdown-item gecom-action-item--danger" type="button" onclick="eliminarJunta('${data.id}', '${escapeHtml(data.nombre)}')">
                  <i class="bi bi-trash-fill gecom-action-icon"></i>Eliminar
                </button>
              </li>
            </ul>
          </div>`;

      juntasBody.innerHTML += `<tr>
        <td data-label="Nombre">${escapeHtml(data.nombre)}</td>
        <td data-label="Usuario">${escapeHtml(data.usuario || "")}</td>
        <td data-label="Teléfono">${escapeHtml(data.telefono || "")}</td>
        <td data-label="Ubicación">${escapeHtml((data.provincia || "") + " / " + (data.municipio || ""))}</td>
        <td data-label="Comunidad">${escapeHtml(data.comunidad || "")}</td>
        <td data-label="Estado"><span class="status-chip ${estadoClass}"><i class="bi ${chipIcon} chip-icon"></i>${escapeHtml(label)}</span></td>
        <td class="text-center" data-label="Acciones">
          ${accionesHtml}
        </td>
      </tr>`;
    });
  } catch (error) {
    console.error("Error al cargar juntas:", error);
    juntasBody.innerHTML = '<tr class="table-feedback-row"><td colspan="7"><div class="empty-state text-danger">Error al cargar juntas.</div></td></tr>';
  }
}

function showAlert(msg, type = "success") {
  const credenciales = type === "success" ? extraerCredencialesTemporales(msg) : null;

  if (!credenciales) {
    alertContainer.innerHTML = `<div class="alert alert-${type} alert-dismissible fade show"><strong>${escapeHtml(msg)}</strong><button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>`;
    return;
  }

  const idCopiar = `btnCopiarPwd_${Date.now()}`;
  const idCopiarTodo = `btnCopiarTodo_${Date.now()}`;
  alertContainer.innerHTML = `
    <div class="alert alert-${type} alert-dismissible fade show" role="alert">
      <div class="fw-semibold mb-2">${escapeHtml(msg)}</div>
      <div class="d-flex gap-2 flex-wrap">
        <button type="button" id="${idCopiar}" class="btn btn-sm btn-outline-light">Copiar</button>
        <button type="button" id="${idCopiarTodo}" class="btn btn-sm btn-light">Copiar todo</button>
      </div>
      <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Cerrar"></button>
    </div>
  `;

  const btnCopiar = document.getElementById(idCopiar);
  const btnCopiarTodo = document.getElementById(idCopiarTodo);

  btnCopiar?.addEventListener("click", async () => {
    const ok = await copiarTextoPortapapeles(credenciales.contrasena);
    btnCopiar.textContent = ok ? "Copiado" : "No se pudo copiar";
  });

  btnCopiarTodo?.addEventListener("click", async () => {
    const textoCompleto = credenciales.usuario
      ? `Usuario: ${credenciales.usuario}\nContraseña temporal: ${credenciales.contrasena}`
      : `Contraseña temporal: ${credenciales.contrasena}`;
    const ok = await copiarTextoPortapapeles(textoCompleto);
    btnCopiarTodo.textContent = ok ? "Copiado" : "No se pudo copiar";
  });
}

function extraerCredencialesTemporales(message) {
  const texto = String(message || "");
  const passMatch = texto.match(/Contrase(?:n|ñ)a temporal:\s*([^,\s]+)/i);
  if (!passMatch) return null;

  const userMatch = texto.match(/Usuario:\s*([^,]+),/i);
  return {
    usuario: userMatch ? userMatch[1].trim() : "",
    contrasena: passMatch[1].trim()
  };
}

async function copiarTextoPortapapeles(texto) {
  const contenido = String(texto || "");
  if (!contenido) return false;

  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(contenido);
      return true;
    }
  } catch (_error) {
    // fallback below
  }

  try {
    const temp = document.createElement("textarea");
    temp.value = contenido;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.opacity = "0";
    document.body.appendChild(temp);
    temp.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(temp);
    return copied;
  } catch (_error) {
    return false;
  }
}

function showModalAlert(msg, type = "danger") {
  modalAlertContainer.innerHTML = `<div class="alert alert-${type} alert-dismissible fade show"><strong>${escapeHtml(msg)}</strong><button type="button" class="btn-close" data-bs-dismiss="alert"></button></div>`;
}

function clearModalAlert() {
  modalAlertContainer.innerHTML = "";
}

window.editarJunta = async function(id) {
  try {
    const docSnap = await db.collection("JuntasDeVecinos").doc(id).get();
    if (!docSnap.exists) {
      showAlert("Junta no encontrada.", "danger");
      return;
    }
    
    const data = docSnap.data();
    if (!esMismaUbicacion(data)) {
      showAlert("No puedes editar juntas fuera de tu municipio.", "danger");
      return;
    }
    juntaIdInput.value = id;
    document.getElementById("nombre").value = data.nombre || "";
    document.getElementById("usuario").value = data.usuario || "";
    document.getElementById("telefono").value = data.telefono || "";
    document.getElementById("comunidad").value = data.comunidad || "";
    document.getElementById("cedula").value = data.cedula || "";
    if (provinciaSelect) {
      provinciaSelect.value = data.provincia || "";
      await cargarMunicipiosDesdeFirestore(data.provincia || "", data.municipio || "");
    }
    
    modalTitle.textContent = "Editar Junta de Vecinos";
    submitBtn.textContent = "Actualizar";
    passwordField.style.display = "none";
    modal.show();
  } catch (error) {
    console.error("Error:", error);
    if (error && error.code === "permission-denied") {
      showAlert("No tienes permisos para editar esta junta.", "danger");
    } else {
      showAlert("Error al cargar junta.", "danger");
    }
  }
};

// ---- Reset contraseña junta ----
const resetModalJunta = new bootstrap.Modal(document.getElementById('modalResetContrasenaJunta'));

document.getElementById('modalResetContrasenaJunta').addEventListener('hidden.bs.modal', () => {
  document.getElementById('resetCallerPassword').value = '';
  document.getElementById('resetModalAlert').innerHTML = '';
  document.getElementById('btnConfirmarReset').disabled = false;
  document.getElementById('btnConfirmarReset').textContent = 'Restablecer';
});

window.abrirModalResetContrasenaJunta = function(id, nombre) {
  document.getElementById('resetTargetUid').value = id;
  document.getElementById('resetTargetNombre').textContent = nombre;
  resetModalJunta.show();
};

window.accionEditarJunta = function() {
  const id = actionJuntaIdInput ? actionJuntaIdInput.value : "";
  if (!id) return;
  if (actionModal) actionModal.hide();
  editarJunta(id);
};

window.accionRestablecerJunta = function() {
  const id = actionJuntaIdInput ? actionJuntaIdInput.value : "";
  const nombre = actionJuntaNombre ? actionJuntaNombre.textContent : "";
  if (!id) return;
  if (actionModal) actionModal.hide();
  abrirModalResetContrasenaJunta(id, nombre || "");
};

window.accionEliminarJunta = function() {
  const id = actionJuntaIdInput ? actionJuntaIdInput.value : "";
  const nombre = actionJuntaNombre ? actionJuntaNombre.textContent : "";
  if (!id) return;
  if (actionModal) actionModal.hide();
  eliminarJunta(id, nombre || "");
};

window.confirmarResetContrasenaJunta = async function() {
  const targetUid = document.getElementById('resetTargetUid').value;
  const callerPassword = document.getElementById('resetCallerPassword').value;
  const alertEl = document.getElementById('resetModalAlert');
  const btn = document.getElementById('btnConfirmarReset');

  function showResetError(msg) {
    alertEl.innerHTML = `<div class="alert alert-danger py-2">${escapeHtml(msg)}</div>`;
  }

  if (!callerPassword) return showResetError('Debes ingresar tu contraseña actual.');

  btn.disabled = true;
  btn.textContent = 'Restableciendo...';
  alertEl.innerHTML = '';

  try {
    const result = await window.gecomResetManagedUserPassword({
      auth,
      callerPassword,
      targetUid,
      targetRole: 'junta'
    });

    resetModalJunta.hide();
    showAlert(`Contraseña restablecida correctamente. Contraseña temporal: ${result.temporaryPassword}`, 'success');
  } catch (error) {
    let msg = 'Error al restablecer la contraseña.';
    if (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential') {
      msg = 'Tu contraseña actual es incorrecta.';
    } else if (error.code === 'auth/too-many-requests') {
      msg = 'Demasiados intentos fallidos. Intenta más tarde.';
    } else if (error.name === 'TypeError' || error.code === 'request-failed') {
      msg = 'No se pudo conectar con el backend de restablecimiento. Verifica que esté ejecutándose en la URL configurada.';
    } else if (error.code === 'recent-login-required') {
      msg = 'Debes confirmar tu contraseña nuevamente antes de continuar.';
    } else if (error.code === 'permission-denied') {
      msg = 'No tienes permiso para restablecer esta contraseña.';
    } else if (error.message) {
      msg = error.message;
    }
    showResetError(msg);
    btn.disabled = false;
    btn.textContent = 'Restablecer';
  }
};

window.eliminarJunta = async function(id, nombre) {
  const ok = await window.gecomConfirm({
    title: "Eliminar junta",
    message: `¿Estás seguro de que deseas eliminar "${nombre}"? Esta acción no se puede deshacer.`,
    confirmText: "Sí, eliminar",
    cancelText: "Cancelar",
    type: "danger",
  });
  if (!ok) return;
  try {
    const docSnap = await db.collection("JuntasDeVecinos").doc(id).get();
    if (!docSnap.exists) {
      showAlert("Junta no encontrada.", "danger");
      return;
    }
    if (!esMismaUbicacion(docSnap.data())) {
      showAlert("No puedes eliminar juntas fuera de tu municipio.", "danger");
      return;
    }
    await window.gecomDeleteManagedUserAccount({
      auth,
      targetUid: id,
      targetRole: "junta"
    });
    showAlert("Junta eliminada.", "success");
    await cargarJuntas();
  } catch (error) {
    console.error("Error:", error);
    if (error && error.code === "permission-denied") {
      showAlert("No tienes permisos para eliminar esta junta.", "danger");
    } else if (error.name === "TypeError" || error.code === "request-failed") {
      showAlert("No se pudo conectar con el backend de eliminación.", "danger");
    } else {
      showAlert(error.message || "Error al eliminar.", "danger");
    }
  }
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const contrasenaInput = document.getElementById("contrasena");
if (contrasenaInput) {
  contrasenaInput.addEventListener("input", (e) => {
    const pwd = e.target.value;
    const req = [
      document.getElementById("reqLength"),
      document.getElementById("reqUpper"),
      document.getElementById("reqLower"),
      document.getElementById("reqNumber")
    ];
    
    if (req[0]) req[0].innerHTML = pwd.length >= 6 ? "✓ Al menos 6 caracteres" : "✗ Al menos 6 caracteres";
    if (req[1]) req[1].innerHTML = /[A-Z]/.test(pwd) ? "✓ Una letra mayúscula" : "✗ Una letra mayúscula";
    if (req[2]) req[2].innerHTML = /[a-z]/.test(pwd) ? "✓ Una letra minúscula" : "✗ Una letra minúscula";
    if (req[3]) req[3].innerHTML = /\d/.test(pwd) ? "✓ Un número" : "✗ Un número";
  });
}

const telefonoInput = document.getElementById("telefono");
if (telefonoInput) {
  telefonoInput.maxLength = 14;
  telefonoInput.addEventListener("input", (e) => {
    let v = e.target.value.replace(/\D/g, "");
    if (v.length > 13) v = v.slice(0, 13);
    if (v.length > 1) v = v[0] + "-" + v.slice(1);
    if (v.length > 5) v = v.slice(0, 5) + "-" + v.slice(5);
    if (v.length > 9) v = v.slice(0, 9) + "-" + v.slice(9);
    e.target.value = v;
  });
}

if (provinciaSelect) {
  provinciaSelect.addEventListener("change", async () => {
    if (rolLocal === "ayuntamiento") return;
    await cargarMunicipiosDesdeFirestore(provinciaSelect.value);
  });
}

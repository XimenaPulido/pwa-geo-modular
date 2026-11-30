// app.js - Lógica de UI, pre-permiso y consumo de geo-helper.js
// Asincronía consumida solo con .then() y .catch().

const $ = (id) => document.getElementById(id);

const ui = {
  btnAdjuntar: $('btnAdjuntar'),
  btnConfirmar: $('btnConfirmar'),
  btnAhoraNo: $('btnAhoraNo'),
  btnUsarZona: $('btnUsarZona'),
  btnReintentar: $('btnReintentar'),
  altaPrecision: $('altaPrecision'),
  descripcion: $('descripcion'),
  estadoPermiso: $('estadoPermiso'),
  tarjetaPrePermiso: $('tarjetaPrePermiso'),
  cargando: $('cargando'),
  textoCargando: $('textoCargando'),
  mensajeError: $('mensajeError'),
  resultado: $('resultado'),
  selectorManual: $('selectorManual'),
  instruccionesReactivar: $('instruccionesReactivar'),
  zona: $('zona')
};

// ---------- Utilidades de UI ----------

function ocultarTodo() {
  ui.tarjetaPrePermiso.hidden = true;
  ui.cargando.hidden = true;
  ui.mensajeError.hidden = true;
  ui.resultado.hidden = true;
  ui.selectorManual.hidden = true;
  ui.instruccionesReactivar.hidden = true;
}

function mostrarCargando(texto) {
  ui.textoCargando.textContent = texto;
  ui.cargando.hidden = false;
}

function mostrarMensajeError(texto) {
  ui.mensajeError.textContent = '⚠️ ' + texto;
  ui.mensajeError.hidden = false;
}

function esIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function esPWAInstalada() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
}

function instruccionesParaReactivar() {
  if (esIOS()) {
    return esPWAInstalada()
      ? 'En iPhone, la PWA instalada tiene permisos propios (separados de Safari). Ve a Ajustes > Privacidad > Localización y habilita la ubicación, o borra y reinstala la app.'
      : 'En iPhone: Ajustes > Apps > Safari > Ubicación > "Preguntar" o "Permitir". También puedes tocar "aA" en la barra de direcciones > Ajustes del sitio web.';
  }
  return 'Toca el ícono del candado (🔒) junto a la dirección, entra a "Permisos" o "Configuración del sitio" y cambia Ubicación a "Permitir". Luego recarga la página.';
}

function habilitarSelectorManualZona(motivoDenegado) {
  ui.selectorManual.hidden = false;
  if (motivoDenegado) {
    ui.instruccionesReactivar.textContent = '🔒 ' + instruccionesParaReactivar();
    ui.instruccionesReactivar.hidden = false;
  }
}

function describirFuente(precisionMetros) {
  if (precisionMetros < 30) return 'Chip GPS / GNSS';
  if (precisionMetros <= 300) return 'Triangulación Wi-Fi';
  if (precisionMetros < 1000) return 'Wi-Fi / red celular (baja precisión)';
  return 'Dirección IP (muy aproximada)';
}

function renderizarResultadoUbicacion(ubicacion, origenManual) {
  const badge = $('etiquetaPrecision');

  if (origenManual) {
    badge.textContent = 'Zona elegida manualmente';
    badge.className = 'badge badge-manual';
    $('resPrecision').textContent = 'No aplica (Plan B)';
    $('resFuente').textContent = 'Selector manual: ' + ubicacion.nombreZona;
  } else {
    const calidad = clasificarPrecision(ubicacion.precisionMetros);
    badge.textContent = calidad.etiqueta;
    badge.className = 'badge badge-' + calidad.nivel;
    $('resPrecision').textContent = '± ' + ubicacion.precisionMetros.toLocaleString('es-MX') + ' m';
    $('resFuente').textContent = describirFuente(ubicacion.precisionMetros);
  }

  $('resLat').textContent = ubicacion.latitud.toFixed(6);
  $('resLng').textContent = ubicacion.longitud.toFixed(6);
  $('resHora').textContent = new Date(ubicacion.timestamp).toLocaleTimeString('es-MX');
  $('resMapa').href = 'https://www.openstreetmap.org/?mlat=' + ubicacion.latitud +
    '&mlon=' + ubicacion.longitud + '#map=16/' + ubicacion.latitud + '/' + ubicacion.longitud;

  ui.resultado.hidden = false;
}

// ---------- Uso 1: adjuntar coordenadas al reporte ----------

function enviarReporteConUbicacion(datosFormulario) {
  ocultarTodo();
  const alta = ui.altaPrecision.checked;
  mostrarCargando(alta ? 'Obteniendo coordenadas (alta precisión)...' : 'Obteniendo coordenadas (modo rápido)...');

  return obtenerUbicacionActual({ enableHighAccuracy: alta, timeout: alta ? 10000 : 7000 })
    .then((ubicacion) => {
      ui.cargando.hidden = true;
      const paqueteCompleto = Object.assign({}, datosFormulario, { coordenadas: ubicacion });
      console.log('Paquete listo para enviar o encolar en IndexedDB:', paqueteCompleto);
      renderizarResultadoUbicacion(ubicacion, false);
    })
    .catch((error) => {
      ui.cargando.hidden = true;
      console.warn('[Geo] Fallback activado:', error.message);
      let texto = error.message;
      if (error.code === 3 && alta) {
        texto += ' Si estás en una laptop sin GPS, desactiva "Alta precisión" y reintenta.';
      }
      mostrarMensajeError(texto);
      habilitarSelectorManualZona(error.code === 1); // Plan B sin bloquear al usuario
    });
}

// ---------- Uso 2: lectura rápida de baja precisión ----------
// (Ejemplo de reutilización del mismo helper con otras opciones)

function buscarSucursalesCercanas() {
  return obtenerUbicacionActual({ enableHighAccuracy: false, maximumAge: 60000 })
    .then((ubicacion) => {
      console.log('Filtrando sucursales cerca de ' + ubicacion.latitud + ', ' + ubicacion.longitud);
      return ubicacion;
    });
}
window.buscarSucursalesCercanas = buscarSucursalesCercanas; // probar desde consola

// ---------- Flujo de pre-permiso ----------

function datosDelFormulario() {
  return { descripcion: ui.descripcion.value, fecha: new Date().toISOString() };
}

ui.btnAdjuntar.addEventListener('click', () => {
  ocultarTodo();

  consultarEstadoPermisoGeo().then((estado) => {
    ui.estadoPermiso.textContent = 'Estado del permiso: ' + estado;

    if (estado === 'granted') {
      // Ya hay permiso: leemos directo, sin tarjeta.
      enviarReporteConUbicacion(datosDelFormulario());
    } else if (estado === 'denied') {
      // Bloqueado: JS ya no puede reabrir el diálogo nativo.
      mostrarMensajeError('El permiso de ubicación está bloqueado para este sitio.');
      habilitarSelectorManualZona(true);
    } else {
      // 'prompt': primero explicamos, luego el usuario confirma.
      ui.tarjetaPrePermiso.hidden = false;
      ui.btnConfirmar.focus();
    }
  });
});

// La lectura real nace directamente de este clic (requisito de iOS / WebKit).
ui.btnConfirmar.addEventListener('click', () => {
  enviarReporteConUbicacion(datosDelFormulario());
});

ui.btnAhoraNo.addEventListener('click', () => {
  ocultarTodo();
  habilitarSelectorManualZona(false);
});

ui.btnReintentar.addEventListener('click', () => {
  enviarReporteConUbicacion(datosDelFormulario());
});

ui.btnUsarZona.addEventListener('click', () => {
  const valor = ui.zona.value;
  if (!valor) {
    ui.zona.focus();
    return;
  }
  const partes = valor.split(',');
  const ubicacion = {
    latitud: parseFloat(partes[0]),
    longitud: parseFloat(partes[1]),
    precisionMetros: null,
    timestamp: Date.now(),
    nombreZona: ui.zona.options[ui.zona.selectedIndex].text
  };
  console.log('Paquete con zona manual:', Object.assign({}, datosDelFormulario(), { coordenadas: ubicacion }));
  ui.mensajeError.hidden = true;
  renderizarResultadoUbicacion(ubicacion, true);
});

// ---------- Service Worker ----------

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((reg) => {
        $('estadoSW').textContent = 'Service Worker activo · disponible offline';
        console.log('[SW] Registrado con alcance:', reg.scope);
      })
      .catch((err) => {
        $('estadoSW').textContent = 'Service Worker no registrado';
        console.error('[SW] Error al registrar:', err);
      });
  });
}

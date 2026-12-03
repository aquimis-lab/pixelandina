/* PixelAndina · Panel interno único (panel-interno.html).
   Una sola página con tres pestañas tras el login de administrador:
   · «pruebas»  (Firestore): negocios en su prueba gratis de 3 días.
   · «clientes» (Firestore): negocios que ya compraron (ficha de venta).
   · Panel: resumen calculado en vivo de las dos colecciones.
   NO toca las colecciones existentes «prospectos» (formulario web),
   «proyectos» ni «soporte» (panel que ve cada cliente): las extiende
   con dos colecciones nuevas. La siembra inicial corre una sola vez,
   la primera vez que el administrador entra y las colecciones nuevas
   están vacías (marcador meta/sembradoPanelV1).
   Modo vista previa: si window.PA_PREVIEW trae datos, trabaja en
   memoria sin Firebase (solo para revisión visual interna). */
(function(){
  "use strict";

  var ADMIN_EMAIL = "tonnylve2@gmail.com";
  var PREVIEW = window.PA_PREVIEW || null;

  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function hoyGY(){
    try{ return new Date().toLocaleDateString("en-CA", { timeZone:"America/Guayaquil" }); }
    catch(e){ var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
  }
  function diasEntre(desdeISO, hastaISO){
    var a = Date.parse(desdeISO + "T00:00:00Z"), b = Date.parse(hastaISO + "T00:00:00Z");
    if(isNaN(a) || isNaN(b)) return null;
    return Math.round((b - a) / 86400000);
  }
  function fmtFecha(iso){
    if(!iso) return "—";
    var t = Date.parse(iso + "T00:00:00Z");
    if(isNaN(t)) return iso;
    return new Date(t).toLocaleDateString("es-EC", { timeZone:"UTC", day:"numeric", month:"short", year:"numeric" });
  }
  function fmtMoney(n){
    var v = Number(n);
    if(isNaN(v)) return "$0.00";
    return "$" + v.toLocaleString("en-US", { minimumFractionDigits:2, maximumFractionDigits:2 });
  }
  function waLink(contacto){
    var d = String(contacto || "").replace(/\D/g, "");
    return d ? "https://wa.me/" + d : "";
  }
  function stamp(){ return firebase.firestore.FieldValue.serverTimestamp(); }

  /* ---------- Datos semilla (reales, verificados en el registro) ---------- */
  var SEMILLA_PRUEBAS = [
    { negocio:"Catlleya Floristería", nicho:"Floristería", ciudad:"Guayaquil", contacto:"+593 99 316 8659",
      fechaEntrega:"2026-11-28", fechaVence:"2026-12-05", estado:"En prueba", precio:29,
      enlaceMuestra:"https://aquimis-lab.github.io/pixelandina-demos/muestras/catlleya/",
      notas:"Catálogo pequeño acordado en $29. Muestra v3 entregada el 28 de noviembre." },
    { negocio:"Flores A Domicilio Quito", nicho:"Floristería", ciudad:"Quito", contacto:"+593 99 875 4032",
      fechaEntrega:"2026-11-30", fechaVence:"2026-12-07", estado:"En prueba", precio:null,
      enlaceMuestra:"https://aquimis-lab.github.io/pixelandina-demos/muestras/flores-domicilio-quito/",
      notas:"Muestra de 60 productos entregada el 30 de noviembre; quedó en revisarla." },
    { negocio:"Rosa Fresca", nicho:"Floristería", ciudad:"Manta", contacto:"+593 96 851 9484",
      fechaEntrega:"2026-12-01", fechaVence:"2026-12-07", estado:"En prueba", precio:null,
      enlaceMuestra:"https://aquimis-lab.github.io/pixelandina-demos/muestras/rosa-fresca/",
      notas:"Muestra de 40 productos (Atelier de Roses); entrega el 1 de diciembre." },
    { negocio:"Flores de GRX", nicho:"Floristería", ciudad:"Granada, España", contacto:"+34 672 19 74 72",
      fechaEntrega:"2026-12-01", fechaVence:"2026-12-07", estado:"En prueba", precio:null,
      enlaceMuestra:"https://aquimis-lab.github.io/pixelandina-demos/muestras/flores-grx/",
      notas:"Muestra de 8 ramos; entrega el 1 de diciembre." },
    { negocio:"Gimnasio Activos", nicho:"Gimnasio", ciudad:"Riobamba", contacto:"+593 99 984 2535",
      fechaEntrega:"2026-12-01", fechaVence:"2026-12-07", estado:"En prueba", precio:null,
      enlaceMuestra:"https://aquimis-lab.github.io/pixelandina-demos/muestras/gimnasio-activos/",
      notas:"Muestra con 13 planes y 5 sedes; entrega el 1 de diciembre. Pedirle que confirme precios y horarios." }
  ];
  /* Historial real y confirmado de El Clóset: cada construcción y
     actualización con su valor cobrado y su valor de referencia.
     Totales: cobrado $199.96 · referencia $239.96. */
  var SEMILLA_HISTORIAL_CLOSET = [
    { fecha:"2026-11-26", tipo:"Construcción", cobrado:69, referencia:69,
      descripcion:"Web catálogo de la tienda. Categorías: Perfumería, Ropa, Accesorios de belleza, Hogar, Maquillaje, Zapatos, Juguetería y Ofertas. Acento morado sobre blanco limpio. Carrito con pedido por WhatsApp al número de la tienda (+593 96 305 7331). Pago por transferencia o efectivo." },
    { fecha:"2026-11-26", tipo:"Construcción", cobrado:129, referencia:129,
      descripcion:"Panel de administración en el dominio de la clienta (/admin.html, Firebase el-closet-3-hermanas): productos por dueña (Lissette, Saira y Marjorie), ventas mixtas compartidas, resumen por hermana y corte semanal. Acceso con usuario nombre.apellido y clave cambiable." },
    { fecha:"2026-11-26", tipo:"Entrega", cobrado:1.96, referencia:1.96,
      descripcion:"Dominio elclosetdelas3hermanas.online (primer año).",
      notas:"Renovación $28,84/año. Total del proyecto: $199,96, pagado completo (anticipo $79,98 + saldo $119,98)." },
    { fecha:"2026-11-27", tipo:"Actualización", cobrado:0, referencia:20,
      descripcion:"Botones de aviso de pedido por dueña, publicados en vivo: cada pedido avisa al WhatsApp de la dueña según el prefijo SKU de sus productos.",
      notas:"El add-on «Avisos por dueña» ($20) fue anulado como cortesía por Anthony el 2026-11-28." },
    { fecha:"2026-11-27", tipo:"Actualización", cobrado:0, referencia:10,
      descripcion:"Acceso al panel creado para las tres hermanas y enviado.",
      notas:"Cortesía, sin cobro." },
    { fecha:"2026-12-01", tipo:"Actualización", cobrado:0, referencia:10,
      descripcion:"Eliminación del abono/apartado en la tienda, el panel y los textos: los pagos quedan solo por transferencia y efectivo. Republicado y verificado en vivo.",
      notas:"Ajuste menor, incluido en la entrega." }
  ];
  var SEMILLA_CLIENTES = [
    { negocio:"El Clóset de las 3 hermanas", contacto:"+593 96 305 7331",
      producto:"Web con catálogo y carrito por WhatsApp + panel de administración + dominio (1 año)",
      cobrado:199.96, estadoPago:"Pagado completo", fechaEntrega:"2026-11-26",
      enlaceEntrega:"https://elclosetdelas3hermanas.online/",
      notas:"Anticipo $79.98 y saldo $119.98 pagados. Soporte de $5/mes ofrecido, no contratado.",
      historial: SEMILLA_HISTORIAL_CLOSET }
  ];

  /* ---------- Estado ---------- */
  var pruebas = [];   /* [{ docId, ... }] de la colección «pruebas» */
  var clientes = [];  /* [{ docId, ... }] de la colección «clientes» */
  var db = null, auth = null;
  var unsubP = null, unsubC = null;
  var pvSeq = 1000;

  /* ---------- Capa de datos (Firestore o memoria en vista previa) ---------- */
  function colAdd(col, data){
    if(PREVIEW){
      var copia = {}; for(var k in data) copia[k] = data[k];
      copia.docId = "pv" + (++pvSeq);
      PREVIEW[col].push(copia); renderAll();
      return Promise.resolve();
    }
    return db.collection(col).add(data);
  }
  function colUpdate(col, id, data){
    if(PREVIEW){
      PREVIEW[col].forEach(function(d){ if(d.docId === id){ for(var k in data) d[k] = data[k]; } });
      renderAll(); return Promise.resolve();
    }
    return db.collection(col).doc(id).update(data);
  }
  function colDelete(col, id){
    if(PREVIEW){
      PREVIEW[col] = PREVIEW[col].filter(function(d){ return d.docId !== id; });
      renderAll(); return Promise.resolve();
    }
    return db.collection(col).doc(id).delete();
  }

  /* ---------- Pestañas ---------- */
  function activarTab(nombre){
    ["prospectos","clientes","panel"].forEach(function(t){
      var btn = document.querySelector(".tab[data-tab='" + t + "']");
      var pane = document.getElementById("pane-" + t);
      if(btn) btn.classList.toggle("on", t === nombre);
      if(pane) pane.classList.toggle("on", t === nombre);
    });
    if(history.replaceState) history.replaceState(null, "", "#" + nombre);
  }
  document.querySelectorAll(".tab[data-tab]").forEach(function(btn){
    btn.addEventListener("click", function(){ activarTab(btn.getAttribute("data-tab")); });
  });

  /* ---------- Render: Prospectos (pruebas) ---------- */
  var ESTADOS = ["En prueba","Convertido","Rechazó","Venció sin respuesta"];
  function chipDias(p){
    if(p.estado !== "En prueba") return "";
    var d = diasEntre(hoyGY(), p.fechaVence);
    if(d === null) return "";
    if(d < 0) return "<span class='chip bad'>Venció hace " + Math.abs(d) + (Math.abs(d) === 1 ? " día" : " días") + " · marca el resultado</span>";
    if(d === 0) return "<span class='chip bad'>Vence hoy</span>";
    if(d <= 2) return "<span class='chip warn'>Quedan " + d + (d === 1 ? " día" : " días") + "</span>";
    return "<span class='chip ok'>Quedan " + d + " días</span>";
  }
  function chipEstado(p){
    if(p.estado === "Convertido") return "<span class='chip conv'>Convertido en cliente</span>";
    if(p.estado === "Rechazó") return "<span class='chip bad'>Rechazó</span>";
    if(p.estado === "Venció sin respuesta") return "<span class='chip'>Venció sin respuesta</span>";
    return "<span class='chip ok'>En prueba</span>";
  }
  function tarjetaPrueba(p){
    var wa = waLink(p.contacto);
    var div = document.createElement("div");
    div.className = "tcard";
    var opciones = ESTADOS.map(function(e){
      return "<option" + (e === p.estado ? " selected" : "") + ">" + e + "</option>";
    }).join("");
    div.innerHTML =
      "<h3>" + esc(p.negocio) + "</h3>" +
      "<p class='meta'>" + esc([p.nicho, p.ciudad].filter(Boolean).join(" · ")) + "</p>" +
      "<div class='rows'>" +
        "<span>Contacto: <b>" + esc(p.contacto || "—") + "</b>" + (wa ? " · <a href='" + esc(wa) + "' target='_blank' rel='noopener' style='color:var(--green-xl)'>Abrir WhatsApp</a>" : "") + "</span>" +
        "<span>Muestra entregada: <b>" + esc(fmtFecha(p.fechaEntrega)) + "</b></span>" +
        "<span>La prueba vence: <b>" + esc(fmtFecha(p.fechaVence)) + "</b></span>" +
        (p.precio != null && p.precio !== "" ? "<span>Precio conversado: <b>" + esc(fmtMoney(p.precio)) + "</b></span>" : "") +
        (p.notas ? "<span>" + esc(p.notas) + "</span>" : "") +
      "</div>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px'>" + chipEstado(p) + chipDias(p) + "</div>" +
      "<div class='acts'>" +
        (p.enlaceMuestra ? "<a class='btn btn-green btn-sm' href='" + esc(p.enlaceMuestra) + "' target='_blank' rel='noopener'>Ver entrega</a>" : "<span class='chip'>Sin enlace de muestra</span>") +
        "<button type='button' class='btn btn-ghost btn-sm' data-edit-prueba='" + esc(p.docId) + "'>Editar</button>" +
        (p.estado === "Convertido" ? "<button type='button' class='btn btn-white btn-sm' data-convertir='" + esc(p.docId) + "'>Crear ficha en Clientes</button>" : "") +
        "<span style='flex:1'></span>" +
        "<label class='small' for='est-" + esc(p.docId) + "'>Estado</label>" +
        "<select class='estado-sel' id='est-" + esc(p.docId) + "' data-estado='" + esc(p.docId) + "'>" + opciones + "</select>" +
      "</div>";
    return div;
  }
  function renderPruebas(){
    var activas = pruebas.filter(function(p){ return (p.estado || "En prueba") === "En prueba"; });
    var historial = pruebas.filter(function(p){ return (p.estado || "En prueba") !== "En prueba"; });
    activas.sort(function(a,b){ return String(a.fechaVence).localeCompare(String(b.fechaVence)); });
    historial.sort(function(a,b){ return String(b.fechaVence).localeCompare(String(a.fechaVence)); });
    var contA = document.getElementById("pruebasActivas");
    var contH = document.getElementById("pruebasHistorial");
    contA.innerHTML = ""; contH.innerHTML = "";
    activas.forEach(function(p){ contA.appendChild(tarjetaPrueba(p)); });
    historial.forEach(function(p){ contH.appendChild(tarjetaPrueba(p)); });
    document.getElementById("emptyPruebas").style.display = activas.length ? "none" : "block";
    document.getElementById("emptyHistorial").style.display = historial.length ? "none" : "block";
    document.getElementById("cntPruebas").textContent = activas.length;
    contA.querySelectorAll("[data-estado]").forEach(bindEstado);
    contH.querySelectorAll("[data-estado]").forEach(bindEstado);
    contA.querySelectorAll("[data-edit-prueba]").forEach(bindEditarPrueba);
    contH.querySelectorAll("[data-edit-prueba]").forEach(bindEditarPrueba);
    contH.querySelectorAll("[data-convertir]").forEach(bindConvertir);
    contA.querySelectorAll("[data-convertir]").forEach(bindConvertir);
  }
  function bindEstado(sel){
    sel.addEventListener("change", function(){
      var id = sel.getAttribute("data-estado");
      var datos = { estado: sel.value };
      if(!PREVIEW) datos.actualizadoEn = stamp();
      colUpdate("pruebas", id, datos).catch(function(){ alert("No se pudo guardar el estado. Inténtalo de nuevo."); });
    });
  }
  function bindEditarPrueba(b){
    b.addEventListener("click", function(){ cargarEdicionPrueba(b.getAttribute("data-edit-prueba")); });
  }
  function bindConvertir(b){
    b.addEventListener("click", function(){
      var p = null;
      pruebas.forEach(function(x){ if(x.docId === b.getAttribute("data-convertir")) p = x; });
      if(!p) return;
      var yaExiste = clientes.some(function(c){ return (c.negocio || "").toLowerCase() === (p.negocio || "").toLowerCase(); });
      if(yaExiste){ activarTab("clientes"); return; }
      var datos = {
        negocio: p.negocio || "", contacto: p.contacto || "", producto: "",
        cobrado: (p.precio != null && p.precio !== "") ? Number(p.precio) : 0,
        estadoPago: "Pendiente", fechaEntrega: "", enlaceEntrega: p.enlaceMuestra || "",
        notas: "Viene de la prueba gratis entregada el " + fmtFecha(p.fechaEntrega) + "."
      };
      if(!PREVIEW){ datos.creadoEn = stamp(); datos.actualizadoEn = stamp(); }
      colAdd("clientes", datos).then(function(){
        activarTab("clientes");
        alert("Ficha creada en Clientes para «" + (p.negocio || "") + "». Complétala con lo vendido y lo cobrado.");
      }).catch(function(){ alert("No se pudo crear la ficha. Inténtalo de nuevo."); });
    });
  }

  /* ---------- Formulario de pruebas ---------- */
  var editPruebaId = null;
  function mostrarFormPrueba(show){
    document.getElementById("pruebaFormCard").style.display = show ? "block" : "none";
    if(show) document.getElementById("pruebaFormCard").scrollIntoView({ behavior:"smooth", block:"center" });
  }
  function limpiarFormPrueba(){
    editPruebaId = null;
    document.getElementById("prForm").reset();
    document.getElementById("prTitle").textContent = "Agregar prospecto en prueba";
    document.getElementById("prSave").textContent = "Guardar prospecto";
    document.getElementById("prEntrega").value = hoyGY();
    document.getElementById("prVence").value = sumarDias(hoyGY(), 3);
    formErr("prErr", "");
  }
  function sumarDias(iso, n){
    var t = Date.parse(iso + "T00:00:00Z");
    if(isNaN(t)) return iso;
    return new Date(t + n * 86400000).toISOString().slice(0, 10);
  }
  function cargarEdicionPrueba(id){
    var p = null;
    pruebas.forEach(function(x){ if(x.docId === id) p = x; });
    if(!p) return;
    editPruebaId = id;
    document.getElementById("prNegocio").value = p.negocio || "";
    document.getElementById("prContacto").value = p.contacto || "";
    document.getElementById("prNicho").value = p.nicho || "";
    document.getElementById("prCiudad").value = p.ciudad || "";
    document.getElementById("prEntrega").value = p.fechaEntrega || "";
    document.getElementById("prVence").value = p.fechaVence || "";
    document.getElementById("prEnlace").value = p.enlaceMuestra || "";
    document.getElementById("prPrecio").value = (p.precio != null ? p.precio : "");
    document.getElementById("prEstado").value = p.estado || "En prueba";
    document.getElementById("prNotas").value = p.notas || "";
    document.getElementById("prTitle").textContent = "Editar prospecto en prueba";
    document.getElementById("prSave").textContent = "Guardar cambios";
    formErr("prErr", "");
    mostrarFormPrueba(true);
  }
  function formErr(id, msg){
    var el = document.getElementById(id);
    if(!el) return;
    if(msg){ el.textContent = msg; el.classList.add("show"); }
    else { el.textContent = ""; el.classList.remove("show"); }
  }

  /* ---------- Render: Clientes ---------- */
  function chipPago(c){
    if(c.estadoPago === "Pagado completo") return "<span class='chip ok'>Pagado completo</span>";
    if(c.estadoPago === "Anticipo pagado") return "<span class='chip warn'>Anticipo pagado</span>";
    return "<span class='chip bad'>Pendiente de pago</span>";
  }
  function tarjetaCliente(c){
    var wa = waLink(c.contacto);
    var div = document.createElement("div");
    div.className = "tcard";
    div.innerHTML =
      "<h3>" + esc(c.negocio) + "</h3>" +
      "<p class='meta'>" + esc(c.producto || "") + "</p>" +
      "<div class='rows'>" +
        "<span>Contacto: <b>" + esc(c.contacto || "—") + "</b>" + (wa ? " · <a href='" + esc(wa) + "' target='_blank' rel='noopener' style='color:var(--green-xl)'>Abrir WhatsApp</a>" : "") + "</span>" +
        "<span>Se le cobró: <span class='money'>" + esc(fmtMoney(c.cobrado)) + "</span></span>" +
        (c.fechaEntrega ? "<span>Entregado: <b>" + esc(fmtFecha(c.fechaEntrega)) + "</b></span>" : "") +
        (c.notas ? "<span>" + esc(c.notas) + "</span>" : "") +
      "</div>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px'>" + chipPago(c) + "</div>" +
      "<div class='acts'>" +
        (c.enlaceEntrega ? "<a class='btn btn-green btn-sm' href='" + esc(c.enlaceEntrega) + "' target='_blank' rel='noopener'>Ver entrega</a>" : "<span class='chip'>Sin enlace de entrega</span>") +
        "<button type='button' class='btn btn-ghost btn-sm' data-edit-cliente='" + esc(c.docId) + "'>Editar</button>" +
        "<button type='button' class='btn btn-ghost btn-sm' data-hist-toggle='" + esc(c.docId) + "' aria-expanded='" + (histEstaAbierto(c.docId) ? "true" : "false") + "'>Historial " + (histEstaAbierto(c.docId) ? "▴" : "▾") + "</button>" +
        "<span style='flex:1'></span>" +
        "<button type='button' class='btn btn-ghost btn-sm' data-del-cliente='" + esc(c.docId) + "'>Eliminar</button>" +
      "</div>" +
      (histEstaAbierto(c.docId) ? seccionHistorial(c) : "");
    return div;
  }
  function renderClientes(){
    var lista = clientes.slice();
    lista.sort(function(a,b){ return String(b.fechaEntrega || "").localeCompare(String(a.fechaEntrega || "")); });
    var cont = document.getElementById("clientesLista");
    cont.innerHTML = "";
    lista.forEach(function(c){ cont.appendChild(tarjetaCliente(c)); });
    document.getElementById("emptyClientes").style.display = lista.length ? "none" : "block";
    document.getElementById("cntClientes").textContent = lista.length;
    cont.querySelectorAll("[data-edit-cliente]").forEach(function(b){
      b.addEventListener("click", function(){ cargarEdicionCliente(b.getAttribute("data-edit-cliente")); });
    });
    cont.querySelectorAll("[data-del-cliente]").forEach(function(b){
      b.addEventListener("click", function(){
        var c = null;
        clientes.forEach(function(x){ if(x.docId === b.getAttribute("data-del-cliente")) c = x; });
        if(!c) return;
        if(!confirm("¿Eliminar la ficha de cliente «" + (c.negocio || "") + "»? Esto solo borra la ficha de venta de este panel; no toca el panel del cliente ni sus acuerdos.")) return;
        colDelete("clientes", c.docId).catch(function(){ alert("No se pudo eliminar. Inténtalo de nuevo."); });
      });
    });
    cont.querySelectorAll("[data-hist-toggle]").forEach(function(b){
      b.addEventListener("click", function(){
        var ui = histEstado(b.getAttribute("data-hist-toggle"));
        ui.abierto = !ui.abierto;
        renderAll();
      });
    });
    cont.querySelectorAll("[data-hist-edit]").forEach(function(b){
      b.addEventListener("click", function(){
        var id = b.getAttribute("data-hist-cliente");
        var idx = Number(b.getAttribute("data-hist-edit"));
        var c = null;
        clientes.forEach(function(x){ if(x.docId === id) c = x; });
        if(!c) return;
        var e = histDe(c)[idx];
        if(!e) return;
        var ui = histEstado(id);
        ui.abierto = true;
        ui.editIdx = idx;
        ui.draft = {
          fecha: e.fecha || hoyGY(),
          tipo: e.tipo || "Actualización",
          descripcion: e.descripcion || "",
          cobrado: (e.cobrado != null ? String(e.cobrado) : ""),
          referencia: (e.referencia != null ? String(e.referencia) : ""),
          notas: e.notas || ""
        };
        renderAll();
      });
    });
    cont.querySelectorAll("[data-hist-cancel]").forEach(function(b){
      b.addEventListener("click", function(){
        var ui = histEstado(b.getAttribute("data-hist-cancel"));
        ui.editIdx = null;
        ui.draft = null;
        renderAll();
      });
    });
    cont.querySelectorAll("[data-hist-form]").forEach(function(f){
      var id = f.getAttribute("data-hist-form");
      f.addEventListener("input", function(){
        histEstado(id).draft = leerFormHist(f);
      });
      f.addEventListener("submit", function(ev){
        ev.preventDefault();
        guardarEntradaHist(id, f);
      });
    });
  }

  /* ---------- Formulario de clientes ---------- */
  var editClienteId = null;
  function mostrarFormCliente(show){
    document.getElementById("clienteFormCard").style.display = show ? "block" : "none";
    if(show) document.getElementById("clienteFormCard").scrollIntoView({ behavior:"smooth", block:"center" });
  }
  function limpiarFormCliente(){
    editClienteId = null;
    document.getElementById("clForm").reset();
    document.getElementById("clTitle").textContent = "Agregar cliente";
    document.getElementById("clSave").textContent = "Guardar cliente";
    formErr("clErr", "");
  }
  function cargarEdicionCliente(id){
    var c = null;
    clientes.forEach(function(x){ if(x.docId === id) c = x; });
    if(!c) return;
    editClienteId = id;
    document.getElementById("clNegocio").value = c.negocio || "";
    document.getElementById("clContacto").value = c.contacto || "";
    document.getElementById("clProducto").value = c.producto || "";
    document.getElementById("clCobrado").value = (c.cobrado != null ? c.cobrado : "");
    document.getElementById("clEstadoPago").value = c.estadoPago || "Pendiente";
    document.getElementById("clFechaEntrega").value = c.fechaEntrega || "";
    document.getElementById("clEnlace").value = c.enlaceEntrega || "";
    document.getElementById("clNotas").value = c.notas || "";
    document.getElementById("clTitle").textContent = "Editar cliente";
    document.getElementById("clSave").textContent = "Guardar cambios";
    formErr("clErr", "");
    mostrarFormCliente(true);
  }

  /* ---------- Historial por cliente (campo «historial» del documento) ----------
     Cada entrada: { fecha, tipo, descripcion, cobrado, referencia, notas }.
     Vive dentro del propio documento del cliente en Firestore (las reglas
     v3 ya dan acceso total al administrador sobre «clientes»), así que no
     hace falta ninguna colección nueva. El estado de la interfaz (sección
     abierta, entrada en edición y borrador del formulario) se guarda por
     docId fuera del DOM, para que un re-render en vivo no borre lo que el
     administrador está escribiendo. */
  var TIPOS_HIST = ["Construcción","Actualización","Entrega","Ajuste"];
  var histUI = {};   /* docId -> { abierto, editIdx, draft } */
  function histEstado(id){
    if(!histUI[id]) histUI[id] = { abierto:false, editIdx:null, draft:null };
    return histUI[id];
  }
  function histEstaAbierto(id){ return !!histEstado(id).abierto; }
  function histDe(c){ return (c && Array.isArray(c.historial)) ? c.historial : []; }
  function chipTipo(t){
    var cls = t === "Construcción" ? "conv" : t === "Actualización" ? "ok" : t === "Entrega" ? "warn" : "";
    return "<span class='chip " + cls + "'>" + esc(t || "—") + "</span>";
  }
  function histBorrador(id){
    var ui = histEstado(id);
    if(!ui.draft){
      ui.draft = { fecha: hoyGY(), tipo: "Actualización", descripcion: "", cobrado: "", referencia: "", notas: "" };
    }
    return ui.draft;
  }
  function seccionHistorial(c){
    var ui = histEstado(c.docId);
    var entradas = histDe(c).map(function(e, i){ return { e: e, idx: i }; });
    entradas.sort(function(a, b){ return String(a.e.fecha || "").localeCompare(String(b.e.fecha || "")); });
    var totC = 0, totR = 0;
    histDe(c).forEach(function(e){
      totC += Number(e.cobrado) || 0;
      if(e.referencia != null && e.referencia !== "") totR += Number(e.referencia) || 0;
    });
    var d = histBorrador(c.docId);
    var editando = ui.editIdx != null;
    var opciones = TIPOS_HIST.map(function(t){
      return "<option" + (t === d.tipo ? " selected" : "") + ">" + esc(t) + "</option>";
    }).join("");
    var html = "<div class='hist'>";
    if(!entradas.length){
      html += "<p class='hist-vacio'>Sin movimientos registrados todavía.</p>";
    } else {
      html += "<div class='hist-list'>";
      entradas.forEach(function(it){
        var e = it.e;
        var cobrado = Number(e.cobrado) || 0;
        html += "<div class='hist-item'>" +
          "<div class='hist-top'>" + chipTipo(e.tipo) +
            "<span class='hist-fecha'>" + esc(fmtFecha(e.fecha)) + "</span>" +
            (cobrado === 0 ? "<span class='chip cort'>Cortesía</span>" : "") +
            "<button type='button' class='hist-edit-btn' data-hist-edit='" + it.idx + "' data-hist-cliente='" + esc(c.docId) + "'>Editar</button>" +
          "</div>" +
          "<p class='hist-desc'>" + esc(e.descripcion || "") + "</p>" +
          "<div class='hist-vals'>" +
            "<span>Cobrado: <b>" + esc(fmtMoney(cobrado)) + "</b></span>" +
            (e.referencia != null && e.referencia !== "" ? "<span>Valor de referencia: <b>" + esc(fmtMoney(e.referencia)) + "</b></span>" : "") +
          "</div>" +
          (e.notas ? "<p class='hist-notas'>" + esc(e.notas) + "</p>" : "") +
        "</div>";
      });
      html += "</div>" +
        "<div class='hist-totales'>" +
          "<span>Total cobrado: <b class='money'>" + esc(fmtMoney(totC)) + "</b></span>" +
          "<span>Total en valores de referencia: <b>" + esc(fmtMoney(totR)) + "</b></span>" +
        "</div>";
    }
    html += "<form class='hist-form' data-hist-form='" + esc(c.docId) + "'>" +
      "<h4>" + (editando ? "Editar entrada del historial" : "Añadir al historial") + "</h4>" +
      "<div class='f-row'>" +
        "<div class='f-field'><label>Fecha</label><input type='date' data-hf='fecha' value='" + esc(d.fecha) + "'></div>" +
        "<div class='f-field'><label>Tipo</label><select data-hf='tipo'>" + opciones + "</select></div>" +
      "</div>" +
      "<div class='f-field'><label>Descripción</label><textarea data-hf='descripcion' rows='3' placeholder='Qué se hizo, con sus criterios y detalle'>" + esc(d.descripcion) + "</textarea></div>" +
      "<div class='f-row'>" +
        "<div class='f-field'><label>Valor cobrado ($)</label><input type='number' data-hf='cobrado' min='0' step='0.01' value='" + esc(d.cobrado) + "' placeholder='0'></div>" +
        "<div class='f-field'><label>Valor de referencia ($) <small>(opcional: lo que se cobraría por esto)</small></label><input type='number' data-hf='referencia' min='0' step='0.01' value='" + esc(d.referencia) + "' placeholder='Ej.: 20'></div>" +
      "</div>" +
      "<div class='f-field'><label>Notas <small>(opcional)</small></label><input type='text' data-hf='notas' value='" + esc(d.notas) + "' autocomplete='off'></div>" +
      "<p class='f-error' data-hf-err></p>" +
      "<div style='display:flex;gap:8px;flex-wrap:wrap'>" +
        "<button type='submit' class='btn btn-green btn-sm'>" + (editando ? "Guardar cambios" : "Guardar en el historial") + "</button>" +
        (editando ? "<button type='button' class='btn btn-ghost btn-sm' data-hist-cancel='" + esc(c.docId) + "'>Cancelar edición</button>" : "") +
      "</div>" +
    "</form></div>";
    return html;
  }
  function leerFormHist(f){
    function v(nombre){
      var el = f.querySelector("[data-hf='" + nombre + "']");
      return el ? el.value : "";
    }
    return { fecha: v("fecha"), tipo: v("tipo"), descripcion: v("descripcion"),
             cobrado: v("cobrado"), referencia: v("referencia"), notas: v("notas") };
  }
  function guardarEntradaHist(id, f){
    var c = null;
    clientes.forEach(function(x){ if(x.docId === id) c = x; });
    if(!c) return;
    var errEl = f.querySelector("[data-hf-err]");
    function err(msg){ if(errEl){ errEl.textContent = msg; errEl.classList.add("show"); } }
    if(errEl){ errEl.textContent = ""; errEl.classList.remove("show"); }
    var d = leerFormHist(f);
    var descripcion = (d.descripcion || "").trim();
    var cobradoTxt = (d.cobrado == null ? "" : String(d.cobrado)).trim();
    var refTxt = (d.referencia == null ? "" : String(d.referencia)).trim();
    if(!d.fecha) return err("Pon la fecha del movimiento.");
    if(!descripcion) return err("Escribe la descripción de lo que se hizo.");
    if(cobradoTxt === "" || isNaN(Number(cobradoTxt))) return err("Escribe el valor cobrado (puede ser 0 si fue cortesía).");
    if(refTxt !== "" && isNaN(Number(refTxt))) return err("El valor de referencia debe ser un número.");
    var entrada = {
      fecha: d.fecha,
      tipo: d.tipo || "Actualización",
      descripcion: descripcion,
      cobrado: Number(cobradoTxt),
      referencia: refTxt === "" ? null : Number(refTxt),
      notas: (d.notas || "").trim()
    };
    var arr = histDe(c).slice();
    var ui = histEstado(id);
    if(ui.editIdx != null && arr[ui.editIdx]) arr[ui.editIdx] = entrada;
    else arr.push(entrada);
    var datos = { historial: arr };
    if(!PREVIEW) datos.actualizadoEn = stamp();
    var btn = f.querySelector("button[type='submit']");
    if(btn) btn.disabled = true;
    colUpdate("clientes", id, datos).then(function(){
      ui.editIdx = null;
      ui.draft = null;
      ui.abierto = true;
      if(!PREVIEW) c.historial = arr;   /* reflejo inmediato; el snapshot lo confirma */
      renderAll();
    }).catch(function(){
      if(btn) btn.disabled = false;
      err("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
    });
  }

  /* ---------- Render: Panel (resumen vivo) ---------- */
  function renderPanel(){
    var hoy = hoyGY();
    var enPrueba = pruebas.filter(function(p){ return (p.estado || "En prueba") === "En prueba"; });
    var vencenSemana = enPrueba.filter(function(p){
      var d = diasEntre(hoy, p.fechaVence);
      return d !== null && d >= 0 && d <= 7;
    });
    var convertidos = pruebas.filter(function(p){ return p.estado === "Convertido"; }).length;
    var cerradas = pruebas.filter(function(p){ return p.estado === "Rechazó" || p.estado === "Venció sin respuesta"; }).length;
    var cobrado = clientes.filter(function(c){ return c.estadoPago === "Pagado completo"; })
      .reduce(function(s, c){ return s + (Number(c.cobrado) || 0); }, 0);
    var porCobrar = clientes.filter(function(c){ return c.estadoPago !== "Pagado completo"; })
      .reduce(function(s, c){ return s + (Number(c.cobrado) || 0); }, 0);
    document.getElementById("stEnPrueba").textContent = enPrueba.length;
    document.getElementById("stVencenSemana").textContent = vencenSemana.length;
    document.getElementById("stClientes").textContent = clientes.length;
    document.getElementById("stCobrado").textContent = fmtMoney(cobrado);
    document.getElementById("stConvertidos").textContent = convertidos;
    document.getElementById("stCerradas").textContent = cerradas;
    document.getElementById("stPorCobrar").textContent = fmtMoney(porCobrar);
    var proximas = enPrueba.slice().sort(function(a,b){ return String(a.fechaVence).localeCompare(String(b.fechaVence)); })
      .filter(function(p){ var d = diasEntre(hoy, p.fechaVence); return d !== null && d <= 7; });
    var cont = document.getElementById("vencenLista");
    cont.innerHTML = "";
    proximas.forEach(function(p){
      var d = diasEntre(hoy, p.fechaVence);
      var item = document.createElement("div");
      item.className = "vence-item";
      item.innerHTML = "<div><b>" + esc(p.negocio) + "</b><br><span>" + esc([p.nicho, p.ciudad].filter(Boolean).join(" · ")) + "</span></div>" +
        "<div>" + (d < 0 ? "<span class='chip bad'>Venció hace " + Math.abs(d) + " días</span>" : d === 0 ? "<span class='chip bad'>Vence hoy</span>" : "<span class='chip " + (d <= 2 ? "warn" : "ok") + "'>Vence el " + esc(fmtFecha(p.fechaVence)) + " · quedan " + d + " días</span>") + "</div>";
      cont.appendChild(item);
    });
    document.getElementById("emptyVencen").style.display = proximas.length ? "none" : "block";
  }

  function renderAll(){ renderPruebas(); renderClientes(); renderPanel(); }

  /* ---------- Siembra inicial (una sola vez, colecciones vacías) ---------- */
  function sembrarSiVacio(){
    if(PREVIEW || !db) return;
    var metaRef = db.collection("meta").doc("sembradoPanelV1");
    metaRef.get().then(function(doc){
      if(doc.exists) return;
      var pP = db.collection("pruebas").limit(1).get();
      var pC = db.collection("clientes").limit(1).get();
      return Promise.all([pP, pC]).then(function(res){
        var ops = [];
        if(res[0].empty){
          SEMILLA_PRUEBAS.forEach(function(s){
            var d = {}; for(var k in s) d[k] = s[k];
            d.creadoEn = stamp(); d.actualizadoEn = stamp();
            ops.push(db.collection("pruebas").add(d));
          });
        }
        if(res[1].empty){
          SEMILLA_CLIENTES.forEach(function(s){
            var d = {}; for(var k in s) d[k] = s[k];
            if(d.historial) d.historial = JSON.parse(JSON.stringify(d.historial));
            d.creadoEn = stamp(); d.actualizadoEn = stamp();
            ops.push(db.collection("clientes").add(d));
          });
        }
        return Promise.all(ops).then(function(){
          return metaRef.set({ hecho:true, fecha: stamp() });
        });
      });
    }).catch(function(){ /* si las reglas aún no cubren las colecciones nuevas, la siembra se reintenta en la próxima entrada */ });
  }

  /* ---------- Siembra del historial de El Clóset (independiente, una sola vez) ----------
     El cliente pudo haber sido creado antes de que existiera el campo
     «historial» (por la siembra principal o a mano). Con su propio
     marcador meta/sembradoHistorialV1: si el cliente existe y su
     historial está ausente o vacío, se lo escribe; si ya tiene
     historial, solo pone el marcador; si el cliente aún no existe,
     no marca nada (la siembra principal ya lo crea con historial). */
  function sembrarHistorialSiFalta(){
    if(PREVIEW || !db) return;
    var metaRef = db.collection("meta").doc("sembradoHistorialV1");
    metaRef.get().then(function(doc){
      if(doc.exists) return;
      return db.collection("clientes").where("negocio", "==", "El Clóset de las 3 hermanas").limit(1).get()
        .then(function(snap){
          if(snap.empty) return;   /* aún no existe el cliente: no se marca */
          var d = snap.docs[0];
          var data = d.data() || {};
          var yaTiene = Array.isArray(data.historial) && data.historial.length > 0;
          var op = yaTiene ? Promise.resolve()
            : d.ref.update({ historial: JSON.parse(JSON.stringify(SEMILLA_HISTORIAL_CLOSET)), actualizadoEn: stamp() });
          return op.then(function(){
            return metaRef.set({ hecho: true, fecha: stamp() });
          });
        });
    }).catch(function(){ /* se reintenta en la próxima entrada del administrador */ });
  }

  /* ---------- Suscripciones en vivo ---------- */
  function startListening(){
    if(PREVIEW){ pruebas = PREVIEW.pruebas; clientes = PREVIEW.clientes; renderAll(); return; }
    if(unsubP) return;
    unsubP = db.collection("pruebas").onSnapshot(function(snap){
      pruebas = snap.docs.map(function(d){ var x = d.data() || {}; x.docId = d.id; return x; });
      renderAll();
    }, function(){
      var e = document.getElementById("emptyPruebas");
      if(e){ e.style.display = "block"; e.innerHTML = "<p>No se pudieron cargar las pruebas. Revisa tu conexión; si el problema sigue, puede que las reglas de la base de datos aún no incluyan las colecciones nuevas del panel.</p>"; }
    });
    unsubC = db.collection("clientes").onSnapshot(function(snap){
      clientes = snap.docs.map(function(d){ var x = d.data() || {}; x.docId = d.id; return x; });
      renderAll();
    }, function(){ /* la pestaña de clientes queda como está */ });
    sembrarSiVacio();
    sembrarHistorialSiFalta();
  }
  function stopListening(){
    if(unsubP){ unsubP(); unsubP = null; }
    if(unsubC){ unsubC(); unsubC = null; }
    pruebas = []; clientes = [];
  }

  /* ---------- Formularios: eventos ---------- */
  document.getElementById("btnNuevaPrueba").addEventListener("click", function(){
    limpiarFormPrueba(); mostrarFormPrueba(true);
  });
  document.getElementById("prCancel").addEventListener("click", function(){
    limpiarFormPrueba(); mostrarFormPrueba(false);
  });
  document.getElementById("prEntrega").addEventListener("change", function(){
    var v = document.getElementById("prEntrega").value;
    if(v) document.getElementById("prVence").value = sumarDias(v, 3);
  });
  document.getElementById("prForm").addEventListener("submit", function(e){
    e.preventDefault();
    formErr("prErr", "");
    var precioTxt = (document.getElementById("prPrecio").value || "").trim();
    var datos = {
      negocio: (document.getElementById("prNegocio").value || "").trim(),
      contacto: (document.getElementById("prContacto").value || "").trim(),
      nicho: (document.getElementById("prNicho").value || "").trim(),
      ciudad: (document.getElementById("prCiudad").value || "").trim(),
      fechaEntrega: document.getElementById("prEntrega").value || "",
      fechaVence: document.getElementById("prVence").value || "",
      enlaceMuestra: (document.getElementById("prEnlace").value || "").trim(),
      precio: precioTxt === "" ? null : Number(precioTxt),
      estado: document.getElementById("prEstado").value,
      notas: (document.getElementById("prNotas").value || "").trim()
    };
    if(!datos.negocio) return formErr("prErr", "Escribe el nombre del negocio.");
    if(!datos.fechaEntrega || !datos.fechaVence) return formErr("prErr", "Pon la fecha de entrega de la muestra y la de vencimiento de la prueba.");
    if(!PREVIEW) datos.actualizadoEn = stamp();
    var btn = document.getElementById("prSave");
    btn.disabled = true;
    var op;
    if(editPruebaId){ op = colUpdate("pruebas", editPruebaId, datos); }
    else { if(!PREVIEW) datos.creadoEn = stamp(); op = colAdd("pruebas", datos); }
    op.then(function(){ limpiarFormPrueba(); mostrarFormPrueba(false); })
      .catch(function(){ formErr("prErr", "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo."); })
      .then(function(){ btn.disabled = false; });
  });

  document.getElementById("btnNuevoCliente").addEventListener("click", function(){
    limpiarFormCliente(); mostrarFormCliente(true);
  });
  document.getElementById("clCancel").addEventListener("click", function(){
    limpiarFormCliente(); mostrarFormCliente(false);
  });
  document.getElementById("clForm").addEventListener("submit", function(e){
    e.preventDefault();
    formErr("clErr", "");
    var cobradoTxt = (document.getElementById("clCobrado").value || "").trim();
    var datos = {
      negocio: (document.getElementById("clNegocio").value || "").trim(),
      contacto: (document.getElementById("clContacto").value || "").trim(),
      producto: (document.getElementById("clProducto").value || "").trim(),
      cobrado: cobradoTxt === "" ? NaN : Number(cobradoTxt),
      estadoPago: document.getElementById("clEstadoPago").value,
      fechaEntrega: document.getElementById("clFechaEntrega").value || "",
      enlaceEntrega: (document.getElementById("clEnlace").value || "").trim(),
      notas: (document.getElementById("clNotas").value || "").trim()
    };
    if(!datos.negocio) return formErr("clErr", "Escribe el nombre del negocio.");
    if(!datos.producto) return formErr("clErr", "Escribe qué se le vendió.");
    if(isNaN(datos.cobrado)) return formErr("clErr", "Escribe cuánto se le cobró.");
    if(!PREVIEW) datos.actualizadoEn = stamp();
    var btn = document.getElementById("clSave");
    btn.disabled = true;
    var op;
    if(editClienteId){ op = colUpdate("clientes", editClienteId, datos); }
    else { if(!PREVIEW) datos.creadoEn = stamp(); op = colAdd("clientes", datos); }
    op.then(function(){ limpiarFormCliente(); mostrarFormCliente(false); })
      .catch(function(){ formErr("clErr", "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo."); })
      .then(function(){ btn.disabled = false; });
  });

  /* ---------- Acceso (mismo patrón de la casa, solo administrador) ---------- */
  var lock = document.getElementById("lockBox");
  var panel = document.getElementById("panelView");
  var denied = document.getElementById("deniedView");
  var lockForm = document.getElementById("lockForm");
  var lockErr = document.getElementById("lockErr");

  function showErr(msg){ if(lockErr){ lockErr.textContent = msg; lockErr.classList.add("show"); } }
  function hideErr(){ if(lockErr){ lockErr.textContent = ""; lockErr.classList.remove("show"); } }
  function show(el){
    [lock, panel, denied].forEach(function(v){ if(v) v.style.display = "none"; });
    if(el) el.style.display = "block";
  }

  if(PREVIEW){
    var who = document.getElementById("adminEmail");
    if(who) who.textContent = ADMIN_EMAIL + " (vista previa)";
    show(panel);
    var h = (location.hash || "").replace("#", "");
    if(["prospectos","clientes","panel"].indexOf(h) >= 0) activarTab(h);
    startListening();
    return;
  }

  if(!window.PA_FIREBASE || !window.PA_FIREBASE.auth || !window.PA_FIREBASE.db){
    if(lockForm) lockForm.style.display = "none";
    showErr("La conexión con la base de datos no está configurada todavía. Revisa assets/firebase-config.js.");
    return;
  }
  auth = window.PA_FIREBASE.auth;
  db = window.PA_FIREBASE.db;

  var AUTH_ERRORS = {
    "auth/invalid-credential": "Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.",
    "auth/wrong-password": "Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.",
    "auth/user-not-found": "Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.",
    "auth/invalid-email": "Escribe un correo válido.",
    "auth/too-many-requests": "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
    "auth/network-request-failed": "Sin conexión. Revisa tu internet e inténtalo de nuevo."
  };
  if(lockForm){
    lockForm.addEventListener("submit", function(e){
      e.preventDefault();
      hideErr();
      var email = (document.getElementById("loginEmail").value || "").trim();
      var pass = document.getElementById("loginPass").value || "";
      if(!email || !pass){ showErr("Escribe tu correo y tu contraseña."); return; }
      var btn = lockForm.querySelector("button[type='submit']");
      if(btn){ btn.disabled = true; btn.textContent = "Entrando…"; }
      auth.signInWithEmailAndPassword(email, pass).catch(function(err){
        showErr(AUTH_ERRORS[err && err.code] || "No se pudo iniciar sesión. Inténtalo de nuevo.");
      }).then(function(){
        if(btn){ btn.disabled = false; btn.textContent = "Entrar"; }
      });
    });
  }

  auth.onAuthStateChanged(function(user){
    if(!user){ stopListening(); show(lock); return; }
    if((user.email || "").toLowerCase() === ADMIN_EMAIL){
      var who = document.getElementById("adminEmail");
      if(who) who.textContent = user.email;
      show(panel);
      var h = (location.hash || "").replace("#", "");
      if(["prospectos","clientes","panel"].indexOf(h) >= 0) activarTab(h);
      startListening();
    } else {
      stopListening();
      var de = document.getElementById("deniedEmail");
      if(de) de.textContent = user.email || "una cuenta de cliente";
      show(denied);
    }
  });

  ["btnLogout", "btnSwitchAdmin"].forEach(function(id){
    var b = document.getElementById(id);
    if(b) b.addEventListener("click", function(){ auth.signOut(); });
  });
})();

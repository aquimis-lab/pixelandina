/* PixelAndina · Apartado «Captaciones» del panel interno
   (panel-interno.html; archivo compañero de panel-interno.js,
   que no se toca). Una colección nueva, «captaciones», con un
   documento por día (id = fecha «YYYY-MM-DD») y tres bloques
   independientes, cada uno con su propio sello de actualización:
   · web — tráfico de pixelandina.online según Umami.
   · canales — captación por canal según el registro de
     prospectos y los cortes de los chats.
   · social — seguidores por plataforma según cortes
     verificados de cada plataforma.
   Cada bloque guarda además su método de lectura
   (webMetodo / canalesMetodo / socialMetodo) cuando el
   corte trae datos de ese bloque, y el sello lo muestra.
   Los canales registran también ventasMonto (ventas en
   dinero del día) y cada plataforma social puede anotar
   leidoEn (hora de la lectura del corte).
   Regla de honestidad de la casa: ningún número inventado ni
   estimado. Lo que no está registrado se muestra como «—» o
   no se muestra, y los totales solo suman los documentos que
   existen, indicando cuántos días con registro suman.
   Modo vista previa: si window.PA_PREVIEW trae «captaciones»,
   trabaja en memoria sin Firebase (solo revisión visual). */
(function(){
  "use strict";

  var ADMIN_EMAIL = "tonnylve2@gmail.com";
  var PREVIEW = window.PA_PREVIEW || null;

  /* ---------- Catálogos ---------- */
  var WEB_METRICAS = [
    ["visitas", "Visitas"],
    ["visitantes", "Visitantes"],
    ["paginas", "Páginas vistas"],
    ["clicsWhatsapp", "Clics a WhatsApp"],
    ["clicsHotmart", "Clics a Hotmart"]
  ];
  var FUENTES = [
    ["instagram", "Instagram"],
    ["tiktok", "TikTok"],
    ["facebook", "Facebook"],
    ["google", "Google"],
    ["directo", "Directo"],
    ["otros", "Otros"]
  ];
  var CANALES = [
    ["whatsapp1", "WhatsApp línea 1"],
    ["whatsapp2", "WhatsApp línea 2"],
    ["instagram", "Instagram DM"],
    ["facebook", "Facebook DM"],
    ["correo", "Correo"],
    ["linkedin", "LinkedIn"]
  ];
  var METRICAS = [
    ["contactados", "Contactados"],
    ["respuestas", "Respuestas"],
    ["interesados", "Interesados"],
    ["muestrasPedidas", "Muestras pedidas"],
    ["muestrasEntregadas", "Muestras entregadas"],
    ["ventas", "Ventas"]
  ];
  var PASOS = [
    ["contactados", "Contactados"],
    ["respuestas", "Respondieron"],
    ["interesados", "Interesados"],
    ["muestrasPedidas", "Pidieron muestra"],
    ["muestrasEntregadas", "Muestra entregada"],
    ["ventas", "Venta"]
  ];
  var SOCIAL = [
    ["instagram", "Instagram"],
    ["tiktok", "TikTok"],
    ["facebook", "Facebook"],
    ["linkedin", "LinkedIn"],
    ["telegram", "Telegram"],
    ["youtube", "YouTube"]
  ];

  /* ---------- Ayudantes (mismo patrón de panel-interno.js) ---------- */
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function hoyGY(){
    try{ return new Date().toLocaleDateString("en-CA", { timeZone:"America/Guayaquil" }); }
    catch(e){ var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
  }
  function sumarDias(iso, n){
    var t = Date.parse(iso + "T00:00:00Z");
    if(isNaN(t)) return iso;
    return new Date(t + n * 86400000).toISOString().slice(0, 10);
  }
  function fmtFecha(iso){
    if(!iso) return "—";
    var t = Date.parse(iso + "T00:00:00Z");
    if(isNaN(t)) return iso;
    return new Date(t).toLocaleDateString("es-EC", { timeZone:"UTC", day:"numeric", month:"short", year:"numeric" });
  }
  function num(v){
    if(v == null || v === "") return null;
    var n = Number(v);
    return isNaN(n) ? null : n;
  }
  function fmtNum(v){
    var n = num(v);
    return n === null ? "—" : n.toLocaleString("es-EC");
  }
  function fmtDinero(v){
    var n = num(v);
    return n === null ? "—" : "$ " + n.toLocaleString("es-EC", { minimumFractionDigits:2, maximumFractionDigits:2 });
  }
  function fmtPct(x){
    if(x == null || isNaN(x)) return "—";
    var v = Math.round(x * 10) / 10;
    return v.toLocaleString("es-EC", { maximumFractionDigits:1 }) + " %";
  }
  function tsDate(ts){
    if(!ts) return null;
    if(typeof ts.toDate === "function"){ try{ return ts.toDate(); }catch(e){ return null; } }
    if(ts instanceof Date) return isNaN(ts.getTime()) ? null : ts;
    if(typeof ts.seconds === "number") return new Date(ts.seconds * 1000);
    if(typeof ts === "string" || typeof ts === "number"){ var d = new Date(ts); return isNaN(d.getTime()) ? null : d; }
    return null;
  }
  function fmtStamp(ts){
    var d = tsDate(ts);
    if(!d) return null;
    return d.toLocaleDateString("es-EC", { timeZone:"America/Guayaquil", day:"numeric", month:"short", year:"numeric" }) +
      " · " + d.toLocaleTimeString("es-EC", { timeZone:"America/Guayaquil", hour:"2-digit", minute:"2-digit" });
  }
  function stamp(){
    if(PREVIEW) return new Date();
    return firebase.firestore.FieldValue.serverTimestamp();
  }
  function $(id){ return document.getElementById(id); }

  /* ---------- Estado ---------- */
  var dias = [];      /* documentos de «captaciones», fecha desc */
  var diaSel = null;  /* fecha elegida en el selector (canales/social) */
  var db = null, auth = null, unsub = null;

  function docPorFecha(fecha){
    for(var i = 0; i < dias.length; i++) if(dias[i].fecha === fecha) return dias[i];
    return null;
  }
  function docsEntre(desde, hasta){
    return dias.filter(function(d){ return d.fecha >= desde && d.fecha <= hasta; });
  }
  function tieneWeb(d){ return !!(d && d.web && Object.keys(d.web).length); }
  function tieneCanales(d){ return !!(d && d.canales && Object.keys(d.canales).length); }
  function tieneSocial(d){ return !!(d && d.social && Object.keys(d.social).length); }

  /* ---------- Pestaña propia ----------
     panel-interno.js solo conoce sus tres pestañas; esta se
     activa y desactiva aquí, escuchando los clics de todas. */
  function activarCap(on){
    var btn = document.querySelector(".tab[data-tab='captaciones']");
    var pane = $("pane-captaciones");
    if(btn) btn.classList.toggle("on", on);
    if(pane) pane.classList.toggle("on", on);
    if(on){
      ["prospectos", "clientes", "panel"].forEach(function(t){
        var b = document.querySelector(".tab[data-tab='" + t + "']");
        var p = $("pane-" + t);
        if(b) b.classList.remove("on");
        if(p) p.classList.remove("on");
      });
      if(history.replaceState) history.replaceState(null, "", "#captaciones");
    }
  }
  document.querySelectorAll(".tab[data-tab]").forEach(function(btn){
    btn.addEventListener("click", function(){
      activarCap(btn.getAttribute("data-tab") === "captaciones");
    });
  });

  /* ---------- Sellos de fuente y actualización ---------- */
  function selloMasReciente(campo){
    var mejor = null;
    dias.forEach(function(d){
      var f = tsDate(d[campo]);
      if(f && (!mejor || f > mejor)) mejor = f;
    });
    return mejor ? fmtStamp(mejor) : null;
  }
  function metodoDe(campo){
    /* «dias» viene ordenado por fecha descendente: el método
       visible es el del día más reciente que lo trae. */
    for(var i = 0; i < dias.length; i++){
      if(dias[i][campo]) return String(dias[i][campo]);
    }
    return null;
  }
  function renderSellos(){
    var w = selloMasReciente("webActualizadoEn");
    var wm = metodoDe("webMetodo");
    $("selloWeb").textContent = "Tráfico web · Fuente: Umami" + (wm ? " · " + wm : "") + " · " + (w ? "actualizado el " + w : "sin datos cargados aún");
    var c = selloMasReciente("canalesActualizadoEn");
    var cm = metodoDe("canalesMetodo");
    $("selloCanales").textContent = "Captación por canal · Fuente: registro de prospectos y cortes de los chats" + (cm ? " · " + cm : "") + " · " + (c ? "actualizado el " + c : "sin datos cargados aún");
    var s = selloMasReciente("socialActualizadoEn");
    var sm = metodoDe("socialMetodo");
    $("selloSocial").textContent = "Redes sociales · Fuente: cortes verificados de cada plataforma" + (sm ? " · " + sm : "") + " · " + (s ? "actualizado el " + s : "sin datos cargados aún");
  }

  /* ---------- Bloque web ---------- */
  function sumaEn(lista, leer){
    var hay = false, s = 0;
    lista.forEach(function(d){
      var v = leer(d);
      if(v !== null){ hay = true; s += v; }
    });
    return hay ? s : null;
  }
  function sumaWeb(lista, clave){
    return sumaEn(lista, function(d){ return tieneWeb(d) ? num(d.web[clave]) : null; });
  }
  function rangoHTML(titulo, nota, lista){
    var celdas = WEB_METRICAS.map(function(m){
      return "<div><b>" + esc(fmtNum(sumaWeb(lista, m[0]))) + "</b><span>" + esc(m[1]) + "</span></div>";
    }).join("");
    return "<div class='cap-rango'><h4 class='cap-h4'>" + esc(titulo) +
      (nota ? " <span>· " + esc(nota) + "</span>" : "") +
      "</h4><div class='pstat pstat-5' style='margin-bottom:0'>" + celdas + "</div></div>";
  }
  function renderWeb(){
    var conWeb = dias.filter(tieneWeb);
    $("capWebContenido").style.display = conWeb.length ? "block" : "none";
    $("capWebVacio").style.display = conWeb.length ? "none" : "block";
    if(!conWeb.length) return;
    var hoy = hoyGY();
    var listaHoy = docsEntre(hoy, hoy).filter(tieneWeb);
    var listaAyer = docsEntre(sumarDias(hoy, -1), sumarDias(hoy, -1)).filter(tieneWeb);
    var lista7 = docsEntre(sumarDias(hoy, -6), hoy).filter(tieneWeb);
    var lista30 = docsEntre(sumarDias(hoy, -29), hoy).filter(tieneWeb);
    $("capRangos").innerHTML =
      rangoHTML("Hoy", fmtFecha(hoy) + (listaHoy.length ? "" : " · sin registro"), listaHoy) +
      rangoHTML("Ayer", fmtFecha(sumarDias(hoy, -1)) + (listaAyer.length ? "" : " · sin registro"), listaAyer) +
      rangoHTML("Últimos 7 días", lista7.length + (lista7.length === 1 ? " día" : " días") + " con registro", lista7) +
      rangoHTML("Últimos 30 días", lista30.length + (lista30.length === 1 ? " día" : " días") + " con registro", lista30);
    /* Fuentes: suma de los últimos 7 días registrados */
    var sumas = FUENTES.map(function(f){
      return { clave: f[0], nombre: f[1], total: sumaEn(lista7, function(d){ return (d.web && d.web.fuentes) ? num(d.web.fuentes[f[0]]) : null; }) };
    }).filter(function(x){ return x.total !== null; });
    if(!sumas.length){
      $("capFuentes").innerHTML = "<p class='small'>Sin fuentes registradas en los últimos 7 días.</p>";
    } else {
      var max = 0;
      sumas.forEach(function(x){ if(x.total > max) max = x.total; });
      sumas.sort(function(a, b){ return b.total - a.total; });
      $("capFuentes").innerHTML = sumas.map(function(x){
        var pct = max > 0 ? Math.round(x.total / max * 100) : 0;
        return "<div class='cap-bar-row'><span>" + esc(x.nombre) + "</span>" +
          "<span class='cap-bar'><i style='width:" + pct + "%'></i></span><b>" + esc(fmtNum(x.total)) + "</b></div>";
      }).join("") + "<p class='small'>Suma de " + lista7.length + (lista7.length === 1 ? " día" : " días") + " con registro.</p>";
    }
    /* Tabla diaria: últimos 14 días con documento web */
    $("capTablaWeb").innerHTML = conWeb.slice(0, 14).map(function(d){
      return "<tr><th>" + esc(fmtFecha(d.fecha)) + "</th>" + WEB_METRICAS.map(function(m){
        return "<td>" + esc(fmtNum(d.web[m[0]])) + "</td>";
      }).join("") + "</tr>";
    }).join("");
  }

  /* ---------- Bloque canales ---------- */
  function diasConCanales(){ return dias.filter(tieneCanales); }
  function sumaCanal(doc, clave){
    return sumaEn(CANALES, function(c){ var m = doc.canales[c[0]]; return m ? num(m[clave]) : null; });
  }
  function renderCanales(){
    var lista = diasConCanales();
    $("capCanalesContenido").style.display = lista.length ? "block" : "none";
    $("capCanalesVacio").style.display = lista.length ? "none" : "block";
    if(!lista.length){ diaSel = null; return; }
    var hoy = hoyGY();
    var fechas = lista.map(function(d){ return d.fecha; });
    if(!diaSel || fechas.indexOf(diaSel) < 0) diaSel = fechas.indexOf(hoy) >= 0 ? hoy : fechas[0];
    var sel = $("capDiaSel");
    sel.innerHTML = lista.map(function(d){
      return "<option value='" + esc(d.fecha) + "'" + (d.fecha === diaSel ? " selected" : "") + ">" +
        esc(fmtFecha(d.fecha)) + (d.parcial ? " · corte en curso" : "") + "</option>";
    }).join("");
    var doc = docPorFecha(diaSel);
    $("capParcialChip").innerHTML = (doc && doc.parcial) ? "<span class='chip warn'>Corte en curso</span>" : "";
    /* Tabla por canal */
    $("capTablaCanales").innerHTML = CANALES.map(function(c){
      var m = (doc.canales && doc.canales[c[0]]) || null;
      var contactados = m ? num(m.contactados) : null;
      var respuestas = m ? num(m.respuestas) : null;
      var tasa = (contactados !== null && contactados > 0 && respuestas !== null) ? (respuestas / contactados * 100) : null;
      return "<tr><th>" + esc(c[1]) + "</th>" +
        "<td>" + esc(fmtNum(contactados)) + "</td>" +
        "<td>" + esc(fmtNum(respuestas)) + "</td>" +
        "<td>" + esc(fmtPct(tasa)) + "</td>" +
        "<td>" + esc(fmtNum(m ? m.interesados : null)) + "</td>" +
        "<td>" + esc(fmtNum(m ? m.muestrasPedidas : null)) + "</td>" +
        "<td>" + esc(fmtNum(m ? m.muestrasEntregadas : null)) + "</td>" +
        "<td>" + esc(fmtNum(m ? m.ventas : null)) + "</td>" +
        "<td>" + esc(fmtDinero(m ? m.ventasMonto : null)) + "</td></tr>";
    }).join("");
    /* Embudo del día: suma de canales, con % entre pasos */
    var valores = PASOS.map(function(p){ return sumaCanal(doc, p[0]); });
    var max = 0;
    valores.forEach(function(v){ if(v !== null && v > max) max = v; });
    $("capEmbudo").innerHTML = PASOS.map(function(p, i){
      var v = valores[i];
      var pctBar = (v !== null && max > 0) ? Math.round(v / max * 100) : 0;
      var pctPaso = "";
      if(i > 0){
        var prev = valores[i - 1];
        pctPaso = (v !== null && prev !== null && prev > 0)
          ? "<span class='cap-pct'>" + esc(fmtPct(v / prev * 100)) + " del paso anterior</span>"
          : "<span class='cap-pct'>— del paso anterior</span>";
      }
      return "<div><div class='cap-step-top'><span>" + esc(p[1]) + "</span>" + pctPaso + "<b>" + esc(fmtNum(v)) + "</b></div>" +
        "<div class='cap-bar'><i style='width:" + pctBar + "%'></i></div></div>";
    }).join("");
    var notas = $("capNotasDia");
    if(doc.notas){
      notas.textContent = "Notas del día: " + doc.notas;
      notas.style.display = "block";
    } else {
      notas.textContent = "";
      notas.style.display = "none";
    }
  }
  $("capDiaSel").addEventListener("change", function(){
    diaSel = this.value;
    renderCanales();
    renderSocial();
  });

  /* ---------- Bloque social ---------- */
  function entradaSocial(clave){
    var sel = diaSel ? docPorFecha(diaSel) : null;
    if(sel && sel.social && sel.social[clave]) return { datos: sel.social[clave], fecha: sel.fecha, delDia: true };
    for(var i = 0; i < dias.length; i++){
      if(dias[i].social && dias[i].social[clave]) return { datos: dias[i].social[clave], fecha: dias[i].fecha, delDia: dias[i].fecha === diaSel };
    }
    return null;
  }
  function renderSocial(){
    var hayAlguna = SOCIAL.some(function(p){ return entradaSocial(p[0]) !== null; });
    $("capSocial").style.display = hayAlguna ? "grid" : "none";
    $("capSocialVacio").style.display = hayAlguna ? "none" : "block";
    if(!hayAlguna) return;
    var hoy = hoyGY();
    var lista7 = docsEntre(sumarDias(hoy, -6), hoy);
    $("capSocial").innerHTML = SOCIAL.map(function(p){
      var e = entradaSocial(p[0]);
      if(!e) return "<div><span class='nm'>" + esc(p[1]) + "</span><span class='sin'>sin datos cargados aún</span></div>";
      var suma7 = sumaEn(lista7, function(d){ return (d.social && d.social[p[0]]) ? num(d.social[p[0]].nuevos) : null; });
      var dias7 = lista7.filter(function(d){ return d.social && d.social[p[0]] && num(d.social[p[0]].nuevos) !== null; }).length;
      var nuevos = num(e.datos.nuevos);
      return "<div><span class='nm'>" + esc(p[1]) + "</span>" +
        "<b>" + esc(fmtNum(e.datos.total)) + "</b><span class='sub'>seguidores" + (e.delDia ? "" : " · último dato: " + esc(fmtFecha(e.fecha))) + "</span>" +
        (e.datos.leidoEn ? "<span class='sub'>leído " + esc(e.datos.leidoEn) + "</span>" : "") +
        (nuevos !== null ? "<span class='new'>+" + esc(fmtNum(nuevos)) + " nuevos · " + esc(fmtFecha(e.fecha)) + "</span>" : "<span class='sub'>Nuevos del día: —</span>") +
        "<span class='sub'>Últimos 7 días: " + (suma7 !== null ? "+" + esc(fmtNum(suma7)) + " nuevos (" + dias7 + (dias7 === 1 ? " día" : " días") + " con registro)" : "—") + "</span></div>";
    }).join("");
  }

  function renderAll(){ renderSellos(); renderWeb(); renderCanales(); renderSocial(); }

  /* ---------- Formulario «Corte del día» ---------- */
  function construirGrillas(){
    var thM = METRICAS.map(function(m){ return "<th>" + esc(m[1]) + "</th>"; }).join("");
    $("capFormCanales").innerHTML = "<table class='cap-table'><thead><tr><th>Canal</th>" + thM + "<th>Ventas $</th></tr></thead><tbody>" +
      CANALES.map(function(c){
        return "<tr><th>" + esc(c[1]) + "</th>" + METRICAS.map(function(m){
          return "<td><input type='number' min='0' step='1' placeholder='—' id='capC-" + c[0] + "-" + m[0] + "' aria-label='" + esc(c[1] + " · " + m[1]) + "'></td>";
        }).join("") +
          "<td><input type='number' min='0' step='0.01' placeholder='—' id='capC-" + c[0] + "-ventasMonto' aria-label='" + esc(c[1] + " · Ventas $") + "'></td></tr>";
      }).join("") + "</tbody></table>";
    $("capFormSocial").innerHTML = "<table class='cap-table'><thead><tr><th>Plataforma</th><th>Seguidores totales</th><th>Nuevos del día</th><th>Leído a las</th></tr></thead><tbody>" +
      SOCIAL.map(function(p){
        return "<tr><th>" + esc(p[1]) + "</th>" +
          "<td><input type='number' min='0' step='1' placeholder='—' id='capS-" + p[0] + "-total' aria-label='" + esc(p[1] + " · total") + "'></td>" +
          "<td><input type='number' min='0' step='1' placeholder='—' id='capS-" + p[0] + "-nuevos' aria-label='" + esc(p[1] + " · nuevos") + "'></td>" +
          "<td><input type='text' placeholder='—' id='capS-" + p[0] + "-leidoEn' aria-label='" + esc(p[1] + " · leído a las") + "'></td></tr>";
      }).join("") + "</tbody></table>";
  }
  var numInvalido = false;
  function leerNum(id){
    var el = $(id);
    if(!el) return null;
    var t = (el.value || "").trim();
    if(t === "") return null;
    var n = Number(t);
    if(isNaN(n) || n < 0){ numInvalido = true; return null; }
    return n;
  }
  function capErr(msg){
    var el = $("capErr");
    if(!el) return;
    if(msg){ el.textContent = msg; el.classList.add("show"); }
    else { el.textContent = ""; el.classList.remove("show"); }
  }
  function capOk(msg){
    var el = $("capOk");
    if(!el) return;
    if(msg){ el.textContent = msg; el.classList.add("show"); }
    else { el.textContent = ""; el.classList.remove("show"); }
  }
  function limpiarCorte(){
    document.querySelectorAll("#capForm input[type='number']").forEach(function(i){ i.value = ""; });
    document.querySelectorAll("#capForm input[type='text']").forEach(function(i){ i.value = ""; });
    $("capNotas").value = "";
    $("capParcial").checked = false;
  }
  function fusionarPreview(fecha, data){
    var doc = null;
    PREVIEW.captaciones = PREVIEW.captaciones || [];
    PREVIEW.captaciones.forEach(function(d){ if((d.fecha || d.id) === fecha) doc = d; });
    if(!doc){ doc = { fecha: fecha }; PREVIEW.captaciones.push(doc); }
    ["web", "canales", "social"].forEach(function(b){
      if(!data[b]) return;
      doc[b] = doc[b] || {};
      for(var k in data[b]){
        if(data[b][k] && typeof data[b][k] === "object" && !Array.isArray(data[b][k]) && doc[b][k] && typeof doc[b][k] === "object"){
          for(var k2 in data[b][k]) doc[b][k][k2] = data[b][k][k2];
        } else doc[b][k] = data[b][k];
      }
    });
    ["webActualizadoEn", "canalesActualizadoEn", "socialActualizadoEn", "webMetodo", "canalesMetodo", "socialMetodo", "parcial", "notas"].forEach(function(k){
      if(data[k] !== undefined) doc[k] = data[k];
    });
    dias = normalizar(PREVIEW.captaciones);
  }
  function guardarCorte(e){
    e.preventDefault();
    capErr(""); capOk("");
    numInvalido = false;
    var fecha = $("capFecha").value || "";
    if(!fecha) return capErr("Elige la fecha del corte.");
    var data = {}, hayAlgo = false;
    /* Web: solo se escribe lo que trae algún número */
    var web = {}, hayWeb = false;
    WEB_METRICAS.forEach(function(m){
      var v = leerNum("capW-" + m[0]);
      if(v !== null){ web[m[0]] = v; hayWeb = true; }
    });
    var fuentes = {}, hayFuentes = false;
    FUENTES.forEach(function(f){
      var v = leerNum("capF-" + f[0]);
      if(v !== null){ fuentes[f[0]] = v; hayFuentes = true; }
    });
    if(hayFuentes){ web.fuentes = fuentes; hayWeb = true; }
    if(hayWeb){ data.web = web; data.webActualizadoEn = stamp(); data.webMetodo = $("capWebMetodo").value; hayAlgo = true; }
    /* Canales */
    var canales = {}, hayCanales = false;
    CANALES.forEach(function(c){
      var m = {}, hay = false;
      METRICAS.forEach(function(mt){
        var v = leerNum("capC-" + c[0] + "-" + mt[0]);
        if(v !== null){ m[mt[0]] = v; hay = true; }
      });
      var vm = leerNum("capC-" + c[0] + "-ventasMonto");
      if(vm !== null){ m.ventasMonto = vm; hay = true; }
      if(hay){ canales[c[0]] = m; hayCanales = true; }
    });
    if(hayCanales){ data.canales = canales; data.canalesActualizadoEn = stamp(); data.canalesMetodo = $("capCanalesMetodo").value; hayAlgo = true; }
    /* Social */
    var social = {}, haySocial = false;
    SOCIAL.forEach(function(p){
      var s = {}, hay = false;
      ["total", "nuevos"].forEach(function(k){
        var v = leerNum("capS-" + p[0] + "-" + k);
        if(v !== null){ s[k] = v; hay = true; }
      });
      var leidoEl = $("capS-" + p[0] + "-leidoEn");
      var leido = leidoEl ? (leidoEl.value || "").trim() : "";
      if(leido){ s.leidoEn = leido; hay = true; }
      if(hay){ social[p[0]] = s; haySocial = true; }
    });
    if(haySocial){ data.social = social; data.socialActualizadoEn = stamp(); data.socialMetodo = $("capSocialMetodo").value; hayAlgo = true; }
    if(numInvalido) return capErr("Revisa los números: solo se aceptan valores de 0 en adelante.");
    data.parcial = $("capParcial").checked;
    var notas = ($("capNotas").value || "").trim();
    if(notas) data.notas = notas;
    if(!hayAlgo && !notas && !data.parcial) return capErr("El corte está vacío: escribe al menos un número, una nota o marca el corte parcial.");
    var btn = $("capSave");
    btn.disabled = true;
    var op;
    if(PREVIEW){ fusionarPreview(fecha, data); op = Promise.resolve(); }
    else op = db.collection("captaciones").doc(fecha).set(data, { merge: true });
    op.then(function(){
      limpiarCorte();
      capOk("Corte del " + fmtFecha(fecha) + " guardado.");
      if(PREVIEW) renderAll();
    }).catch(function(){
      capErr("No se pudo guardar el corte. Revisa tu conexión e inténtalo de nuevo.");
    }).then(function(){ btn.disabled = false; });
  }
  $("capForm").addEventListener("submit", guardarCorte);

  /* ---------- Suscripción en vivo ---------- */
  function normalizar(arr){
    var out = (arr || []).map(function(d){
      var x = {};
      for(var k in d) x[k] = d[k];
      x.fecha = d.fecha || d.id || "";
      return x;
    });
    out.sort(function(a, b){ return String(b.fecha).localeCompare(String(a.fecha)); });
    return out;
  }
  function startListening(){
    if(PREVIEW){ dias = normalizar(PREVIEW.captaciones); renderAll(); return; }
    if(unsub) return;
    unsub = db.collection("captaciones").onSnapshot(function(snap){
      dias = snap.docs.map(function(d){ var x = d.data() || {}; x.fecha = d.id; return x; });
      dias.sort(function(a, b){ return String(b.fecha).localeCompare(String(a.fecha)); });
      renderAll();
    }, function(){
      var v = $("capWebVacio");
      if(v && !dias.length){
        v.style.display = "block";
        v.innerHTML = "<p>No se pudieron cargar las captaciones. Revisa tu conexión; si el problema sigue, puede que las reglas de la base de datos aún no incluyan la colección «captaciones».</p>";
      }
    });
  }
  function stopListening(){
    if(unsub){ unsub(); unsub = null; }
    dias = []; diaSel = null;
  }

  /* ---------- Arranque y acceso (mismo patrón de la casa) ---------- */
  construirGrillas();
  $("capFecha").value = hoyGY();
  renderAll();

  if(PREVIEW){
    if((location.hash || "") === "#captaciones") activarCap(true);
    startListening();
    return;
  }
  if(!window.PA_FIREBASE || !window.PA_FIREBASE.auth || !window.PA_FIREBASE.db){
    capErr("La conexión con la base de datos no está configurada todavía. Revisa assets/firebase-config.js.");
    return;
  }
  auth = window.PA_FIREBASE.auth;
  db = window.PA_FIREBASE.db;
  auth.onAuthStateChanged(function(user){
    if(user && (user.email || "").toLowerCase() === ADMIN_EMAIL){
      if((location.hash || "") === "#captaciones") activarCap(true);
      startListening();
    } else {
      stopListening();
    }
  });
})();

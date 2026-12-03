/* PixelAndina — Sofi en la web (botón flotante).
   Sofi atiende al visitante con el MISMO protocolo de ventas de WhatsApp
   («Pruébalo primero»): se presenta, conoce el negocio, ofrece la MUESTRA
   GRATUITA de 7 días y CIERRA EL ACUERDO EN EL MISMO CHAT (orden de
   Anthony, 2026-12-03): servicio y precio cerrado ($69 según el rubro,
   40% de anticipo por transferencia y 60% a la entrega), sin dirigir al
   cliente a WhatsApp ni a Telegram para cerrar. El acuerdo —o la muestra,
   si prefiere ver primero— queda registrado en Firestore (colección
   «prospectos», misma forma que el formulario de ventas) y Sofi ejecuta
   desde el panel: ella contacta al cliente a su WhatsApp con la muestra.
   Sin precios por adelantado durante la conversación: si el visitante
   pregunta, responde con el ancla suave («desde $29, según su
   necesidad») y vuelve a la muestra.
   La cabecera y el botón se renombran a «Sofi» desde aquí, sin tocar
   el HTML de cada página. */
(function(){
  "use strict";
  var btn = document.getElementById("chatBtn");
  var panel = document.getElementById("chatPanel");
  var msgs = document.getElementById("chatMsgs");
  var chipsBox = document.getElementById("chatChips");
  var form = document.getElementById("chatForm");
  var input = document.getElementById("chatInput");
  var closeBtn = document.getElementById("chatClose");
  if(!btn || !panel) return;

  /* La cara de Sofi: botón y cabecera */
  try{
    var nodes = btn.childNodes;
    for(var i = 0; i < nodes.length; i++){
      if(nodes[i].nodeType === 3 && nodes[i].nodeValue.trim()){ nodes[i].nodeValue = "Sofi"; break; }
    }
    btn.setAttribute("aria-label", "Hablar con Sofi, de PixelAndina");
    var headB = panel.querySelector(".chat-head b");
    var headS = panel.querySelector(".chat-head span");
    if(headB) headB.textContent = "Sofi · PixelAndina";
    if(headS) headS.textContent = "Te preparo la muestra gratuita de la página de tu negocio";
    panel.setAttribute("aria-label", "Chat con Sofi, de PixelAndina");
    input.placeholder = "Escríbele a Sofi…";
  }catch(e){}

  var WA_NUM = "593962545589";
  var TG = "https://t.me/pixelandina";
  var started = false;
  var saving = false;
  var state = {
    step: "inicio",
    tipo: "", tipoLabel: "",
    vende: "", ciudad: "",
    nombre: "", negocio: "", contacto: "",
    catalogo: "", catalogoDetalle: "",
    acuerdo: ""
  };
  function tipoActual(){ return tipoByKey(state.tipo || "otro"); }

  var TIPOS = [
    { key:"tienda",   label:"Tienda o catálogo",        chip:"Tengo una tienda",   servicio:"Tienda en línea con catálogo y pedidos por WhatsApp", precio:69,
      oportunidad:"Los negocios como el tuyo venden mucho por WhatsApp y redes, y cada pedido toma tiempo porque el cliente pregunta producto por producto. Con tu página propia con catálogo, el cliente ve todo, arma su pedido y te llega ordenado a tu WhatsApp." },
    { key:"floreria", label:"Florería",                 chip:"Es una florería",    servicio:"Página web con catálogo de arreglos y pedidos", precio:69,
      oportunidad:"En una florería todo entra por los ojos: una página con tus arreglos en fotos grandes hace que el cliente elija en minutos y te pida directo, sin idas y vueltas por chat." },
    { key:"comida",   label:"Comida o restaurante",     chip:"Comida o restaurante", servicio:"Página web con menú y pedidos por WhatsApp", precio:69,
      oportunidad:"Con tu menú en una página propia, el cliente ve platos y precios y te pide en un toque — y ya no dependes de que te encuentren solo en las redes." },
    { key:"belleza",  label:"Belleza o salón",          chip:"Belleza o salón",    servicio:"Página web con servicios y reservas por WhatsApp", precio:69,
      oportunidad:"En belleza, la clienta decide por lo que ve: una página con tus servicios y tus trabajos hace que reserve con confianza y sin tener que preguntar todo por chat." },
    { key:"gimnasio", label:"Gimnasio",                 chip:"Es un gimnasio",     servicio:"Página web con planes y captación de inscritos", precio:69,
      oportunidad:"Un gimnasio se vende mostrando sus planes y su ambiente: con tu página, el interesado lo ve todo claro y te escribe listo para inscribirse." },
    { key:"servicios",label:"Servicios",                chip:"Ofrezco servicios",  servicio:"Página web para tu negocio de servicios", precio:69,
      oportunidad:"Cuando alguien busca un servicio, confía más en quien tiene su página propia con todo claro: qué hace, en qué zona y cómo contactarlo en un toque." },
    { key:"otro",     label:"Otro negocio",             chip:"Otro negocio",       servicio:"Página web para tu negocio", precio:69,
      oportunidad:"Con una página propia tu negocio se ve serio y vende mejor: el cliente ve lo que ofreces y te escribe en un toque, sin depender solo de las redes." }
  ];
  function tipoByKey(k){ for(var i=0;i<TIPOS.length;i++) if(TIPOS[i].key===k) return TIPOS[i]; return TIPOS[6]; }

  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function scrollDown(){ setTimeout(function(){ msgs.scrollTop = msgs.scrollHeight; }, 30); }
  function botSay(html, delay){
    var show = function(){
      var d = document.createElement("div");
      d.className = "msg bot"; d.innerHTML = html;
      msgs.appendChild(d); scrollDown();
      return d;
    };
    if(delay){ setTimeout(show, delay); return null; }
    return show();
  }
  function userSay(text){
    var d = document.createElement("div");
    d.className = "msg user"; d.textContent = text;
    msgs.appendChild(d); scrollDown();
  }
  function setChips(list){
    chipsBox.innerHTML = "";
    (list || []).forEach(function(c){
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = c.label;
      b.addEventListener("click", function(){ handleAction(c.act, c.label); });
      chipsBox.appendChild(b);
    });
  }
  function chipsTipos(){
    return TIPOS.map(function(t){ return { label:t.chip, act:"tipo:" + t.key }; });
  }
  function chipsOferta(){
    return [
      { label:"Sí, prepáramela", act:"oferta:si" },
      { label:"¿Cómo funciona?", act:"oferta:como" },
      { label:"¿Cuánto cuesta?", act:"oferta:precio" }
    ];
  }
  function track(name){
    try{ if(window.umami) window.umami.track(name); }catch(e){}
  }

  /* ---------- Flujo «Pruébalo primero» ---------- */
  function saludar(){
    state.step = "tipo";
    botSay("<p>Hola, soy <b>Sofi</b>, de <b>PixelAndina</b>. Ayudo a negocios como el tuyo a vender con su propia página web.</p><p>Cuéntame: <b>¿qué tipo de negocio tienes?</b></p>");
    setChips(chipsTipos());
  }
  function elegirTipo(t){
    state.tipo = t.key; state.tipoLabel = t.label;
    state.step = "vende";
    botSay("<p>" + t.oportunidad + "</p><p>Para preparar tu muestra necesito conocer lo tuyo: <b>¿qué vendes principalmente?</b> Cuéntamelo en una línea.</p>", 350);
    setChips([{ label:"Te lo cuento por WhatsApp", act:"saltar:vende" }]);
  }
  function trasVende(){
    state.step = "ciudad";
    botSay("<p>Perfecto. ¿En qué <b>ciudad</b> está tu negocio?</p>", 300);
    setChips([{ label:"Te lo digo por WhatsApp", act:"saltar:ciudad" }]);
  }
  function ofrecerMuestra(){
    state.step = "oferta";
    botSay("<p>Con eso ya puedo trabajar. Te propongo esto: <b>te preparo una muestra gratuita de la página de tu negocio</b>, con lo que vendes, para que la veas funcionando de verdad. Queda activa <b>7 días</b>, sin costo y sin compromiso.</p><p><b>¿Te la preparo?</b></p>", 350);
    setChips(chipsOferta());
  }
  function comoFunciona(){
    botSay("<p>Así de simple:</p><p><b>1.</b> Me cuentas de tu negocio aquí mismo.<br><b>2.</b> Te preparo la muestra con tus productos o servicios y queda activa 7 días para que la veas y la compartas.<br><b>3.</b> Si te gusta, la dejamos definitiva y te digo el precio cerrado por escrito antes de empezar.</p><p>Para ver la muestra <b>no pagas nada</b>.</p>", 300);
    setChips(chipsOferta());
  }
  function respuestaPrecio(){
    botSay("<p>Claro, te doy el número sin vueltas: nuestras páginas parten <b>desde $29</b>, según lo que necesite tu negocio.</p><p>Pero primero déjame mostrarte la <b>muestra gratuita de tu página</b>: cuando la veas, te digo el precio exacto de lo tuyo, por escrito y sin compromiso. <b>¿Te la preparo?</b></p>", 300);
    setChips(chipsOferta());
  }
  function pedirNombre(){
    state.step = "nombre";
    botSay("<p>¡Perfecto! Manos a la obra. Primero: <b>¿cómo te llamas?</b></p>", 300);
    setChips([]);
  }
  function pedirNegocio(){
    state.step = "negocio";
    botSay("<p>Encantada, <b>" + esc(state.nombre.split(" ")[0]) + "</b>. ¿Cómo se llama tu negocio?</p>", 300);
    setChips([{ label:"Todavía no tiene nombre", act:"saltar:negocio" }]);
  }
  function pedirContacto(){
    state.step = "contacto";
    botSay("<p>¿A qué <b>número de WhatsApp</b> te envío la muestra cuando esté lista? Escríbelo aquí (ej.: 099 123 4567).</p>", 300);
    setChips([]);
  }
  function pedirCatalogo(){
    state.step = "catalogo";
    botSay("<p>Última cosa: para armar la muestra con lo tuyo, <b>¿dónde tienes tus productos o servicios?</b></p>", 300);
    setChips([
      { label:"En mi Instagram o Facebook", act:"catalogo:redes" },
      { label:"Te mando fotos por WhatsApp", act:"catalogo:fotos" },
      { label:"Todavía no tengo fotos", act:"catalogo:sinfotos" }
    ]);
  }
  function trasCatalogo(){
    proponerAcuerdo();
  }
  function chipsAcuerdo(){
    return [
      { label:"Sí, cerramos el acuerdo", act:"acuerdo:si" },
      { label:"Primero quiero ver la muestra", act:"acuerdo:muestra" },
      { label:"¿Qué incluye?", act:"acuerdo:incluye" }
    ];
  }
  function proponerAcuerdo(){
    var t = tipoActual();
    state.step = "propuesta";
    botSay("<p>Ahora cerremos el acuerdo <b>aquí mismo</b>, sin tener que ir a otro lado:</p>" +
      "<p><b>1.</b> Te preparo tu muestra gratuita y la ves funcionando durante 7 días.<br>" +
      "<b>2.</b> Si te gusta, la dejamos definitiva: <b>" + t.servicio + "</b> por <b>$" + t.precio + "</b> — pagas <b>40% de anticipo</b> por transferencia para empezar y el <b>60% a la entrega</b>.<br>" +
      "<b>3.</b> Ese precio queda cerrado desde ahora, por escrito en tu registro.</p>" +
      "<p><b>¿Cerramos con este acuerdo?</b></p>", 350);
    setChips(chipsAcuerdo());
  }
  function queIncluye(){
    botSay("<p>El paquete incluye: tu página con diseño a la medida de tu negocio, tu catálogo o tus servicios con fotos, botón de pedidos directo a tu WhatsApp, tu ubicación y tu contacto en un toque, y una capacitación corta para que la manejes sin ayuda. La muestra gratuita es esa misma página, en versión de prueba por 7 días.</p><p>¿Cerramos el acuerdo?</p>", 300);
    setChips(chipsAcuerdo());
  }

  /* ---------- Registro del prospecto (misma forma que ventas.html) ---------- */
  function captureOrigin(){
    var entry = location.href, entryPage = (location.pathname.split("/").pop() || "index.html");
    try{
      entry = sessionStorage.getItem("pa_entry_url") || entry;
      entryPage = sessionStorage.getItem("pa_entry_page") || entryPage;
    }catch(e){}
    var qs = "";
    try{ qs = new URL(entry).search || ""; }catch(e){ qs = location.search || ""; }
    var params = new URLSearchParams(qs);
    var utm = [];
    ["utm_source","utm_medium","utm_campaign"].forEach(function(k){ var v = params.get(k); if(v) utm.push(k.replace("utm_","") + ": " + v); });
    var ua = navigator.userAgent || "";
    var device = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "Móvil" : "PC";
    var os = /Android/i.test(ua) ? "Android" : /iPhone|iPad|iPod/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "macOS" : /Linux/i.test(ua) ? "Linux" : "";
    return {
      pagina: entryPage,
      paginaUrl: entry,
      referrer: document.referrer || "Llegó directo (sin referente)",
      utm: utm.length ? utm.join(" · ") : "Sin UTM",
      dispositivo: device + (os ? " · " + os : ""),
      canal: "Chat web Sofi"
    };
  }
  function resumenConversacion(){
    var t = tipoActual();
    var partes = [];
    if(state.acuerdo === "cerrado"){
      partes.push("ACUERDO CERRADO EN EL CHAT WEB: " + t.servicio + " por $" + t.precio + " (40% de anticipo por transferencia, 60% a la entrega). El cliente aceptó el acuerdo en el chat. Primer paso: preparar su muestra gratuita.");
    } else {
      partes.push("Muestra gratuita pedida desde el chat web (el cliente prefirió ver primero la muestra; su precio cerrado si decide quedarse: $" + t.precio + ").");
    }
    partes.push("Tipo de negocio: " + state.tipoLabel + ".");
    if(state.vende) partes.push("Vende: " + state.vende + ".");
    if(state.ciudad) partes.push("Ciudad: " + state.ciudad + ".");
    partes.push("Catálogo: " + state.catalogo + (state.catalogoDetalle ? " — " + state.catalogoDetalle : "") + ".");
    return partes.join(" ").slice(0, 2000);
  }
  function cargarFirebase(){
    return new Promise(function(resolve, reject){
      if(window.PA_FIREBASE && window.PA_FIREBASE.db) return resolve(window.PA_FIREBASE);
      var base = "https://www.gstatic.com/firebasejs/10.12.2/";
      function load(src){
        return new Promise(function(res, rej){
          var s = document.createElement("script");
          s.src = src; s.onload = res; s.onerror = rej;
          document.head.appendChild(s);
        });
      }
      var chain = Promise.resolve();
      if(typeof firebase === "undefined" || !firebase.app){
        chain = chain.then(function(){ return load(base + "firebase-app-compat.js"); })
                     .then(function(){ return load(base + "firebase-auth-compat.js"); })
                     .then(function(){ return load(base + "firebase-firestore-compat.js"); });
      }
      chain.then(function(){ return load("assets/firebase-config.js"); })
        .then(function(){
          if(window.PA_FIREBASE && window.PA_FIREBASE.db) resolve(window.PA_FIREBASE);
          else reject(new Error("firebase-no-disponible"));
        })
        .catch(reject);
    });
  }
  function guardarProspecto(){
    var now = new Date();
    var t = tipoActual();
    var cerrado = state.acuerdo === "cerrado";
    var p = {
      id: "P-" + now.getTime().toString(36).toUpperCase(),
      fechaISO: now.toISOString(),
      fecha: now.toLocaleString("es-EC", { timeZone:"America/Guayaquil", dateStyle:"medium", timeStyle:"short" }),
      nombre: state.nombre.slice(0, 120),
      negocio: (state.negocio || "Por definir").slice(0, 160),
      necesidad: (cerrado ? "Acuerdo cerrado en web — " + t.servicio : "Muestra gratuita — " + state.tipoLabel).slice(0, 120),
      presupuesto: cerrado ? ("$" + t.precio + " · acuerdo cerrado en la web") : "Muestra gratuita (7 días)",
      contacto: state.contacto.slice(0, 160),
      mensaje: resumenConversacion(),
      origen: captureOrigin(),
      estado: "Nuevo"
    };
    return cargarFirebase().then(function(fb){
      p.creadoEn = firebase.firestore.FieldValue.serverTimestamp();
      return fb.db.collection("prospectos").add(p);
    });
  }
  function guardarYConfirmar(){
    if(saving) return;
    saving = true;
    state.step = "listo";
    setChips([]);
    botSay("<p>Un momento, registro tu pedido…</p>");
    guardarProspecto().then(function(){
      window.__sofiLeadResult = "ok";
      confirmar(true);
    }).catch(function(){
      window.__sofiLeadResult = "error";
      confirmar(false);
    });
  }
  function confirmar(registrado){
    track(state.acuerdo === "cerrado" ? "chat-sofi-acuerdo-cerrado" : "chat-sofi-muestra-pedida");
    var t = tipoActual();
    var nombreCorto = esc(state.nombre.split(" ")[0]);
    var negocio = esc(state.negocio || "tu negocio");
    if(!registrado){
      botSay("<p><b>" + nombreCorto + "</b>, tu pedido quedó conversado pero el registro automático falló en este momento. Para no perderlo, escríbenos a <b>ventas@pixelandina.online</b> con tu nombre y el de tu negocio, y lo dejamos registrado al instante.</p>");
      setChips([{ label:"Empezar de nuevo", act:"reiniciar" }]);
      return;
    }
    if(state.acuerdo === "cerrado"){
      botSay("<p><b>¡Cerrado, " + nombreCorto + "!</b> Nuestro acuerdo ya quedó registrado a tu nombre:</p>" +
        "<p>· <b>" + t.servicio + "</b> para <b>" + negocio + "</b><br>" +
        "· Precio cerrado: <b>$" + t.precio + "</b> (40% de anticipo por transferencia, 60% a la entrega)<br>" +
        "· Primer paso: tu muestra gratuita, activa por 7 días</p>" +
        "<p>Yo me encargo desde aquí: te envío la muestra a tu WhatsApp <b>" + esc(state.contacto) + "</b> apenas esté lista y, cuando la apruebes, te paso los datos del anticipo y la dejamos definitiva. No tienes que hacer nada más. Atendemos de lunes a sábado, de 9:00 a 18:00 (hora de Ecuador).</p>");
    } else {
      botSay("<p><b>¡Listo, " + nombreCorto + "!</b> Tu muestra de <b>" + negocio + "</b> ya entró en preparación y quedó registrada a tu nombre.</p>" +
        "<p>Te la envío a tu WhatsApp <b>" + esc(state.contacto) + "</b> apenas esté lista. Y cuando la veas, tu número ya está claro: si decides quedártela, el precio cerrado es <b>$" + t.precio + "</b> (40% de anticipo, 60% a la entrega). Atendemos de lunes a sábado, de 9:00 a 18:00 (hora de Ecuador).</p>");
    }
    setChips([
      { label:"Ver ejemplos (demos)", act:"goto:demos.html" },
      { label:"Empezar de nuevo", act:"reiniciar" }
    ]);
  }

  /* ---------- Entradas libres ---------- */
  function norm(s){ return " " + String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "") + " "; }
  function has(t){ for(var i=0;i<arguments.length;i++){ if(t.indexOf(arguments[i]) > -1) return true; } return false; }
  function detectarTipo(t){
    if(has(t, "flor")) return tipoByKey("floreria");
    if(has(t, "ropa", "tienda", "catalogo", "bazar", "calzado", "zapato")) return tipoByKey("tienda");
    if(has(t, "comida", "restaurante", "cafeteria", "pizzeria", "hamburgues", "menu", "cocina")) return tipoByKey("comida");
    if(has(t, "belleza", "salon", "spa", "unas", "peluqueria", "barber", "maquillaje")) return tipoByKey("belleza");
    if(has(t, "gimnasio", "gym", "fitness", "crossfit")) return tipoByKey("gimnasio");
    if(has(t, "taller", "clinica", "consultorio", "abogad", "contador", "servicio", "reparacion", "instalacion")) return tipoByKey("servicios");
    return null;
  }
  function esPreguntaPrecio(t){ return has(t, "precio", "cuesta", "cuestan", "costo", "cuanto vale", "cuanto cobran", "cuanto sale", "tarifa"); }
  function esPreguntaHumano(t){ return has(t, "persona", "humano", "asesor", "alguien real", "hablar con alguien"); }

  function respuestaHumano(){
    botSay("<p>Soy la asistente automática de PixelAndina y atiendo este chat al instante, sin esperas. Todo lo que necesites lo resolvemos aquí mismo: si cerramos un acuerdo, queda registrado a tu nombre y el equipo te contacta a tu WhatsApp para ejecutarlo.</p>");
    setChips([{ label:"Perfecto, sigamos aquí", act:"seguir" }]);
  }
  function respuestaKits(){
    botSay("<p>Además de las páginas a medida, en la <a href=\"tienda.html\"><b>tienda digital</b></a> hay kits listos para descargar hoy (plantillas de RR. HH., Excel, tesis y más), con compra en línea y garantía de 7 días.</p><p>Pero si lo que buscas es la página de tu negocio, la muestra gratuita sigue en pie. ¿Te la preparo?</p>");
    setChips(chipsOferta());
  }

  function handleAction(act, label){
    if(label && act !== "reiniciar") userSay(label);
    if(act.indexOf("goto:") === 0){ window.location.href = act.slice(5); return; }
    if(act === "reiniciar"){
      state = { step:"inicio", tipo:"", tipoLabel:"", vende:"", ciudad:"", nombre:"", negocio:"", contacto:"", catalogo:"", catalogoDetalle:"", acuerdo:"" };
      saving = false;
      saludar();
      return;
    }
    if(act === "seguir"){ ofrecerMuestra(); return; }
    var parts = act.split(":");
    if(parts[0] === "tipo"){ elegirTipo(tipoByKey(parts[1])); return; }
    if(parts[0] === "saltar"){
      if(parts[1] === "vende"){ state.vende = "(lo cuenta por WhatsApp)"; trasVende(); }
      else if(parts[1] === "ciudad"){ state.ciudad = ""; ofrecerMuestra(); }
      else if(parts[1] === "negocio"){ state.negocio = "Por definir"; pedirContacto(); }
      return;
    }
    if(parts[0] === "oferta"){
      if(parts[1] === "si") pedirNombre();
      else if(parts[1] === "como") comoFunciona();
      else if(parts[1] === "precio") respuestaPrecio();
      return;
    }
    if(parts[0] === "acuerdo"){
      if(parts[1] === "si"){ state.acuerdo = "cerrado"; guardarYConfirmar(); }
      else if(parts[1] === "muestra"){ state.acuerdo = "muestra"; guardarYConfirmar(); }
      else if(parts[1] === "incluye") queIncluye();
      return;
    }
    if(parts[0] === "catalogo"){
      if(parts[1] === "redes"){
        state.catalogo = "Está en Instagram/Facebook";
        state.step = "catalogo_link";
        botSay("<p>Perfecto, con eso armo la muestra con tus productos reales. Pásame el <b>usuario o el enlace</b> de tu Instagram o Facebook:</p>", 300);
        setChips([{ label:"Te lo paso por WhatsApp", act:"catalogo:fotos" }]);
      }
      else if(parts[1] === "fotos"){
        state.catalogo = "Envía fotos por WhatsApp";
        botSay("<p>Buenísimo: cuando te escriba a tu WhatsApp con la muestra, me mandas las fotos por ahí y las dejo en tu página.</p>", 300);
        trasCatalogo();
      }
      else if(parts[1] === "sinfotos"){
        state.catalogo = "Sin fotos todavía";
        botSay("<p>No hay problema: armo la muestra con imágenes de referencia de tu rubro y, cuando tengas las tuyas, las cambiamos. Lo importante es que veas tu página funcionando.</p>", 300);
        trasCatalogo();
      }
      return;
    }
  }

  form.addEventListener("submit", function(e){
    e.preventDefault();
    var v = input.value.trim();
    if(!v) return;
    input.value = "";
    userSay(v);
    var t = norm(v);
    switch(state.step){
      case "tipo": {
        if(esPreguntaPrecio(t)){ respuestaPrecio(); state.step = "oferta"; return; }
        var tp = detectarTipo(t);
        if(tp){ elegirTipo(tp); return; }
        botSay("<p>Te leo. Para ubicarte bien, toca el botón que más se parezca a tu negocio — o descríbemelo en dos palabras (ej.: «vendo ropa», «es una florería»).</p>", 300);
        setChips(chipsTipos());
        return;
      }
      case "vende":
        state.vende = v.slice(0, 300); trasVende(); return;
      case "ciudad":
        state.ciudad = v.slice(0, 80); ofrecerMuestra(); return;
      case "oferta": {
        if(esPreguntaPrecio(t)){ respuestaPrecio(); return; }
        if(esPreguntaHumano(t)){ respuestaHumano(); return; }
        if(has(t, "kit", "plantilla", "descargar", "hotmart", "curso")){ respuestaKits(); return; }
        if(has(t, "si", "dale", "bueno", "ok", "quiero", "hagamos", "vamos", "perfecto", "claro")){ pedirNombre(); return; }
        if(has(t, "como funciona", "como es", "en que consiste")){ comoFunciona(); return; }
        botSay("<p>¿Te preparo la muestra gratuita? Sin costo y sin compromiso — la ves primero y decides después.</p>", 300);
        setChips(chipsOferta());
        return;
      }
      case "nombre":
        state.nombre = v.slice(0, 120); pedirNegocio(); return;
      case "negocio":
        state.negocio = v.slice(0, 160); pedirContacto(); return;
      case "contacto": {
        var digitos = v.replace(/\D/g, "");
        if(digitos.length < 9 || digitos.length > 15){
          botSay("<p>Ese número se ve incompleto. Escríbeme tu WhatsApp con código de ciudad si hace falta (ej.: 099 123 4567) para no enviar la muestra a otro número.</p>", 300);
          return;
        }
        state.contacto = v.slice(0, 60); pedirCatalogo(); return;
      }
      case "catalogo_link":
        state.catalogoDetalle = v.slice(0, 200);
        botSay("<p>Anotado. Con eso trabajo.</p>", 300);
        trasCatalogo(); return;
      case "propuesta": {
        if(esPreguntaPrecio(t)){ respuestaPrecio(); setChips(chipsAcuerdo()); return; }
        if(esPreguntaHumano(t)){ respuestaHumano(); return; }
        if(has(t, "incluye", "que trae", "que lleva")){ queIncluye(); return; }
        if(has(t, "primero", "ver la muestra", "ver primero", "solo la muestra", "todavia no")){ state.acuerdo = "muestra"; guardarYConfirmar(); return; }
        if(has(t, "si", "dale", "bueno", "ok", "quiero", "hagamos", "vamos", "perfecto", "claro", "cerramos", "de acuerdo", "acepto")){ state.acuerdo = "cerrado"; guardarYConfirmar(); return; }
        botSay("<p>¿Cerramos el acuerdo aquí? La muestra es gratuita y el precio queda cerrado desde ahora; pagas recién cuando la veas y la apruebes.</p>", 300);
        setChips(chipsAcuerdo());
        return;
      }
      case "listo": {
        if(esPreguntaPrecio(t)){ respuestaPrecio(); return; }
        botSay("<p>Tu pedido ya quedó registrado a tu nombre y te contactamos nosotros a tu WhatsApp. ¡Gracias por tu tiempo!</p>", 300);
        return;
      }
      default: {
        if(esPreguntaPrecio(t)){ respuestaPrecio(); state.step = "oferta"; return; }
        var tp2 = detectarTipo(t);
        if(tp2){ elegirTipo(tp2); return; }
        saludar(); return;
      }
    }
  });

  function openChat(){
    panel.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    if(!started){
      started = true;
      track("chat-sofi-inicio");
      saludar();
    }
    setTimeout(function(){ input.focus(); }, 60);
  }
  function closeChat(){
    panel.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    btn.focus();
  }
  btn.addEventListener("click", function(){
    if(panel.classList.contains("open")) closeChat(); else openChat();
  });
  closeBtn.addEventListener("click", closeChat);
  document.addEventListener("keydown", function(e){ if(e.key === "Escape" && panel.classList.contains("open")) closeChat(); });
})();

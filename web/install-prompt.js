(() => {
  let deferredPrompt = null;
  let panel = null;
  const dismissedKey = "xMoodInstallPromptDismissed";
  const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isIosSafari = () => isIos() && /Safari/i.test(navigator.userAgent) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA)/i.test(navigator.userAgent);
  const isMacSafari = () => /Macintosh/i.test(navigator.userAgent) && /Safari/i.test(navigator.userAgent) && !/Chrome|Chromium/i.test(navigator.userAgent);
  function instructions() {
    if (isStandalone()) return "already-installed";
    if (isIos()) return isIosSafari() ? "ios-safari" : "ios-browser-share";
    if (isMacSafari()) return "mac-safari";
    if (/Android/i.test(navigator.userAgent)) return "android-menu";
    return "desktop-menu";
  }
  async function requestInstall() {
    if (isStandalone()) return "already-installed";
    if (!deferredPrompt) return instructions();
    const event = deferredPrompt;
    deferredPrompt = null;
    try {
      await event.prompt();
      const choice = await event.userChoice;
      return choice && choice.outcome === "accepted" ? "accepted" : "dismissed";
    } catch (_) { return instructions(); }
  }
  function copy() {
    const lang = (navigator.language || "en").toLowerCase().split("-")[0];
    const all = {
      ar: {title:"ثبّت X-MOOD PLATFORM على جهازك",body:"يمكنك تثبيت المنصة كتطبيق مستقل للوصول إليها بسهولة.",install:"متابعة التثبيت",later:"لاحقاً",done:"إغلاق",dismissed:"يمكنك إكمال التثبيت لاحقاً من زر التثبيت.",iosOther:"في هذا المتصفح: افتح قائمة المشاركة واختر «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، افتح الموقع في Safari وأعد المحاولة.",ios:"في Safari: اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية».",mac:"في Safari على Mac: اختر File ثم Add to Dock.",android:"من قائمة المتصفح اختر تثبيت التطبيق أو الإضافة إلى الشاشة الرئيسية.",desktop:"استخدم رمز التثبيت في شريط العنوان أو قائمة المتصفح لإضافة التطبيق."},
      en: {title:"Install X-MOOD PLATFORM",body:"Add the platform as a standalone app for quick access.",install:"Continue to install",later:"Not now",done:"Close",dismissed:"You can complete installation later using the install button.",iosOther:"In this browser, open the Share menu and choose Add to Home Screen. If unavailable, open the site in Safari and try again.",ios:"In Safari, choose Share, then Add to Home Screen.",mac:"In Safari on Mac, choose File, then Add to Dock.",android:"Open the browser menu and choose Install app or Add to Home screen.",desktop:"Use the install icon in the address bar or browser menu to add the app."},
      es: {title:"Instalar X-MOOD PLATFORM",body:"Añade la plataforma como aplicación independiente para acceder rápidamente.",install:"Continuar con la instalación",later:"Ahora no",done:"Cerrar",dismissed:"Puedes completar la instalación más tarde con el botón de instalación.",iosOther:"En este navegador, abre el menú Compartir y elige Añadir a pantalla de inicio. Si no está disponible, abre el sitio en Safari e inténtalo de nuevo.",ios:"En Safari, pulsa Compartir y después Añadir a pantalla de inicio.",mac:"En Safari para Mac, selecciona Archivo y después Añadir al Dock.",android:"Abre el menú del navegador y elige Instalar aplicación o Añadir a pantalla de inicio.",desktop:"Usa el icono de instalación de la barra de direcciones o el menú del navegador."},
      fr: {title:"Installer X-MOOD PLATFORM",body:"Ajoutez la plateforme comme application autonome pour y accéder rapidement.",install:"Continuer l’installation",later:"Plus tard",done:"Fermer",dismissed:"Vous pourrez terminer l’installation plus tard avec le bouton dédié.",iosOther:"Dans ce navigateur, ouvrez le menu Partager et choisissez Sur l’écran d’accueil. Si l’option est absente, ouvrez le site dans Safari et réessayez.",ios:"Dans Safari, touchez Partager, puis Sur l’écran d’accueil.",mac:"Dans Safari sur Mac, choisissez Fichier, puis Ajouter au Dock.",android:"Ouvrez le menu du navigateur et choisissez Installer l’application ou Ajouter à l’écran d’accueil.",desktop:"Utilisez l’icône d’installation dans la barre d’adresse ou le menu du navigateur."}
    };
    return all[lang] || all.en;
  }
  function guidance(result, t) {
    if (result === "ios-safari") return t.ios;
    if (result === "ios-browser-share") return t.iosOther;
    if (result === "mac-safari") return t.mac;
    if (result === "android-menu") return t.android;
    return t.desktop;
  }
  function closePanel() {
    if (!panel) return;
    panel.remove();
    panel = null;
    try { window.sessionStorage.setItem(dismissedKey, "1"); } catch (_) {}
  }
  function showAutomaticPrompt() {
    if (isStandalone() || panel || !document.body) return;
    try { if (window.sessionStorage.getItem(dismissedKey) === "1") return; } catch (_) {}
    const t = copy();
    panel = document.createElement("section");
    panel.id = "x-mood-install-prompt";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "false");
    panel.setAttribute("aria-labelledby", "x-mood-install-title");
    panel.setAttribute("aria-describedby", "x-mood-install-description");
    panel.dir = (navigator.language || "").toLowerCase().startsWith("ar") ? "rtl" : "ltr";
    Object.assign(panel.style, {position:"fixed",left:"8px",right:"8px",bottom:"calc(env(safe-area-inset-bottom, 0px) + 8px)",zIndex:"2147483647",boxSizing:"border-box",width:"auto",maxWidth:"280px",marginInline:"auto",padding:"6px 8px",display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",alignItems:"center",gap:"6px",border:"1px solid rgba(86,180,233,.55)",borderRadius:"14px",background:"rgba(12,18,42,.97)",color:"#fff",boxShadow:"0 8px 24px rgba(0,0,0,.30)",fontFamily:"IBM Plex Sans Arabic, sans-serif"});
    const title = document.createElement("h2");
    title.id = "x-mood-install-title";
    title.textContent = t.title;
    Object.assign(title.style,{margin:"0",fontSize:"11px",lineHeight:"1.25",fontWeight:"700",maxWidth:"112px"});
    const body = document.createElement("p");
    body.id = "x-mood-install-description";
    body.setAttribute("aria-live","polite");
    body.textContent = t.body;
    Object.assign(body.style,{display:"none",margin:"0",fontSize:"11px",lineHeight:"1.4",color:"rgba(255,255,255,.82)"});
    const actions = document.createElement("div");
    Object.assign(actions.style,{display:"flex",gap:"6px",flexWrap:"nowrap",alignItems:"center"});
    const install = document.createElement("button");
    install.type = "button";
    install.textContent = t.install;
    Object.assign(install.style,{border:"0",borderRadius:"9px",padding:"6px 8px",background:"#168CFF",color:"#fff",font:"inherit",fontSize:"10px",whiteSpace:"nowrap",cursor:"pointer"});
    const later = document.createElement("button");
    later.type = "button";
    later.textContent = t.later;
    Object.assign(later.style,{border:"1px solid rgba(255,255,255,.35)",borderRadius:"9px",padding:"6px 8px",background:"transparent",color:"#fff",font:"inherit",fontSize:"11px",whiteSpace:"nowrap",cursor:"pointer"});
    const onInstall = async () => {
      install.disabled = true;
      const result = await requestInstall();
      install.disabled = false;
      if (result === "accepted" || result === "already-installed") { closePanel(); return; }
      body.textContent = result === "dismissed" ? t.dismissed : guidance(result,t);
      body.style.display = "block";
      panel.style.gridTemplateColumns = "minmax(0,1fr)";
      title.style.maxWidth = "none";
      install.textContent = t.done;
      install.removeEventListener("click", onInstall);
      install.addEventListener("click", closePanel, { once: true });
    };
    install.addEventListener("click", onInstall);
    later.addEventListener("click",closePanel);
    actions.append(install,later);
    panel.append(title,body,actions);
    document.body.appendChild(panel);
  }
  window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();deferredPrompt=event;});
  window.addEventListener("appinstalled",()=>{deferredPrompt=null;closePanel();});
  const scheduleAutomaticPrompt = () => window.setTimeout(() => {
    if (document.visibilityState === "visible") showAutomaticPrompt();
  }, 8000);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",scheduleAutomaticPrompt,{once:true});
  else scheduleAutomaticPrompt();
  window.XMoodInstall = Object.freeze({requestInstall,instructions,isStandalone,showPrompt:showAutomaticPrompt,openPwa(){if(window.location.pathname!=="/")window.location.assign(window.location.origin + "/");}});
  window.xMoodRequestInstall=()=>window.XMoodInstall.requestInstall();
  window.xMoodOpenPwa=()=>window.XMoodInstall.openPwa();
})();

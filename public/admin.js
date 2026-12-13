const summary = document.getElementById("summary"),
  list = document.querySelector("main"),
  nav = document.querySelector("nav");
const [prev, refresh, next] = nav.children;
let page = 0,
  request = 0,
  timer;
function clearPanel() {
  dashboard.hidden=true; dashboard.replaceChildren();
  clearTimeout(timer);
  request++;
  list.replaceChildren();
  nav.hidden = true;
  summary.textContent = "Panel protegido";
}
function date(value) {
  return value
    ? new Date(value).toLocaleString("es-CL", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Sin acceso";
}
async function loadDirectory(index) {
  clearPanel();
  const id = request;
  summary.textContent = "Verificando acceso…";
  try {
    Account.guard();
    if (!Account.uid) throw Error();
    const { data, error } = await Account.client.rpc("flysea_directory", {
      page_number: index,
    });
    if (id !== request) return;
    Account.guard();
    if (error) throw error;
    const report=await Account.client.rpc("fs_admin");
    if(id!==request)return;
    if(report.error)throw report.error;
    renderDashboard(report.data);
    page = index;
    for (const u of data.users) {
      const card = document.createElement("article");
      for (const [tag, label] of [
        ["h2", u.name || "Nombre pendiente"],
        ["p", u.email],
        ["span", u.status],
        ["p", "Registro · " + date(u.registered)],
        ["p", "Último inicio de sesión · " + date(u.last_access)],
      ]) {
        const node = document.createElement(tag);
        node.textContent = label;
        card.append(node);
      }
      list.append(card);
      if (u.id !== Account.uid) {
        for (const [label, desired] of [["Bloquear","Bloqueada"],["Desactivar","Desactivada"],["Reactivar","Activa"]]) {
          if (desired === (u.state || "Activa")) continue;
          const button = document.createElement("button");
          button.textContent = label;
          button.onclick = async () => {
            if (!confirm(label + " la cuenta de " + u.email + " sin borrar registros?")) return;
            button.disabled = true;
            try {
              Account.guard();
              const result = await Account.client.rpc("flysea_state", {target:u.id, desired});
              if (result.error) throw result.error;
              await loadDirectory(page);
            } catch {
              button.disabled = false;
              summary.textContent = "No se pudo cambiar el estado. Actualiza el panel.";
            }
          };
          card.append(button);
        }
      }
    }
    summary.textContent = "Registrados · " + (data.total+report.data.profiles.length);
    nav.hidden = false;
    prev.disabled = !page;
    next.disabled = (page + 1) * 25 >= data.total;
    timer = setTimeout(() => loadDirectory(page), 60000);
  } catch {
    if (id === request) {
      clearPanel();
      summary.textContent =
        "Acceso restringido. Verifica tu sesión de administrador y la conexión.";
    }
  }
}
prev.onclick = () => loadDirectory(page - 1);
next.onclick = () => loadDirectory(page + 1);
refresh.onclick = () => loadDirectory(page);
addEventListener("pagehide", clearPanel);
addEventListener("pageshow", () => loadDirectory(page));
document.addEventListener("visibilitychange", () =>
  document.hidden ? clearPanel() : loadDirectory(page),
);

const dashboard=document.getElementById("dashboard");
let search="";
function renderDashboard(data){
  dashboard.hidden=false;
  function item(parent,tag,label){
    const node=document.createElement(tag);
    node.textContent=label;
    parent.append(node);
    return node;
  }
  const overview=item(dashboard,"article","");
  overview.style.margin="14px 0";
  item(overview,"h2","Actividad · últimos 90 días");
  item(overview,"p","Solo con consentimiento · Chile continental · Cada apertura o acción medida cuenta como visita.");
  for(const [title,value] of Object.entries(data.stats)){
    item(overview,"p",title+" · "+(title.includes("acceso")?date(value):value??"—"));
  }
  for(const [title,series] of [["Visitas diarias",data.days],["Visitantes por dispositivo",data.devices],["Uso por sección",data.sections]]){
    item(overview,"h2",title);
    const rows=Object.entries(series||{}).sort((a,b)=>series===data.days?b[0].localeCompare(a[0]):b[1]-a[1]);
    if(!rows.length)item(overview,"p","Aún sin actividad");
    for(const [label,value] of rows){
      const line=item(overview,"div",label+" · "+value+" ");
      const bar=item(line,"meter","");
      bar.max=Math.max(...Object.values(series));
      bar.value=value;bar.style.width="45%";
    }
  }
  const log=item(dashboard,"details","");
  item(log,"summary","Historial administrativo · últimas 100 acciones");
  for(const record of data.audit)item(log,"p",date(record.at_time)+" · "+record.operation+" · "+record.target);
  item(dashboard,"h2","Perfiles registrados · "+data.profiles.length);
  item(dashboard,"p","Identidades sin verificar. El bloqueo solo afecta al registro actual. Eliminar quita el nombre remoto y conserva los datos locales.");
  const input=item(dashboard,"input","");
  input.type="search";input.placeholder="Buscar por nombre o cuenta";input.value=search;
  input.style.cssText="padding:12px;border-radius:12px;width:100%;box-sizing:border-box;font:inherit";
  const results=item(dashboard,"div","");
  function filter(){
    search=input.value.toLowerCase();
    for(const card of [...results.children,...list.children])card.hidden=!card.textContent.toLowerCase().includes(search);
  }
  input.oninput=filter;
  for(const user of data.profiles){
    const card=item(results,"article","");
    card.style.margin="10px 0";
    item(card,"h2",user.name+" · "+user.state);
    item(card,"small",user.id);
    item(card,"p","Registro · "+date(user.created)+" · Última apertura del perfil · "+date(user.seen));
    for(const action of ["Modificar",user.state==="Activo"?"Bloqueado":"Activo","Eliminar"]){
      const label=({Bloqueado:"Bloquear",Activo:"Desbloquear"})[action]||action;
      const button=item(card,"button",label);
      button.onclick=async()=>{
        const nickname=action==="Modificar"?prompt("Nuevo nombre",user.name)?.trim():null;
        if(action==="Modificar"&&(!nickname||nickname.length>70))return;
        if(!confirm("¿"+label+" el perfil de "+user.name+"?"))return;
        button.disabled=true;
        const {error}=await Account.client.rpc("fs_admin",{action_name:action,person:user.id,nickname});
        if(error){button.disabled=false;alert("No se pudo aplicar el cambio.");return}
        loadDirectory(page);
      };
    }
  }
  item(dashboard,"h2","Cuentas · "+data.accounts);
  queueMicrotask(filter);
}

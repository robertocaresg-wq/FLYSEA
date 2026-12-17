const $ = (id) => document.getElementById(id);
const { client, uid, identity } = Account;
const notice = (s) => ($("notice").textContent = s);
function add(parent, tag, label) {
  const el = document.createElement(tag);
  el.textContent = label;
  parent.append(el);
  return el;
}
let busy = false, sessionName = "";
async function run(fn) {
  if (busy) return;
  busy = true;
  try {
    Account.guard();
    await fn();
  } catch (e) {
    notice(
      (e.message?.startsWith("La cuenta")
        ? e.message
        : "Operación incompleta. Revisa conexión, permisos y espacio. Los cambios locales pueden estar pendientes.") +
        " ",
    );
  } finally {
    busy = false;
  }
}
function action(parent, title, fn) {
  add(parent, "button", title).onclick = () => run(fn);
}
async function sync() {
  notice("Sincronizando…");
  window.fsSyncState="En curso";
  try{await Account.sync();window.fsSyncState="Completada"}
  catch(e){window.fsSyncState="Error de sincronización";throw e}
  renderProfile();
  notice(
    "Sincronizado. Abre Mi perfil al cambiar de dispositivo o tras guardar nuevos datos.",
  );
}
window.fsRetrySync=async()=>{
 if(busy)return false;
 busy=true;
 try{await sync();return true}finally{busy=false}
};
async function init() {
  const actions = $("actions"),
    privacy = $("privacy");
  if (client) {
    const {
      data: { session },
    } = await client.auth.getSession();
    if ((session?.user.id || "") !== uid) return location.reload();
    if (uid) {
      const user = session.user.user_metadata;
      if(typeof user.name==="string") sessionName=user.name;
      $("user").textContent =
        localStorage.getItem(Account.prefix + "name") || session.user.email;
      if (user.avatar_url?.startsWith("https://")) {
        $("avatar").src = user.avatar_url;
        $("avatar").hidden = false;
      }
      action(actions, "Sincronizar", sync);
      configureDrive(actions,session.user.email);
      action(actions, "Importar registros locales", async () => {
        if (
          confirm(
            "¿Copiar los registros sin cuenta de este navegador a tu cuenta FLYSEA?",
          )
        ) {
          await Account.importLocal();
          renderProfile();
          await sync();
        }
      });
      action(actions, "Cerrar sesión", async () => {
        try {
          await Account.sync();

        } catch {
          if (
            !confirm(
              "No se completó la sincronización o la limpieza. ¿Cerrar sesión conservando los registros pendientes en este dispositivo?",
            )
          )
            return;
        }
        Account.guard();
        try {
          if(window.disableChatPush)await Promise.race([window.disableChatPush().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2500))]);
          if(window.disableAccessPush)await Promise.race([window.disableAccessPush().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2500))]);
          await client.auth.signOut({ scope: "local" });
        } finally {
          // Sin red, descartar la sesión del dispositivo sin borrar cambios pendientes.
          const key = "flysea-auth";
          if (JSON.parse(localStorage.getItem(key))?.user?.id === uid)
            localStorage.removeItem(key);
          location.replace("./index.html");
        }
      });
      action(privacy, "Borrar solo esta copia", async () => {
        if (confirm("¿Descartar incluso los cambios no sincronizados?")) {
          await Account.clearLocal();
          location.reload();
        }
      });
      addEventListener("online", () => run(sync));
    } else { return location.replace("./"); }
  } else
    notice(
      "Modo local · Google y la sincronización están pendientes de configuración.",
    );
  action(privacy, "Exportar mis datos", backup);
  action(
    privacy,
    uid ? "Eliminar cuenta y datos" : "Eliminar registros locales",
    async () => {
      if (
        confirm(
          uid
            ? "¿Eliminar definitivamente tu cuenta FLYSEA, archivos y datos en la nube y esta copia? Las copias offline de otros equipos deben borrarse allí."
            : "¿Eliminar todos los datos locales sin cuenta y sus fotos?",
        )
      )
        await Account.erase();
    },
  );
  renderProfile();
  if (uid) {
    const form = $("naming"),
      input = $("fisher");
    function display(profile) {
      $("user").textContent = "¡Hola, " + profile.name + "!";
      input.value = profile.name;
      form.hidden = true;
      if (!$("editName")) {
        const edit = add(actions, "button", "Modificar nombre");
        edit.id = "editName";
        edit.onclick = () => {
          form.hidden = false;
          input.focus();
        };

      }
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const name = input.value.trim();
        if (!name) return notice("Escribe tu nombre.");
        const first = !localStorage.getItem(Account.prefix + "name");
        display(await Account.profile(name));
        notice("Nombre guardado.");
        if (first) await sync();
      });
    };
    const profile = await Account.profile();
    if (profile.admin) {
      const panel = add(actions, "button", "Administración");
      actions.prepend(panel); panel.onclick = () => location.assign("./admin.html");
    }
    if (!profile.name) {
      form.hidden = false;
      input.value=(sessionName || "").slice(0,60);
      notice("Para empezar, ¿cómo te llamas?");
      input.focus();
      return;
    }
    display(profile);
    await sync();
  }
}
async function backup(returnData=false) {
  const data = Account.snapshot();
  data.displayName = localStorage.getItem(Account.prefix + "name");
  data.photos = [];
  function encode(blob) {
    return new Promise((ok, no) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result);
      reader.onerror = no;
      reader.readAsDataURL(blob);
    });
  }
  for (const { photoId: id } of data.points)
    if (id) {
      const pair = await Capture.store(id);
      data.photos.push({
        id,
        original: await encode(pair.original),
        card: await encode(pair.card),
        name: pair.original.name,
      });
    }
  if(returnData===true)return data;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
  );
  link.download = "FLYSEA-privado.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
let map;
function renderProfile() {
  const { points, queries, flies, routes, favorites } = Account.snapshot();
  const list = $("list"),
    view = $("view").selectedIndex;
  map?.remove();
  map = null;
  list.replaceChildren();
  const fold = (s) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const describe = (p) =>
    [
      p.date?.slice(0, 10),
      p.time || p.date?.slice(11, 16),
      p.mode === "sea"
        ? "Mar"
        : p.mode === "fly" || flies.includes(p)
          ? "Mosca"
          : "",
      p.species,
      p.site,
      p.sector,
      p.commune,
      p.region,
      p.forecast,
      p.weight && p.weight + " kg",
      p.notes,
    ]
      .filter(Boolean)
      .join(" · ");
  const rows = [...points, ...queries, ...flies, ...routes]
    .filter((p) =>
      fold(p.name + " " + describe(p)).includes(fold($("find").value.trim())),
    )
    .sort((a, b) =>
      ((b.date || "") + (b.time || "")).localeCompare(
        (a.date || "") + (a.time || ""),
      ),
    );
  const catches = rows.filter(
    (p) => points.includes(p) && p.type === "Captura",
  );
  const favoriteKey = (p) => (p.id ? "id:" + p.id : identity(p));
  const fav = (p) => favorites.includes(favoriteKey(p));
  if (view === 5) {
    add(list, "h2", catches.length + " capturas");
    const totals = new Map();
    for (const p of catches) {
      const species = p.species || "Sin identificar";
      totals.set(species, (totals.get(species) || 0) + 1);
    }
    for (const [name, count] of totals)
      add(list, "article", name + " · " + count);
    return;
  }
  if (view === 7 && catches.length) {
    const host = add(list, "div", "");
    host.id = "map";
    map = L.map(host);
    const group = L.featureGroup(
      catches.map((p) =>
        L.circleMarker([p.lat, p.lng], { color: "#106477" }).bindPopup(
          add(
            document.createDocumentFragment(),
            "span",
            p.name + " · " + describe(p),
          ),
        ),
      ),
    ).addTo(map);
    map.fitBounds(group.getBounds(), { maxZoom: 13 });
    action(list, "Cargar fondo de OpenStreetMap", () => {
      if (
        confirm(
          "El proveedor del mapa recibirá las zonas visibles. ¿Continuar?",
        )
      )
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "© OpenStreetMap contributors",
        }).addTo(map);
    });
  }
  const items = [
    rows,
    catches,
    rows.filter((p) => p.photoId || p.photo),
    rows.filter((p) => points.includes(p)),
    rows.filter((p) => queries.includes(p)),
    [],
    rows.filter(fav),
    catches,
  ][view];
  if (!items.length) add(list, "p", "Sin registros para esta selección.");
  for (const p of items) {
    const card = add(list, "article", "");
    add(card, "b", p.name || p.type || "Recorrido");
    add(card, "p", describe(p));
    if (Number.isFinite(p.lat) && Number.isFinite(p.lng))
      add(card, "p", p.lat.toFixed(5) + ", " + p.lng.toFixed(5));
    if (view === 2) {
      const img = add(card, "img", "");
      img.alt = p.name || "Fotografía";
      if (p.photoId)
        Capture.store(p.photoId).then((pair) => {
          if (pair) {
            const url = URL.createObjectURL(pair.original);
            img.onload = () => URL.revokeObjectURL(url);
            img.src = url;
          }
        });
      else if (/^data:image\/jpeg;base64,/.test(p.photo)) img.src = p.photo;
    }
    action(card, fav(p) ? "★ Quitar de favoritos" : "☆ Favorito", () => {
      const key = favoriteKey(p);
      localStorage.setItem(
        Account.prefix + "favorites",
        JSON.stringify(
          fav(p) ? favorites.filter((k) => k !== key) : [...favorites, key],
        ),
      );
      renderProfile();
      if (uid) notice("Favoritos pendientes de sincronización.");
    });
  }
}
$("view").onchange = $("find").oninput = renderProfile;
run(init);

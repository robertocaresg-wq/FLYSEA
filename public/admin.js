const summary = document.getElementById("summary"),
  list = document.querySelector("main"),
  nav = document.querySelector("nav");
const [prev, refresh, next] = nav.children;
let page = 0,
  request = 0,
  timer;
function clearPanel() {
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
    summary.textContent = "Usuarios registrados · " + data.total;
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

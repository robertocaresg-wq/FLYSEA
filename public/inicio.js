(async () => {
  const { client, uid } = Account;
  if (!client) return;
  client.rpc("flysea_count").then(({data,error})=>{if(!error && Number.isInteger(data)) document.querySelector("footer")?.append(" · Usuarios registrados · "+data)});
  const welcome = document.getElementById("welcome"),
    google = document.getElementById("google");
  const {
    data: { session },
  } = await client.auth.getSession();
  if ((session?.user.id || "") !== uid) { welcome.textContent="Tu próxima aventura comienza aquí"; google.hidden=!!session; google.onclick=()=>Account.login(); return; }
  if (!uid) {
    emailAccess(google);
    google.hidden = !flyConfig.googleEnabled;
    google.onclick = async () => {
      try {
        await Account.login();
      } catch {
        welcome.textContent = "No pudimos iniciar sesión. Vuelve a intentarlo.";
      }
    };
    return;
  }
  function greet(name) {
    if (name) welcome.textContent = "¡Hola, " + name + "! ¿Dónde pescamos hoy?";
  }
  greet(localStorage.getItem(Account.prefix + "name"));
  try {
    const profile = await Account.profile();
    if (!profile.name) return location.replace("./perfil.html");
    greet(profile.name);
  } catch {
    Account.guard();
  }
})();

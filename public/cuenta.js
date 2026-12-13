const profileRedirect = "https://flysea.onrender.com/perfil.html";
let checkingEmail = false;
const Account = (() => {
  const client =
    flyConfig.url && flyConfig.key
      ? supabase.createClient(flyConfig.url, flyConfig.key, {
          auth: {
            storageKey: "flysea-auth",
            flowType: "pkce",
            persistSession: true,
            autoRefreshToken: true,
          },
        })
      : null;
  const active = () =>
    client
      ? JSON.parse(localStorage.getItem("flysea-auth"))?.user?.id || ""
      : "";
  const uid = active(),
    prefix = uid ? "flysea-" + uid + "-" : "flysea-",
    names = ["points", "routes", "flies", "queries", "favorites"];
  function guard() {
    if (active() !== uid) {
      location.reload();
      throw Error("Sesión modificada");
    }
  }
  addEventListener("storage", (e) => {
    if (!e.key || e.key === "flysea-auth" || e.key === prefix + "reset")
      if (active() !== uid || e.key !== "flysea-auth") location.reload();
  });
  addEventListener("pageshow", guard);
  const read = (key, p = prefix) =>
    JSON.parse(localStorage.getItem(p + key) || "[]");
  const snapshot = (p = prefix) =>
    Object.fromEntries(names.map((n) => [n, read(n, p)]));
  const identity = (x) =>
    JSON.stringify(x, (_, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, v[k]]),
          )
        : v,
    );
  function merge(a, b, base) {
    const result = {};
    for (const n of names) {
      const left = new Map(a[n].map((x) => [identity(x), x])),
        right = new Map(b[n].map((x) => [identity(x), x]));
      const union = new Map([...left, ...right]);
      for (const x of base[n]) {
        const k = identity(x);
        if (!left.has(k) || !right.has(k)) union.delete(k);
      }
      result[n] = [...union.values()];
    }
    return result;
  }
  function write(data) {
    guard();
    const old = snapshot();
    try {
      for (const n of names)
        localStorage.setItem(prefix + n, JSON.stringify(data[n]));
    } catch (e) {
      for (const n of names)
        if (JSON.stringify(old[n]) !== JSON.stringify(read(n)))
          localStorage.setItem(prefix + n, JSON.stringify(old[n]));
      throw e;
    }
  }
  const empty = () => Object.fromEntries(names.map((n) => [n, []]));
  async function importLocal() {
    const src = snapshot("flysea-");
    for (const p of src.points)
      if (p.photoId && !(await Capture.store(p.photoId))) {
        const pair = await Capture.store(p.photoId, undefined, true);
        if (!pair) throw Error("Falta una foto local");
        await Capture.store(p.photoId, pair);
      }
    write(merge(snapshot(), src, empty()));
  }
  async function check(r) {
    const { data, error } = await r;
    if (error) throw error;
    return data;
  }
  const bucket = () => client.storage.from("flysea");
  async function verify() {
    guard();
    if (!uid || (await check(client.auth.getUser())).user.id !== uid)
      throw Error("Sesión inválida");
  }
  async function sync() {
    await verify();
    const row = await check(
      client.from("journals").select("*").eq("owner", uid).maybeSingle(),
    );
    const local = snapshot(),
      remote = row?.payload || empty();
    const previous = JSON.parse(localStorage.getItem(prefix + "base"));
    if (previous && (!row || row.epoch !== previous.epoch))
      throw Error(
        "La cuenta se vació desde otro equipo. Borra la copia de este dispositivo antes de continuar.",
      );
    const data = merge(local, remote, previous?.payload || empty());
    const photoIds = (d) =>
      new Set(d.points.map((p) => p.photoId).filter(Boolean));
    const uploaded = photoIds(remote);
    for (const id of photoIds(data)) {
      if (!/^[\w-]+$/.test(id)) throw Error("Identificador no válido");
      let pair = await Capture.store(id);
      if (!pair && !uploaded.has(id)) throw Error("Falta una fotografía");
      for (const k of ["original", "card"]) {
        const path = uid + "/" + id + "-" + k;
        if (!pair) {
          const file = await check(bucket().download(path));
          const files =
            k === "original"
              ? { original: new File([file], "original", { type: file.type }) }
              : null;
          if (files) {
            files.card = await check(
              bucket().download(uid + "/" + id + "-card"),
            );
            await Capture.store(id, files);
          }
          break;
        } else if (!uploaded.has(id)) {
          const { error } = await bucket().upload(path, pair[k]);
          if (error && String(error.statusCode) !== "409") throw error;
        }
      }
    }
    await verify();
    const record = {
      owner: uid,
      payload: data,
      revision: crypto.randomUUID(),
      epoch: row?.epoch || crypto.randomUUID(),
    };
    if (!row || identity(remote) !== identity(data)) {
      await check(
        (row
          ? client
              .from("journals")
              .update(record)
              .eq("owner", uid)
              .eq("revision", row.revision)
          : client.from("journals").insert(record)
        )
          .select("revision")
          .single(),
      );
    }
    guard();
    if (identity(local) !== identity(snapshot()))
      throw Error("Hay cambios locales. Vuelve a sincronizar.");
    write(data);
    localStorage.setItem(
      prefix + "base",
      JSON.stringify({ epoch: record.epoch, payload: data }),
    );
    for (const id of photoIds(local))
      if (!photoIds(data).has(id)) await Capture.store(id, null);
    for (const id of uploaded)
      if (!photoIds(data).has(id))
        await check(
          bucket().remove(
            ["original", "card"].map((k) => uid + "/" + id + "-" + k),
          ),
        );
  }
  async function clearLocal() {
    guard();
    for (const p of read("points"))
      if (p.photoId) await Capture.store(p.photoId, null);
    for (const n of [...names, "base", "name"])
      localStorage.removeItem(prefix + n);
    localStorage.setItem(prefix + "reset", crypto.randomUUID());
  }
  async function erase() {
    if (uid) {
      await verify();
      await check(
        client.from("journals").upsert({
          owner: uid,
          payload: empty(),
          revision: crypto.randomUUID(),
          epoch: crypto.randomUUID(),
        }),
      );
      while (true) {
        const files = await check(bucket().list(uid, { limit: 100 }));
        if (!files.length) break;
        await check(bucket().remove(files.map((f) => uid + "/" + f.name)));
      }
      await check(client.rpc("erase_flysea"));
    }
    await clearLocal();
    if (uid) await client.auth.signOut({ scope: "local" });
    location.reload();
  }
  function query(entry) {
    guard();
    const list = read("queries");
    localStorage.setItem(prefix + "queries", JSON.stringify([entry, ...list]));
  }
  client?.auth.onAuthStateChange?.((event, session) => {
    if (
      (event === "SIGNED_OUT" && uid) ||
      (event === "SIGNED_IN" && !checkingEmail && session?.user.id !== uid)
    )
      setTimeout(
        () =>
          event === "SIGNED_OUT"
            ? location.replace("./index.html")
            : location.reload(),
        0,
      );
  });
  async function login() {
    await check(
      client.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: profileRedirect },
      }),
    );
  }
  async function profile(name = null) {
    guard();
    const result = await check(
      client.rpc("flysea_profile", { new_name: name }),
    );
    guard();
    if (result.name) localStorage.setItem(prefix + "name", result.name);
    return result;
  }
  return {
    login,
    profile,
    client,
    uid,
    prefix,
    read,
    snapshot,
    sync,
    erase,
    clearLocal,
    importLocal,
    guard,
    query,
    identity,
    merge,
    empty,
  };
})();

// El enlace se valida exclusivamente contra el proyecto configurado.
function verificationInput(email,value) {
  if (/^\d{6,10}$/.test(value)) return {email,token:value,type:"email"};
  // Nunca navegar al destino del correo. Solo Supabase valida el código.
  const url=new URL(value);
  const params=url.searchParams;
  const hash=params.get("token");
  if(url.origin!==flyConfig.url || url.username || url.password ||
     url.pathname!=="/auth/v1/verify" || params.getAll("token").length!==1 ||
     params.getAll("type").length!==1 || !["signup","magiclink","email"].includes(params.get("type")) ||
     !/^[A-Za-z0-9_-]{32,256}$/.test(hash||"")) throw Error();
  return {token_hash:hash,type:"email"};
}

function emailAccess(anchor) {
  const form = document.createElement("form");
  form.style.cssText="box-sizing:border-box;width:100%;max-width:340px;margin:8px auto;padding:12px;border-radius:16px;background:#123849;color:white";
  form.innerHTML=`
    <label>Correo electrónico<input required type="email" autocomplete="email" autocapitalize="none" placeholder="tu@correo.cl"></label>
    <button type="submit">Enviar correo de acceso</button>
    <output aria-live="polite"></output>
    <label>Código de un solo uso<input type="text" inputmode="numeric" autocomplete="one-time-code" enterkeyhint="done" spellcheck="false" placeholder="Código numérico"></label>
    <button type="button">Verificar código</button>
    <details><summary>¿Solo recibiste un enlace?</summary>
      <p>Sin abrirlo, mantén pulsado el botón del correo y elige «Copiar enlace». Pégalo aquí. No compartas el enlace.</p>
      <input type="password" autocomplete="off" aria-label="Enlace del correo">
      <button type="button">Verificar enlace</button>
    </details>`;
  const [email,token,link]=form.querySelectorAll("input");
  const [send,verify,verifyLink]=form.querySelectorAll("button");
  const status=form.querySelector("output");
  for(const el of [email,token,link,send,verify,verifyLink])
    el.style.cssText="display:block;width:100%;box-sizing:border-box;padding:10px;border-radius:10px;margin:6px 0;background:white;color:#123849;font:inherit";
  anchor.before(form);
  const callback = new URL(location.href);
  if (callback.searchParams.has("error") || /[#&]error=/.test(callback.hash)) {
    status.textContent="Enlace vencido o inválido. Solicita uno nuevo en este navegador.";
    history.replaceState(history.state,"",callback.pathname);
  }
  const details=form.querySelector("details");
  async function submit(check, useLink=false) {
    if(send.disabled || !email.reportValidity()) return;
    const value=useLink ? link.value.trim() : token.value.replace(/[\s-]/g,"");
    if(check && !useLink && !/^\d{6,10}$/.test(value)) {
      status.textContent="Introduce el código de 6 a 10 dígitos del correo.";
      token.focus();
      return;
    }
    if(check && useLink && !value.startsWith("https://")) {
      status.textContent="Pega el enlace original del correo.";
      return;
    }
    send.disabled=verify.disabled=verifyLink.disabled=email.disabled=true;
    status.textContent="Un momento…";
    try {
      const auth=Account.client.auth;
      const address=email.value.trim();
      if (!check) {
        if(location.origin!==new URL(profileRedirect).origin) {
          status.textContent="Solicita el enlace desde "+profileRedirect;
          return;
        }
        const {error}=await auth.signInWithOtp({email:address,options:{emailRedirectTo:profileRedirect}});
        if(error) throw error;
        token.value=link.value="";
        details.open=false;
        status.textContent="Revisa tu correo. Introduce el código si aparece. Si solo hay un botón, consulta «¿Solo recibiste un enlace?» sin abrirlo.";
        token.focus();
      } else {
        token.value=link.value="";
        const args=verificationInput(address,value);
        checkingEmail=true;
        const {data,error}=await auth.verifyOtp(args);
        if(error || !data?.session || !data.user?.email_confirmed_at ||
           data.user.email?.toLowerCase()!==address.toLowerCase()) {
          if(data?.session) await auth.signOut({scope:"local"});
          throw Error();
        }
        location.replace("./perfil.html");
      }
    } catch(e) {
      status.textContent=check?"Código o enlace inválido o vencido.":e.status===429?"Espera antes de volver a solicitar el correo.":"No se pudo enviar el correo. Comprueba la dirección o consulta al administrador.";
    } finally {checkingEmail=false;send.disabled=verify.disabled=verifyLink.disabled=email.disabled=false;}
  }
  form.onsubmit=e=>{e.preventDefault();submit(false)};
  for(const field of [token,link]) field.onkeydown=e=>{
    if(e.key==="Enter"){ e.preventDefault(); submit(true,field===link); }
  };
  verifyLink.onclick=()=>submit(true,true);
  verify.onclick=()=>submit(true);
}

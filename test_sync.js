const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const rows = new Map(),
  files = new Map();
function device(user) {
  const storage = new Map([
    ["flysea-auth", JSON.stringify({ user: { id: user } })],
  ]);
  const media = new Map();
  const client = {
    auth: { getUser: async () => ({ data: { user: { id: user } } }) },
    storage: {
      from: () => ({
        upload: (path, file) => {
          files.set(path, file);
          return {};
        },
        download: (path) => ({ data: files.get(path) }),
        remove: (paths) => {
          paths.forEach((p) => files.delete(p));
          return {};
        },
      }),
    },
    from: () => ({
      select() {
        return this;
      },
      eq(k, v) {
        if (k === "owner") assert.equal(v, user);
        if (k === "revision") assert.equal(rows.get(user).revision, v);
        return this;
      },
      maybeSingle: () => ({ data: rows.get(user) }),
      insert(x) {
        assert(!rows.has(user));
        return this.update(x);
      },
      update(x) {
        assert.equal(x.owner, user);
        this.x = x;
        return this;
      },
      single() {
        rows.set(user, this.x);
        return { data: this.x };
      },
    }),
  };
  const context = {
    addEventListener() {},
    crypto: require("node:crypto").webcrypto,
    File: require("node:buffer").File,
    flyConfig: { url: "mock", key: "mock" },
    supabase: { createClient: () => client },
    Capture: { store: async (id, v) => (v ? media.set(id, v) : media.get(id)) },
    localStorage: {
      getItem: (k) => storage.get(k) || null,
      setItem: (k, v) => storage.set(k, v),
    },
  };
  const account = vm.runInNewContext(
    fs.readFileSync("public/cuenta.js", "utf8") + ";Account",
    context,
  );
  return {
    account,
    media,
    storage,
    points: (arr) =>
      storage.set(account.prefix + "points", JSON.stringify(arr)),
  };
}
async function test() {
  const a = device("a"),
    b = device("a"),
    other = device("b");
  a.storage.set("flysea-points", '[{"name":"1","photoId":"test"}]');
  a.media.set("test", {
    original: new Blob(["test"]),
    card: new Blob(["card"]),
  });
  await a.account.importLocal();
  await a.account.importLocal();
  assert.equal(a.account.read("points").length, 1);
  await a.account.sync();
  await b.account.sync();
  await other.account.sync();
  assert.equal(other.account.read("points").length, 0);
  assert.equal(await b.media.get("test").original.text(), "test");
  b.points([...b.account.read("points"), { name: "2" }]);
  a.points([]);
  await a.account.sync();
  await b.account.sync();
  await a.account.sync();
  assert.equal(files.size, 0);
  assert.equal(a.account.read("points")[0].name, "2");
  assert.equal(a.account.read("points").length, 1);
  a.storage.delete("flysea-auth");
  await assert.rejects(a.account.sync());
  console.log("Importación, sesión, fotos y sincronización simulada OK");
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const db = new PGlite();
const a = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  b = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
await db.exec(`create role authenticated;create role anon;create schema auth;create schema storage;
create table auth.users(id uuid primary key);insert into auth.users values('${a}'),('${b}');
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table storage.buckets(id text,name text,public boolean);
create table storage.objects(bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
alter table storage.objects enable row level security;
grant usage on schema auth,storage to authenticated;
grant all on storage.objects to authenticated;`);
await db.exec(readFileSync("supabase.sql", "utf8"));
await db.exec(`alter table auth.users add column email text,add column created_at timestamptz default now(),add column deleted_at timestamptz, add column banned_until timestamptz,add column email_confirmed_at timestamptz default now(),add column last_sign_in_at timestamptz;
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
insert into auth.sessions values('${b}','${b}',null);
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id','${b}')$$;`);
await db.exec(readFileSync("upgrade-2.8.sql", "utf8"));
await db.exec(`insert into flysea_private.administrators values('${b}')`);
async function denied(sql) {
  try {
    await db.exec(sql);
    throw Error(sql);
  } catch (e) {
    if (e.code !== "42501") throw e;
  }
}
await db.exec(`set role anon`);
await denied("select flysea_directory()");
await db.exec(`reset role;set role authenticated;set test.uid='${a}'`);
await denied("select flysea_directory()");
await denied("select * from flysea_private.profiles");
await denied(`insert into flysea_private.administrators values('${a}')`);
await db.exec("select flysea_profile(' Ana ');select flysea_profile('Andrea')");
await db.exec(`set role authenticated;set test.uid='${a}';
insert into journals values('${a}','${a}','${a}','{}');
insert into storage.objects values('flysea','${a}/photo');
set test.uid='${b}'`);
const result = async (q) =>
  (await db.query("select " + q + " as data")).rows[0].data;
const profile = await result("flysea_profile()");
if (profile.name !== null || !profile.admin) throw Error("profile isolation");
const directory = await result("flysea_directory()");
if (
  directory.total !== 2 ||
  !directory.users.some((u) => u.name === "Andrea") ||
  Object.keys(directory.users[0]).length !== 5
)
  throw Error("directory");
await db.exec(`reset role;delete from auth.sessions;set role authenticated`);
await denied("select flysea_directory()");
for (const table of ["journals", "storage.objects"]) {
  for (const stmt of [
    "select * from " + table,
    table === "journals"
      ? "update journals set payload='{}' returning *"
      : "delete from storage.objects returning *",
  ]) {
    if ((await db.query(stmt)).rows.length) throw Error(stmt);
  }
}
for (const sql of [
  `insert into storage.objects values('flysea','${a}/file')`,
  `insert into journals values('${a}','${a}','${b}','{}')`,
]) {
  try {
    await db.exec(sql);
    throw Error("write allowed");
  } catch (e) {
    if (e.code !== "42501") throw e;
  }
}
await db.exec(`select erase_flysea();reset role`);
if ((await db.query("select id from auth.users")).rows[0].id !== a)
  throw Error("wrong owner");
console.log("RLS OK");

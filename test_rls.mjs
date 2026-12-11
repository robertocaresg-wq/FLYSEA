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
await db.exec(`set role authenticated;set test.uid='${a}';
insert into journals values('${a}','${a}','${a}','{}');
insert into storage.objects values('flysea','${a}/photo');
set test.uid='${b}'`);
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

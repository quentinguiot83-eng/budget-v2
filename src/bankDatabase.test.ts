import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("PostgreSQL connexion bancaire : réservée au serveur, une connexion par espace, réexécutable", async () => {
  const db = new PGlite();
  const user = "00000000-0000-4000-8000-000000000001";
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth; create schema budget_private;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${user}');
    `);
    const migration = await readFile(new URL("../supabase/migrations/20261214_bank_connections.sql", import.meta.url), "utf8");
    await db.exec(migration);
    await db.exec(migration);
    const save = (session: string, scope = "household") => db.query<{ value: string | null }>(
      "select public.budget_bank_connection_save($1,$2,'Boursorama Banque',$3,now()+interval '180 days',$4::jsonb) value",
      [user, scope, session, JSON.stringify([{ uid: "a1", name: "Compte courant" }])]);
    await db.exec("set role service_role;");
    assert.equal((await save("s1")).rows[0].value, null);
    assert.equal((await save("s2")).rows[0].value, "s1", "l'ancienne session est rendue pour être fermée");
    await save("p1", "personal");
    const list = await db.query<{ value: { scope: string; sessionId: string; accounts: unknown[] }[] }>("select public.budget_bank_connections($1) value", [user]);
    assert.deepEqual(list.rows[0].value.map(c => [c.scope, c.sessionId, c.accounts.length]), [["household", "s2", 1], ["personal", "p1", 1]]);
    await assert.rejects(save("x", "autre"));
    assert.equal((await db.query<{ value: string }>("select public.budget_bank_connection_delete($1,'household') value", [user])).rows[0].value, "s2");
    await db.exec("reset role; set role authenticated;");
    await assert.rejects(db.query("select public.budget_bank_connections($1)", [user]));
    await assert.rejects(db.query("select * from budget_private.bank_connections"));
  } finally {
    await db.close();
  }
});

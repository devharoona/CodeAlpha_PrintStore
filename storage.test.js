import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "./core.js";

test("records survive reopening the SQLite file", () => {
  const dir = mkdtempSync(join(tmpdir(), "codealpha-"));
  const file = join(dir, "test.sqlite");
  const open = () => createApp("http://localhost:3030", file).db;
  let db = open();
  try {
    db.exec("INSERT INTO users(name) VALUES('persistence_test')");
    db.exec(
      "INSERT INTO orders(user,address,total) VALUES(1,'test',2468); INSERT INTO lines VALUES(1,1,'test',1234,2); UPDATE products SET price=1234; PRAGMA user_version=0;",
    );
    db.close();
    db = open();
    assert.equal(db.prepare("SELECT price FROM lines").get().price, 114022);
    assert.equal(db.prepare("SELECT total FROM orders").get().total, 228044);
    db.close();
    db = open();
    assert.equal(db.prepare("SELECT price FROM products").get().price, 114022);
    assert.equal(db.prepare("SELECT total FROM orders").get().total, 228044);
    assert.equal(
      db.prepare("SELECT name FROM users").get().name,
      "persistence_test",
    );
    assert.equal(db.prepare("SELECT count(*) AS n FROM products").get().n, 6);
  } finally {
    db.close();
    unlinkSync(file);
    rmdirSync(dir);
  }
});

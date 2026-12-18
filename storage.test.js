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
    db.close();
    db = open();
    assert.equal(db.prepare("SELECT name FROM users").get().name, "persistence_test");
    assert.equal(db.prepare("SELECT count(*) AS n FROM products").get().n, 6);
  } finally {
    db.close();
    unlinkSync(file);
    rmdirSync(dir);
  }
});

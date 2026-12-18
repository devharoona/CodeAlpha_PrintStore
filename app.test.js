import sharp from "sharp";
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./core.js";
import { once } from "node:events";
process.env.ADMIN_ID = "1";
test("multi-account workflow", async (t) => {
  const origin = "http://localhost:8123";
  const { server, db } = createApp(origin, ":memory:");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port;
  t.after(() => {
    server.close();
    db.close();
  });
  const cookies = {};
  async function call(
    name,
    path,
    data,
    status = 200,
    method = data ? "POST" : "GET",
    source = origin,
  ) {
    const res = await fetch(url + "/api/" + path, {
      method,
      headers: {
        cookie: cookies[name] || "",
        origin: source,
        "Content-Type": "application/json",
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    const body = await res.json();
    assert.equal(res.status, status, path + " " + JSON.stringify(body));
    if (res.headers.has("set-cookie") && path !== "logout")
      cookies[name] = res.headers.get("set-cookie").split(";")[0];
    return body;
  }
  const password = "long-test-password";
  await call("amy", "register", { name: "amy", password: "short" }, 400);
  await call(
    "amy",
    "register",
    { name: "amy", password },
    403,
    "POST",
    "https://invalid.example",
  );
  for (const name of ["amy", "bob", "eve"])
    await call(name, "register", { name, password });
  await call("amy", "logout", {});
  assert.equal((await call("amy", "me")).name, null);
  await call("amy", "login", { name: "amy", password: password + "x" }, 401);
  await call("amy", "login", { name: "amy", password });
  await call("anon", "orders", null, 401);
  await call("bob", "customers", null, 403);
  await call("anon", "customers", null, 401);
  await call("amy", "customers/1", { note: "", suspended: true }, 404, "PATCH");
  await call(
    "amy",
    "customers/3",
    { note: "follow up", suspended: true },
    200,
    "PATCH",
  );
  await call("eve", "orders", null, 401);
  await call("eve", "login", { name: "eve", password }, 403);
  await call(
    "amy",
    "customers/3",
    { note: "restored", suspended: false },
    200,
    "PATCH",
  );
  await call("eve", "login", { name: "eve", password });
  const products = (await call("bob", "products")).products;
  await call("bob", "products", products[0], 403);
  assert.equal(products[0].price, 166320);
  await call("amy", "products", products[0], 400);
  await call(
    "amy",
    "products",
    { ...products[0], image: "data:image/png;base64,AAAA" },
    400,
  );
  const png = await sharp({
    create: { width: 120, height: 100, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const { id } = await call("amy", "products", {
    ...products[0],
    image: "data:image/png;base64," + png.toString("base64"),
  });
  const response = await fetch(url + "/api/images/" + id);
  assert.equal(response.headers.get("content-type"), "image/webp");
  assert.equal(
    (await sharp(await response.arrayBuffer()).metadata()).width,
    120,
  );
  await call("amy", "products/" + id, { ...products[0], stock: 0 }, 200, "PUT");
  assert.equal(
    (await call("bob", "products")).products.find((p) => p.id === id).art,
    null,
  );
  await call("bob", "saved/1", { saved: true }, 200, "PUT");
  assert.deepEqual((await call("bob", "products")).saved, [1]);
  await call("bob", "cart/1", { qty: -1 }, 400, "PUT");
  for (const id of [1, 2])
    await call("bob", "cart/" + id, { qty: 1 }, 200, "PUT");
  const data = {
    address: "123 Example Street",
    items: (await call("bob", "products")).cart,
  };
  await call("amy", "products/2", { ...products[1], stock: 0 }, 200, "PUT");
  await call("bob", "orders", data, 409);
  assert.equal((await call("bob", "products")).products[0].stock, 12);
  await call("amy", "products/2", products[1], 200, "PUT");
  await call("bob", "orders", { ...data, items: [] }, 409);
  await call("bob", "orders", data, 201);
  await call("bob", "orders", data, 409);
  assert.equal((await call("bob", "orders"))[0].total, 369600);
  assert.deepEqual(await call("eve", "orders"), []);
  await call("bob", "orders/1", { status: "Packing" }, 403, "PATCH");
  await call("amy", "orders/1", { status: "Packing" }, 200, "PATCH");
  assert.equal((await call("bob", "orders"))[0].status, "Packing");
});

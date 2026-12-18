import express from "express";
import { processImage } from "./images.js";
export default function routes({
  app,
  db,
  run,
  one,
  all,
  transaction,
  check,
  field,
  auth,
}) {
  db.exec(`
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,title TEXT,category TEXT,art INTEGER,description TEXT,price INTEGER,stock INTEGER CHECK(stock>=0));
CREATE TABLE IF NOT EXISTS customers(user INTEGER PRIMARY KEY REFERENCES users, note TEXT NOT NULL, suspended INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS images(product INTEGER PRIMARY KEY REFERENCES products, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS cart(user INTEGER REFERENCES users,product INTEGER REFERENCES products,qty INTEGER,PRIMARY KEY(user,product));
CREATE TABLE IF NOT EXISTS saved(user INTEGER REFERENCES users,product INTEGER REFERENCES products,PRIMARY KEY(user,product));
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY,user INTEGER REFERENCES users,address TEXT,total INTEGER,status TEXT DEFAULT 'Received',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS lines(orderId INTEGER REFERENCES orders,product INTEGER REFERENCES products,title TEXT,price INTEGER,qty INTEGER,PRIMARY KEY(orderId,product));
`);
  if (!one("SELECT id FROM products"))
    transaction(() =>
      [
        [
          "Solstice",
          "Landscape",
          "A vermilion sun above the ridges of the Atlas.",
          1800,
        ],
        [
          "Blue Hour",
          "Abstract",
          "A cobalt study in rhythm and negative space.",
          2200,
        ],
        [
          "Pera",
          "Botanical",
          "A cut-paper pear in olive and warm ochre.",
          1600,
        ],
        [
          "Tidal Pool",
          "Abstract",
          "Tumbling forms inspired by a rocky shoreline.",
          2000,
        ],
        [
          "Afterglow",
          "Landscape",
          "A pale moon rising over a pine-green valley.",
          1900,
        ],
        [
          "Clementine",
          "Botanical",
          "A little winter citrus for the kitchen wall.",
          1800,
        ],
      ].forEach(([title, category, description, price], art) =>
        run(
          "INSERT INTO products(title,category,art,description,price,stock) VALUES(?,?,?,?,?,12)",
          title,
          category,
          art,
          description,
          price,
        ),
      ),
    );

  // Version 1 converts legacy USD cents to paise once, including receipt snapshots.
  if (one("PRAGMA user_version").user_version === 0)
    transaction(() => {
      db.exec(
        "UPDATE products SET price=round(price*92.4); UPDATE lines SET price=round(price*92.4); UPDATE orders SET total=(SELECT SUM(price*qty) FROM lines WHERE orderId=orders.id) WHERE EXISTS(SELECT 1 FROM lines WHERE orderId=orders.id); PRAGMA user_version=1;",
      );
    });
  const admin = (req) => req.user?.id === Number(process.env.ADMIN_ID || 0);
  const basket = (id) =>
    all(
      "SELECT p.*,qty FROM products p JOIN cart ON product=p.id WHERE user=? ORDER BY p.id",
      id,
    );
  app.get("/api/products", (req, res) => {
    const id = req.user?.id;
    res.json({
      products: all("SELECT * FROM products"),
      admin: admin(req),
      cart: id ? basket(id) : [],
      saved: id
        ? all("SELECT product FROM saved WHERE user=?", id).map(
            (x) => x.product,
          )
        : [],
    });
  });
  function staff(req, res, next) {
    check(admin(req), "Admin required", 403);
    next();
  }
  function product(req, res, next) {
    req.product = one("SELECT * FROM products WHERE id=?", req.params.id);
    check(req.product, "Print unavailable", 404);
    next();
  }

  app.get("/admin", (req, res) =>
    res.sendFile("admin.html", { root: "public" }),
  );
  app.get("/api/images/:id", (req, res) => {
    const image = one("SELECT data FROM images WHERE product=?", req.params.id);
    check(image, "No image", 404);
    res.type("image/webp").send(Buffer.from(image.data));
  });
  const upload = express.json({ limit: "7mb" });
  async function save(req, res) {
    const { title, category, description, price, stock, image, originalStock } =
      req.body || {};
    check(
      Number.isSafeInteger(price) &&
        price > 0 &&
        price <= 100000000 &&
        Number.isInteger(stock) &&
        stock >= 0 &&
        stock <= 10000,
      "Invalid price or stock",
    );
    const values = [
      field(title, 60),
      field(category, 30),
      field(description, 500),
      price,
      stock,
    ];
    check(req.product || image, "Choose a product image");
    const data = image === undefined ? null : await processImage(image, check);
    const id = transaction(() => {
      let id = req.product?.id;
      if (id) {
        const current = one("SELECT stock FROM products WHERE id=?", id);
        check(
          current.stock === (originalStock ?? req.product.stock),
          "Stock changed. Refresh before editing.",
          409,
        );
        run(
          "UPDATE products SET title=?,category=?,description=?,price=?,stock=? WHERE id=?",
          ...values,
          id,
        );
      } else
        id = run(
          "INSERT INTO products(title,category,description,price,stock) VALUES(?,?,?,?,?)",
          ...values,
        ).lastInsertRowid;
      if (data) {
        run("INSERT OR REPLACE INTO images VALUES(?,?)", id, data);
        run("UPDATE products SET art=NULL WHERE id=?", id);
      }
      return id;
    });
    res.json({ id });
  }
  app.post("/api/products", auth, staff, upload, save);
  app.put("/api/products/:id", auth, staff, product, upload, save);
  app.get("/api/customers", auth, staff, (req, res) => {
    res.json(
      all(
        "SELECT id,name,coalesce(note,'') note,coalesce(suspended,0) suspended FROM users LEFT JOIN customers ON user=id WHERE id<>? ORDER BY id DESC",
        req.user.id,
      ),
    );
  });
  app.patch("/api/customers/:id", auth, staff, (req, res) => {
    const customer = one(
      "SELECT id FROM users WHERE id=? AND id<>?",
      req.params.id,
      req.user.id,
    );
    check(customer, "Customer unavailable", 404);
    const { note, suspended } = req.body;
    check(
      typeof note === "string" &&
        note.length <= 500 &&
        typeof suspended === "boolean",
    );
    transaction(() => {
      run(
        "INSERT OR REPLACE INTO customers VALUES(?,?,?)",
        customer.id,
        note.trim(),
        Number(suspended),
      );
      if (suspended) run("DELETE FROM sessions WHERE user=?", customer.id);
    });
    res.json({});
  });
  app.put("/api/cart/:id", auth, product, (req, res) => {
    const { qty } = req.body;
    check(
      Number.isInteger(qty) &&
        qty >= 0 &&
        qty <= Math.min(99, req.product.stock),
      "Quantity exceeds available stock",
    );
    if (qty)
      run(
        "INSERT OR REPLACE INTO cart VALUES(?,?,?)",
        req.user.id,
        req.product.id,
        qty,
      );
    else
      run(
        "DELETE FROM cart WHERE user=? AND product=?",
        req.user.id,
        req.product.id,
      );
    res.json({});
  });
  app.put("/api/saved/:id", auth, product, (req, res) => {
    check(typeof req.body.saved === "boolean");
    run(
      req.body.saved
        ? "INSERT OR IGNORE INTO saved VALUES(?,?)"
        : "DELETE FROM saved WHERE user=? AND product=?",
      req.user.id,
      req.product.id,
    );
    res.json({});
  });
  app.post("/api/orders", auth, (req, res) => {
    const address = field(req.body.address, 300),
      user = req.user.id;
    check(address.length >= 10, "Enter a complete address");
    const id = transaction(() => {
      const cart = basket(user);
      const { items } = req.body;
      check(
        cart.length &&
          Array.isArray(items) &&
          items.length === cart.length &&
          cart.every(
            ({ id, qty, price }, i) =>
              items[i]?.id === id &&
              items[i].qty === qty &&
              items[i].price === price,
          ),
        "Cart changed. Refresh and review.",
        409,
      );
      const total = cart.reduce((sum, p) => sum + p.qty * p.price, 0);
      const order = run(
        "INSERT INTO orders(user,address,total) VALUES(?,?,?)",
        user,
        address,
        total,
      ).lastInsertRowid;
      for (const p of cart) {
        check(
          run(
            "UPDATE products SET stock=stock-? WHERE id=? AND stock>=?",
            p.qty,
            p.id,
            p.qty,
          ).changes,
          p.title + " has insufficient stock",
          409,
        );
        run(
          "INSERT INTO lines VALUES(?,?,?,?,?)",
          order,
          p.id,
          p.title,
          p.price,
          p.qty,
        );
      }
      run("DELETE FROM cart WHERE user=?", user);
      return order;
    });
    res.status(201).json({ id });
  });
  app.get("/api/orders", auth, (req, res) => {
    const orders = admin(req)
      ? all("SELECT * FROM orders ORDER BY id DESC")
      : all("SELECT * FROM orders WHERE user=? ORDER BY id DESC", req.user.id);
    res.json(
      orders.map((order) => ({
        ...order,
        items: all("SELECT * FROM lines WHERE orderId=?", order.id),
      })),
    );
  });
  app.patch("/api/orders/:id", auth, staff, (req, res) => {
    const order = one("SELECT * FROM orders WHERE id=?", req.params.id);
    check(order, "Unknown order", 404);
    const next = {
      Received: "Packing",
      Packing: "Shipped",
      Shipped: "Delivered",
    }[order.status];
    check(next && req.body.status === next, "Invalid status transition", 409);
    run("UPDATE orders SET status=? WHERE id=?", next, order.id);
    res.json({});
  });
}

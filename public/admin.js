import {
  $,
  root,
  dialog,
  api,
  bind,
  modal,
  toast,
  icon,
  esc as e,
  report,
} from "./ui.js";
import { art, money, nextStatus } from "./catalog.js";
const tabs = ["Products", "Orders", "Customers"];
const symbols = [
  "M3 3h18v18H3zM3 16l6-6 4 4 3-3 5 5M16 7h.1",
  "M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6M9 12h5",
  "M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8ZM4 21a8 8 0 0 1 16 0",
];
let products,
  orders,
  customers,
  tab = 0,
  query = "",
  filter = "",
  username;
const lookup = (list, id) => list.find((p) => p.id === Number(id));
const historyFor = (id) => orders.filter((o) => o.user === id);
const total = (list) => money(list.reduce((n, o) => n + o.total, 0));
const buyer = (o) => lookup(customers, o.user)?.name || username;
const action = (act, id, text) =>
  `<button data-act="${act}" data-id="${id}">${text}</button>`;
async function load() {
  const catalog = await api("products");
  if (!catalog.admin) {
    root.innerHTML = `<h1>Folio studio</h1><p>Sign in with an administrator account to manage this shop.</p><a href="/">Return to storefront</a> ${username ? '<button data-act="logout">Sign out</button>' : '<button class="primary" data-act="signin">Sign in</button>'}`;
    return;
  }
  products = catalog.products;
  [orders, customers] = await Promise.all([api("orders"), api("customers")]);
  render();
}
function render() {
  const options = [
    ["In stock", "Sold out"],
    ["Received", "Packing", "Shipped", "Delivered"],
    ["Active", "Suspended"],
  ][tab];
  root.innerHTML = `<header class="row"><a class="brand" href="/">folio</a><span>SHOP ADMIN</span><nav><a href="/">View shop ↗</a><button data-act="logout">${icon("exit")} ${e(username)}</button></nav></header>
 <div class="row heading"><h1>Store <em>overview</em></h1><button data-act="reload">Refresh</button></div>
 <div class="stats">${[
   ["Order value", total(orders)],
   ["Open orders", orders.filter((o) => nextStatus[o.status]).length],
   ["Products", products.length],
   ["Customers", customers.length],
 ]
   .map(([label, value]) => `<div>${label}<strong>${value}</strong></div>`)
   .join("")}</div>
 <nav class="tabs" aria-label="Manage shop">${tabs.map((name, i) => `<button data-act="tab" data-id="${i}" aria-pressed="${i === tab}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${symbols[i]}"/></svg>${name}</button>`).join("")}</nav>
 <div class="row controls"><label>${icon("search")}<input type="search" aria-label="Search ${tabs[tab]}" placeholder="Search ${tabs[tab].toLowerCase()}" value="${e(query)}"></label><select aria-label="Filter ${tabs[tab]}"><option value="">All ${tabs[tab].toLowerCase()}</option>${options.map((x) => `<option ${x === filter ? "selected" : ""}>${x}</option>`).join("")}</select>${!tab ? `<button class="primary" data-act="edit">${icon("plus")} New product</button>` : ""}</div>
 <div id="records"></div>`;
  $(".controls input").oninput = (ev) => {
    query = ev.target.value;
    rows();
  };
  $(".controls select").onchange = (ev) => {
    filter = ev.target.value;
    rows();
  };
  rows();
}
function rows() {
  const matches = (text, status) =>
    (!filter || status === filter) &&
    text.toLowerCase().includes(query.toLowerCase().trim());
  const headings = [
    ["Product", "Category", "Price", "Stock", "Action"],
    ["Order", "Customer", "Total", "Status", "Action"],
    ["Customer", "Orders", "Order value", "Access", "Action"],
  ][tab];
  let data;
  if (tab === 0)
    data = products
      .filter((p) =>
        matches(p.title + " " + p.category, p.stock ? "In stock" : "Sold out"),
      )
      .map((p) => [
        `<div class="item">${art(p)}<b>${e(p.title)}</b></div>`,
        e(p.category),
        money(p.price),
        p.stock || "Sold out",
        action("edit", p.id, "Edit"),
      ]);
  if (tab === 1)
    data = orders
      .filter((o) => matches("#" + o.id + " " + buyer(o), o.status))
      .map((o) => [
        `<b>#${o.id}</b> · ${o.created.slice(0, 10)}`,
        e(buyer(o)),
        money(o.total),
        o.status,
        action("order", o.id, "View order"),
      ]);
  if (tab === 2)
    data = customers
      .filter((c) => matches(c.name, c.suspended ? "Suspended" : "Active"))
      .map((c) => {
        const list = historyFor(c.id);
        return [
          `<b>${e(c.name)}</b>`,
          list.length,
          total(list),
          c.suspended ? "Suspended" : "Active",
          action("customer", c.id, "Manage"),
        ];
      });
  $("#records").innerHTML = data.length
    ? `<table aria-label="${tabs[tab]}"><thead><tr>${headings.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${data.map((row) => `<tr>${row.map((cell, i) => `<td data-label="${headings[i]}">${cell}</td>`).join("")}</tr>`).join("")}</tbody></table>`
    : `<p>No ${tabs[tab].toLowerCase()} ${query || filter ? "match your filters." : "yet."}</p>`;
}
function readImage(file) {
  return new Promise((resolve, reject) => {
    if (
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    )
      return reject(Error("Choose a JPEG, PNG or WebP up to 5 MB."));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error("Unable to read file"));
    reader.readAsDataURL(file);
  });
}
function edit(p = {}) {
  modal(
    p.id ? "Edit product" : "New product",
    `<form data-act="save" data-id="${p.id || ""}" data-stock="${p.stock ?? 0}">
 <div class="upload"><div id="preview">${p.id ? art(p) : icon("plus")}</div><label>Product image<input type="file" name="image" accept="image/jpeg,image/png,image/webp" ${p.id ? "" : "required"}><small>JPEG, PNG or WebP · 5 MB max</small></label></div>
 <label>Title<input required name="title" maxlength="60" value="${e(p.title)}"></label>
 <label>Category<input required name="category" maxlength="30" value="${e(p.category)}"></label>
 <label>Description<textarea required name="description" maxlength="500">${e(p.description)}</textarea></label>
 <div class="pair"><label>Price (₹)<input type="number" min="0.01" max="1000000" step=".01" name="price" required value="${p.id ? p.price / 100 : ""}"></label>
 <label>Stock<input type="number" min="0" max="10000" name="stock" required value="${p.stock ?? 0}"></label></div><button class="primary">Save product</button></form>`,
  );
  const input = $("[name=image]");
  input.onchange = async () => {
    const preview = $("#preview");
    preview.innerHTML = p.id ? art(p) : icon("plus");
    $("dialog [role=alert]").textContent = "";
    const file = input.files[0];
    if (!file) return;
    try {
      const img = new Image();
      img.alt = "Upload preview";
      img.src = await readImage(file);
      await img.decode();
      if (input.files[0] === file) preview.replaceChildren(img);
    } catch {
      input.value = "";
      report(Error("Choose a valid JPEG, PNG or WebP up to 5 MB."));
    }
  };
}
function order(o) {
  const next = nextStatus[o.status];
  modal(
    "Order #" + o.id,
    `<p>${e(buyer(o))} · ${o.created} UTC</p><p>${e(o.address)}</p>${o.items.map((i) => `<div class="row"><span>${e(i.title)} × ${i.qty}</span>${money(i.price * i.qty)}</div>`).join("")}
 <p class="row"><b>${o.status}</b><b>${money(o.total)}</b></p>${next ? `<button class="primary" data-act="advance" data-id="${o.id}">Mark ${next}</button>` : ""}`,
  );
}
function customer(c) {
  const list = historyFor(c.id);
  modal(
    c.name,
    `<p>${list.length} orders · ${total(list)}</p>${list.map((o) => action("order", o.id, "#" + o.id + " · " + o.status + " · " + money(o.total))).join("")}
 <form data-act="update" data-id="${c.id}"><label>Private staff note<textarea name="note" maxlength="500">${e(c.note)}</textarea></label>
 <label>Account access<select name="access"><option>Active</option><option ${c.suspended ? "selected" : ""}>Suspended</option></select></label>
 <small>Suspending signs the customer out and blocks login. Their orders stay intact.</small><button class="primary">Save customer</button></form>`,
  );
}
async function saved(message) {
  dialog.close();
  toast(message);
  await load();
}
bind({
  reload: load,
  tab: (_, el) => {
    tab = +el.dataset.id;
    query = filter = "";
    render();
  },
  edit: (_, el) => edit(lookup(products, el.dataset.id)),
  save: async (d, el) => {
    const id = el.dataset.id;
    const image =
      d.image.size || d.image.name ? await readImage(d.image) : undefined;
    await api(
      "products" + (id ? "/" + id : ""),
      {
        ...d,
        image,
        stock: +d.stock,
        originalStock: +el.dataset.stock,
        price: Math.round(Number(d.price) * 100),
      },
      id ? "PUT" : "POST",
    );
    query = filter = "";
    await saved("Product saved");
  },
  order: (_, el) => order(lookup(orders, el.dataset.id)),
  advance: async (_, el) => {
    const o = lookup(orders, el.dataset.id);
    await api("orders/" + o.id, { status: nextStatus[o.status] }, "PATCH");
    await saved("Order updated");
  },
  customer: (_, el) => customer(lookup(customers, el.dataset.id)),
  update: async (d, el) => {
    const suspended = d.access === "Suspended";
    if (
      suspended &&
      !lookup(customers, el.dataset.id).suspended &&
      !confirm("Suspend this account and end all sessions?")
    )
      return;
    await api(
      "customers/" + el.dataset.id,
      { note: d.note, suspended },
      "PATCH",
    );
    await saved("Customer saved");
  },
});
try {
  username = (await api("me")).name;
  await load();
  if (products && location.hash.startsWith("#edit-")) {
    const p = lookup(products, location.hash.slice(6));
    history.replaceState(null, "", "/admin");
    if (p) edit(p);
  }
} catch (error) {
  report(error);
}

import {
  $,
  root,
  esc as e,
  api,
  bind,
  modal,
  login,
  toast,
  dialog,
  icon,
  report,
} from "./ui.js";
let me,
  state,
  category = "",
  query = "",
  sort = "",
  saved = false;
const money = (n) => "$" + (n / 100).toFixed(2);
const product = (el) => state.products.find((p) => p.id === +el.dataset.id);
const quantity = (id) => state.cart.find((p) => p.id === id)?.qty || 0;
const art = (p) => `<img src="/${p.art}.svg" alt="${e(p.title)} artwork">`;
const wish = (p) =>
  `<button data-act="wish" data-id="${p.id}" aria-label="Save ${e(p.title)}" aria-pressed="${state.saved.includes(p.id)}">${icon("heart")}</button>`;
function grid() {
  const items = state.products.filter(
    (p) =>
      (!category || category === p.category) &&
      (!saved || state.saved.includes(p.id)) &&
      (p.title + " " + p.description)
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  if (sort) items.sort((a, b) => (a.price - b.price) * Number(sort));
  $("#grid").innerHTML =
    items
      .map(
        (p) =>
          `<article><button class="print" data-act="detail" data-id="${p.id}"><span class="wall">${art(p)}</span><span class="row">${e(p.title)}<small>${money(p.price)}</small></span><small>${e(p.category)} · ${p.stock ? "30 × 40 cm" : "Sold out"}</small></button>${wish(p)}</article>`,
      )
      .join("") ||
    "<p>No matching prints. Try another collection or search.</p>";
}
async function refresh() {
  state = await api("products");
  root.innerHTML = `<header class="row"><button class="brand" data-act="home"><svg aria-hidden="true" viewBox="0 0 36 40" width="34" height="40" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 34V16a14 14 0 0 1 28 0v18ZM8 34V16a9 9 0 0 1 18 0v18M13 34V16a4 4 0 0 1 8 0v18"/></svg>folio</button><nav>
${me ? `<button data-act="orders">${icon("orders")} Orders</button><button data-act="logout" aria-label="Sign out ${e(me)}">${icon("exit")} ${e(me)}</button>` : '<button data-act="signin">Sign in</button>'}
<button data-act="wishlist" aria-label="Wishlist ${state.saved.length}">${icon("heart")} ${state.saved.length}</button><button class="primary" data-act="cart">${icon("bag")} Bag (${state.cart.reduce((n, p) => n + p.qty, 0)})</button></nav></header>
<div class="row intro"><h1>${saved ? "Saved prints" : "The <em>print</em> shop"}</h1><p>Original art on textured matte paper.<br>One size. Unframed. Free delivery.</p></div>
<div class="row filters"><div>${["", ...new Set(state.products.map((p) => p.category))].map((c) => `<button class="${category === c ? "current" : ""}" data-act="category" data-value="${e(c)}">${e(c || "All prints")}</button>`).join("")}</div>
<div class="row"><label>${icon("search")}<input aria-label="Search prints" placeholder="Search prints" value="${e(query)}"></label><select aria-label="Sort by price"><option value="">Featured</option><option value="1">Price ↑</option><option value="-1">Price ↓</option></select></div></div>
${state.admin ? '<button data-act="manage">+ New product</button>' : ""}<div id="grid"></div>`;
  $(".filters input").oninput = (ev) => {
    query = ev.target.value;
    grid();
  };
  $(".filters select").value = sort;
  $(".filters select").onchange = (ev) => {
    sort = ev.target.value;
    grid();
  };
  grid();
}
function bag() {
  modal(
    "Shopping bag",
    state.cart.length
      ? state.cart
          .map(
            (
              p,
            ) => `<div class="line">${art(p)}<div><b>${e(p.title)}</b><br>${money(p.price * p.qty)} · ${p.stock} available<div>
${[
  [-1, "−", "Decrease"],
  [1, "+", "Increase"],
  [0, "Remove", "Remove"],
]
  .map(
    ([n, text, name]) =>
      `<button aria-label="${name} ${e(p.title)}" data-act="quantity" data-id="${p.id}" data-qty="${n ? p.qty + n : 0}">${text}</button>`,
  )
  .join("")}</div></div></div>`,
          )
          .join("") +
          `<form data-act="checkout"><label>Full delivery address<textarea required minlength="10" maxlength="300" name="address"></textarea></label><b>Cash on delivery · ${money(state.cart.reduce((sum, p) => sum + p.price * p.qty, 0))}</b><button class="primary">Place order</button></form>`
      : "<p>Your bag is empty. Open a print to add it here.</p>",
  );
}
async function orders() {
  const list = await api("orders");
  modal(
    state.admin ? "Manage orders" : "My orders",
    list
      .map((o) => {
        const next = {
          Received: "Packing",
          Packing: "Shipped",
          Shipped: "Delivered",
        }[o.status];
        return `<section><h3>#${o.id} · ${o.status} · ${money(o.total)}</h3><small>${o.created} UTC</small><p>${o.items.map((p) => e(p.title) + " × " + p.qty).join(", ")}<br>${e(o.address)}</p>${state.admin && next ? `<button class="primary" data-act="advance" data-id="${o.id}" data-status="${next}">Mark ${next}</button>` : ""}</section>`;
      })
      .join("") || "<p>No orders yet.</p>",
  );
}
async function setQty(id, qty) {
  await api("cart/" + id, { qty }, "PUT");
  await refresh();
  bag();
}
function collection(value) {
  category = query = "";
  saved = value;
  return refresh();
}
bind({
  home: () => collection(false),
  wishlist: () => (me ? collection(!saved) : login()),
  category: (_, el) => {
    category = el.dataset.value;
    return refresh();
  },
  detail: (_, el) => {
    const p = product(el);
    modal(
      p.title,
      `<div class="wall">${art(p)}</div><p>${e(p.description)}</p><p>30 × 40 cm · Unframed · ${p.stock} available</p><div class="row"><button class="primary" data-act="add" data-id="${p.id}" ${p.stock ? "" : "disabled"}>Add to bag · ${money(p.price)}</button>${wish(p)}${state.admin ? `<button data-act="manage" data-id="${p.id}">Edit</button>` : ""}</div>`,
    );
  },
  wish: async (_, el) => {
    if (!me) return login();
    const { id } = product(el);
    await api("saved/" + id, { saved: !state.saved.includes(id) }, "PUT");
    await refresh();
    el.setAttribute("aria-pressed", state.saved.includes(id));
  },
  add: (_, el) =>
    me ? setQty(el.dataset.id, quantity(+el.dataset.id) + 1) : login(),
  cart: () => (me ? bag() : login()),
  quantity: (_, el) => setQty(el.dataset.id, +el.dataset.qty),
  checkout: async (d) => {
    await api("orders", {
      ...d,
      items: state.cart.map(({ id, price, qty }) => ({ id, price, qty })),
    });
    dialog.close();
    toast("Order received");
    await refresh();
    await orders();
  },
  orders,
  advance: async (_, el) => {
    await api(
      "orders/" + el.dataset.id,
      { status: el.dataset.status },
      "PATCH",
    );
    await orders();
  },
  manage: (_, el) => {
    const p = product(el) || {};
    modal(
      "Product details",
      `<form data-act="save" data-id="${p.id || ""}">${["title", "category", "description", "price", "stock", "art"].map((key, i) => `<label>${["Title", "Category", "Description", "Price in USD cents", "Stock", "Artwork number (0–5)"][i]}<input required name="${key}" type="${i < 3 ? "text" : "number"}" value="${e(p[key])}"></label>`).join("")}<button class="primary">Save product</button></form>`,
    );
  },
  save: async (d, el) => {
    const id = el.dataset.id;
    await api(
      "products" + (id ? "/" + id : ""),
      { ...d, art: +d.art, stock: +d.stock, price: +d.price },
      id ? "PUT" : "POST",
    );
    dialog.close();
    await collection(false);
  },
});
try {
  me = (await api("me")).name;
  await refresh();
} catch (error) {
  report(error);
}

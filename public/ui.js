export const $ = (s) => document.querySelector(s),
  root = $("#app"),
  dialog = $("dialog");
export const esc = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const paths = {
  plus: "M5 12h14M12 5v14",
  close: "M6 6l12 12M18 6 6 18",
  exit: "M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7m3-12 4 4-4 4m-6-4h10",
  bag: "M5 8h14l1.3 11a2 2 0 0 1-2 2H5.7a2 2 0 0 1-2-2ZM8.5 10V6a3.5 3.5 0 0 1 7 0v4",
  heart:
    "M12 20.7C10 19 2.5 14 2.5 8.8 2.5 3.5 9 2 12 6.5 15 2 21.5 3.5 21.5 8.8 21.5 14 14 19 12 20.7Z",
  search: "M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15ZM16 16l5 5",
  orders:
    "M4 7.5 12 3l8 4.5v9L12 21l-8-4.5ZM4 7.5l8 4.5 8-4.5M12 12v9M8 5.25l8 4.5v4",
};
export const icon = (name) =>
  `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
let timer,
  pending = 0;
export function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 4000);
}
export async function api(path, data, method = data ? "POST" : "GET") {
  if (++pending === 1) document.body.classList.add("busy");
  try {
    const response = await fetch("/api/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (response.status === 429)
      throw Error("Too many requests. Try again later.");
    if (response.status === 413)
      throw Error("Image too large. Choose a file under 5 MB.");
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  } finally {
    if (!--pending) document.body.classList.remove("busy");
  }
}
export function modal(title, html) {
  dialog.innerHTML = `<div class="row"><h2 id="heading">${esc(title)}</h2><button aria-label="Close" data-act="close">${icon("close")}</button></div>${html}<p role="alert"></p>`;
  if (!dialog.open) dialog.showModal();
}
export function login(register = false) {
  modal(
    register ? "Create account" : "Sign in",
    `<form data-act="${register ? "register" : "login"}">
<label>Username<input autofocus name="name" autocomplete="username" required maxlength="24"></label>
<label>Password · 10 characters minimum<input name="password" type="password" autocomplete="${register ? "new" : "current"}-password" minlength="10" required></label>
<button class="primary">${register ? "Create account" : "Sign in"}</button></form>
<button data-act="${register ? "signin" : "signup"}">${register ? "Already registered? Sign in" : "New here? Create account"}</button>`,
  );
}
export function report(error) {
  if (dialog.open) $("dialog [role=alert]").textContent = error.message;
  else toast(error.message);
}
export function bind(actions) {
  Object.assign(actions, {
    close: () => dialog.close(),
    signup: () => login(true),
    signin: () => login(),
    logout: () => api("logout", {}).then(() => location.reload()),
  });
  for (const key of ["register", "login"])
    actions[key] = async (data) => {
      await api(key, data);
      location.reload();
    };
  async function dispatch(el, data) {
    if (!el || el.inert) return;
    el.inert = true;
    try {
      await actions[el.dataset.act](data, el);
    } catch (error) {
      report(error);
    } finally {
      el.inert = false;
    }
  }
  document.addEventListener("click", (e) =>
    dispatch(e.target.closest("button[data-act]")),
  );
  document.addEventListener("submit", (e) => {
    e.preventDefault();
    dispatch(e.target, Object.fromEntries(new FormData(e.target)));
  });
}

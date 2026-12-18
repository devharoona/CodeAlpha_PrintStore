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
  plus: "M12 4v16M4 12h16",
  close: "M5 5l14 14M19 5L5 19",
  heart: "M12 21 3 12C-2 4 8 0 12 7 16 0 26 4 21 12Z",
  bag: "M4 8h16l1 13H3ZM8 9V6a4 4 0 0 1 8 0v3",
  board: "M3 4h18v16H3ZM9 4v16M15 4v16",
  chat: "M3 4h18v13H9l-6 4Z",
  clock: "M12 2a10 10 0 1 0 .01 0M12 6v6l4 2",
  search: "M17 10a7 7 0 1 0 0 .1M15 15l6 6",
  user: "M16 7a4 4 0 1 0 0 .1M4 21a8 8 0 0 1 16 0",
  exit: "M10 3H3v18h7M8 12h13l-5-5m5 5-5 5",
};
export const icon = (name) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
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

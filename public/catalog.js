import { esc } from "./ui.js";
const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const money = (paise) => currency.format(paise / 100);
export const art = (p) =>
  `<img src="${p.art === null ? "/api/images/" + p.id : "/" + p.art + ".svg"}" alt="${esc(p.title)} artwork">`;
export const nextStatus = {
  Received: "Packing",
  Packing: "Shipped",
  Shipped: "Delivered",
};


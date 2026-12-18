import { createApp } from "./core.js";
const port = Number(process.env.PORT || 3200);
const origin = process.env.ORIGIN || "http://localhost:" + port;
const { server } = createApp(origin, process.env.DB);
server.listen(port, process.env.HOST || "127.0.0.1", () => console.log(origin));

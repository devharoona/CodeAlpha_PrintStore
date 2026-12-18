# Folio — independent print shop

Explore six original SVG art prints by category, search and price. Save favorites, manage quantities and place cash-on-delivery orders in USD. View order history and staff-managed shipping stages.

![Desktop workflow](docs/1440.png)

[Mobile screenshot](docs/390.png) · [Engineering walkthrough](docs/engineering.md)

## Run locally

Use Node.js 26 and npm. Run these commands from the repository root.

```sh
npm ci
npm test
npm start
```

Open [localhost](http://localhost:3200). Use that hostname consistently because the server checks the browser origin. The first start creates data.sqlite. Copy .env.example to .env only for overrides. Keep .env and the database outside version control. Screenshots use isolated example accounts. 

Register a buyer, open a print, add it to the bag and enter a fictional delivery address for local testing. Orders are saved locally. There is no payment processor, carrier integration or physical fulfillment service.

### Staff access

Leave ADMIN_ID at 0 during public registration. To enable management, register a trusted account locally first. Stop the app and inspect the user list on the server.

```sh
node -e "const {DatabaseSync}=require('node:sqlite'); console.table(new DatabaseSync('data.sqlite').prepare('SELECT id,name FROM users').all())"
```

Identify the account you control, set ADMIN_ID to its existing numeric ID in .env and restart. Never preassign a future ID or reuse the setting with a fresh database. Staff can see all addresses and orders. Create or edit products using the six included artwork variants. Set stock to zero to stop sales. Advance fulfillment from Received through Packing and Shipped to Delivered.

## Architecture

Vanilla HTML, CSS and ES modules run in the browser. Express serves both assets and JSON. A single Node process owns the SQLite database. The unit of deployment is one application.

| File | Responsibility |
| --- | --- |
| server.js | Environment and listener |
| core.js | Express middleware, parameterized SQL helpers, session lifecycle |
| routes.js | Domain schema, validation and access rules |
| public/ui.js | Fetch, dialog, icons, escaping and event dispatch |
| public/app.js | Views and workflow state |
| public/base.css, style.css | Shared controls and product styling |
| app.test.js | Integration tests with temporary in-memory data |

Users have many sessions. Username uniqueness ignores case. Cart and saved rows each pair a user with a product. Orders belong to users. Lines snapshot the product title, unit price and quantity at purchase. Prices use integer cents.

## JSON API

Prefix routes with `/api`. Send JSON, the session cookie and the configured Origin on writes, including an empty object for logout. Errors normally return an error field. Handle 400 for bad input, 401 for missing authentication, 403 for forbidden operations, 404 for missing resources, 409 for conflicts and 429 for throttling.

| Method | Path | Input or result |
| --- | --- | --- |
| POST | /register, /login | name and password, returns name and sets cookie |
| GET | /me | name or null |
| POST | /logout | Revokes the current token |
| GET | /products | Public catalog and current account cart, saved IDs and admin flag |
| POST, PUT | /products, /products/:id | Staff only. title, description, category, art (0–5), price in cents, stock |
| PUT | /cart/:id | qty from 0 to 99, bounded by stock. Zero removes |
| PUT | /saved/:id | saved boolean |
| GET | /orders | Own history with lines, all orders for staff |
| POST | /orders | address and items array in cart order with id, qty, price. Returns order ID |
| PATCH | /orders/:id | Staff only. status must be next stage |

## Verification and deployment

Run `npm test` to exercise real HTTP handlers against an isolated database. Read app.test.js for request examples. Run `npm audit --omit=dev` before releases. Repeat the workflow above in separate browser profiles and check keyboard navigation, narrow screens, offline recovery and failed validation.

Use one Node 26 process on a host with persistent disk. Install with `npm ci --omit=dev`. Set DB to a private absolute path on that disk, PORT to the internal port and ORIGIN to the exact public HTTPS origin without a trailing slash. Keep the default loopback listener behind a local TLS reverse proxy or set HOST to 0.0.0.0 on an isolated container network.  Start with `npm start`. Check /api/me, registration and logout over HTTPS. Secure cookies depend on the HTTPS origin.

Before public use, configure per-client throttling at the proxy and verify forwarded IP handling. The built-in limiter sees the proxy IP by default. Restrict database access, back up with SQLite's backup API, rehearse restores and introduce versioned migrations before changing an existing schema. Avoid ephemeral filesystems. For multiple instances, move to PostgreSQL and shared rate limits. This repository does not include hosted infrastructure, account recovery or production monitoring.

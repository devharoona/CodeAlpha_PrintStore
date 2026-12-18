# Folio — independent print shop

Explore six original SVG art prints by category, search and price. Save favorites, manage quantities and place cash-on-delivery orders in Indian rupees. View order history and staff-managed shipping stages.

![Desktop workflow](docs/1440.png)

[Mobile screenshot](docs/390.png) · [Engineering walkthrough](docs/engineering.md)

## Video lessons

Each silent, captioned animation runs for 16 seconds. Open a lesson and choose **View raw** or **Download raw file** if GitHub does not show a player.

| Lesson | What to watch for |
| --- | --- |
| [1. Frontend, backend and database](docs/lessons/1.mp4) | Follow a catalog request from the browser to SQLite and back. |
| [2. Signing in](docs/lessons/2.mp4) | See how password verification leads to a session cookie. |
| [3. Inside checkout](docs/lessons/4.mp4) | Follow a Folio order through validation and a database transaction. |

[Animation source](docs/lessons/render.py) · [Project-specific engineering lessons](#engineering-lessons)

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

Identify the account you control, set ADMIN_ID to its existing numeric ID in .env and restart. Never preassign a future ID or reuse the setting with a fresh database. Staff can see all addresses and orders. Open the [local admin dashboard](http://localhost:3200/admin) to upload or replace product images, filter orders and manage customers. Set stock to zero to stop sales. Advance fulfillment from Received through Packing and Shipped to Delivered.

![Folio dashboard](docs/admin-1440.png)

[Mobile dashboard](docs/admin-390.png)

Enter prices in rupees. The version 1 migration converts legacy USD cents to paise once at a fixed demo rate of ₹92.40 per dollar, rounds each unit to a paise and recomputes receipt totals from the lines. Back up older databases before first start. This is a one-time demo conversion, not a live exchange service.

Use JPEG, PNG or WebP files up to 5 MB and 40 megapixels. Sharp corrects orientation, resizes to fit 1600 × 1600 and saves a WebP in SQLite alongside the product. Originals are discarded. Keep the file field empty on edits to retain the image. Configure the reverse proxy to allow 7 MB JSON bodies on product writes.

Customers lists non-admin users and their order histories. Staff notes are private. Suspension revokes all sessions and prevents new logins until access is restored.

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

Users have many sessions. Username uniqueness ignores case. Cart and saved rows each pair a user with a product. Orders belong to users. Lines snapshot the product title, unit price and quantity at purchase. Prices use integer paise.

## JSON API

Prefix routes with `/api`. Send JSON, the session cookie and the configured Origin on writes, including an empty object for logout. Errors normally return an error field. Handle 400 for bad input, 401 for missing authentication, 403 for forbidden operations, 404 for missing resources, 409 for conflicts and 429 for throttling.

| Method | Path | Input or result |
| --- | --- | --- |
| POST | /register, /login | name and password, returns name and sets cookie |
| GET | /me | name or null |
| POST | /logout | Revokes the current token |
| GET | /products | Public catalog and current account cart, saved IDs and admin flag |
| POST, PUT | /products, /products/:id | Staff only. title, description, category, price in paise, stock, image as a base64 data URL (optional for updates), originalStock on edits |
| GET | /images/:id | Public WebP for products with uploaded images |
| GET, PATCH | /customers, /customers/:id | Staff only. List customers or update note and suspended flag |
| PUT | /cart/:id | qty from 0 to 99, bounded by stock. Zero removes |
| PUT | /saved/:id | saved boolean |
| GET | /orders | Own history with lines, all orders for staff |
| POST | /orders | address and items array in cart order with id, qty, price. Returns order ID |
| PATCH | /orders/:id | Staff only. status must be next stage |

## Verification and deployment

Run `npm test` to exercise real HTTP handlers against an isolated database. Read app.test.js for request examples. Run `npm audit --omit=dev` before releases. Repeat the workflow above in separate browser profiles and check keyboard navigation, narrow screens, offline recovery and failed validation.

Use one Node 26 process on a host with persistent disk. Install with `npm ci --omit=dev`. Set DB to a private absolute path on that disk, PORT to the internal port and ORIGIN to the exact public HTTPS origin without a trailing slash. Keep the default loopback listener behind a local TLS reverse proxy or set HOST to 0.0.0.0 on an isolated container network.  Start with `npm start`. Check /api/me, registration and logout over HTTPS. Secure cookies depend on the HTTPS origin.

Before public use, configure per-client throttling at the proxy and verify forwarded IP handling. The built-in limiter sees the proxy IP by default. Restrict database access, back up with SQLite's backup API, rehearse restores and introduce versioned migrations before changing an existing schema. Avoid ephemeral filesystems. For multiple instances, move to PostgreSQL and shared rate limits. This repository does not include hosted infrastructure, account recovery or production monitoring.

## Engineering lessons

### 1. Identity and access

Start with createApp in core.js. Middleware runs in order. Express parses bounded JSON, checks the origin on writes and resolves a cookie. The auth function stops anonymous requests. Registration uses asynchronous scrypt with a random salt. Login derives the same bytes and compares them with timingSafeEqual. Only a digest of the random session token is persisted. A logout deletes that row.

A signed stateless token can reduce reads but makes immediate revocation harder. Here a database query buys immediate revocation on the next HTTP request. HttpOnly limits script access to the cookie. It cannot prevent a malicious script from making requests, so keep escaping untrusted text in UI templates. In review, distinguish authentication (who is this?) from authorization (may this person act on this record?).

### 2. Model the business rule

Read basket and the POST orders handler. A cart is mutable, while an order records a purchase at a point in time. Reusing current product prices for old receipts would rewrite history. Storing line snapshots costs space but preserves the receipt.

The transaction helper uses BEGIN IMMEDIATE to acquire the write lock before reading the bag. UPDATE products SET stock=stock-? WHERE id=? AND stock>=? reserves only available units. If even one update changes zero rows, throw and roll back every change. Never await network calls inside this synchronous helper. The client price is checked for staleness and never used to compute the total.

A cleared bag rejects an immediate retry. A professional payment service would additionally persist idempotency keys to recover the original response after a timeout. Cash on delivery keeps payment collection outside this system.

### 3. Browser and transport

Open public/ui.js. bind delegates clicks and form submissions from the document, so newly rendered buttons still work. api awaits fetch and checks response.ok. A 409 resolves the fetch promise normally. Network errors reject it. Handle both. In public/app.js trace setQty → refresh → bag. PUT sets an absolute quantity, so repeating the same request does not add another copy. POST creates a new order. GET reads history. Quantity zero deletes the cart row. The small catalog filters locally. At scale, index searchable fields and paginate on the server.

### 4. Test like a reviewer

Run npm test and inspect app.test.js. Each account keeps its own cookie. Real HTTP and SQL catch mistakes mocked handlers miss. An in-memory database keeps runs independent but cannot prove restart persistence. Test that separately with a disposable file. Try changing the price after adding an item. Predict which check rejects checkout, then add that case to the suite. Before shipping, test backups, browser accessibility, peak load and recovery from interrupted connections.


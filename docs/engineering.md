# Follow a request through Folio

## 1. Identity and access

Start with createApp in core.js. Middleware runs in order. Express parses bounded JSON, checks the origin on writes and resolves a cookie. The auth function stops anonymous requests. Registration uses asynchronous scrypt with a random salt. Login derives the same bytes and compares them with timingSafeEqual. Only a digest of the random session token is persisted. A logout deletes that row.

A signed stateless token can reduce reads but makes immediate revocation harder. Here a database query buys immediate revocation on the next HTTP request. HttpOnly limits script access to the cookie. It cannot prevent a malicious script from making requests, so keep escaping untrusted text in UI templates. In review, distinguish authentication (who is this?) from authorization (may this person act on this record?).

## 2. Model the business rule

Read basket and the POST orders handler. A cart is mutable, while an order records a purchase at a point in time. Reusing current product prices for old receipts would rewrite history. Storing line snapshots costs space but preserves the receipt.

The transaction helper uses BEGIN IMMEDIATE to acquire the write lock before reading the bag. UPDATE products SET stock=stock-? WHERE id=? AND stock>=? reserves only available units. If even one update changes zero rows, throw and roll back every change. Never await network calls inside this synchronous helper. The client price is checked for staleness and never used to compute the total.

A cleared bag rejects an immediate retry. A professional payment service would additionally persist idempotency keys to recover the original response after a timeout. Cash on delivery keeps payment collection outside this system.

## 3. Browser and transport

Open public/ui.js. bind delegates clicks and form submissions from the document, so newly rendered buttons still work. api awaits fetch and checks response.ok. A 409 resolves the fetch promise normally. Network errors reject it. Handle both. In public/app.js trace setQty → refresh → bag. PUT sets an absolute quantity, so repeating the same request does not add another copy. POST creates a new order. GET reads history. Quantity zero deletes the cart row. The small catalog filters locally. At scale, index searchable fields and paginate on the server.

## 4. Test like a reviewer

Run npm test and inspect app.test.js. Each account keeps its own cookie. Real HTTP and SQL catch mistakes mocked handlers miss. An in-memory database keeps runs independent but cannot prove restart persistence. Test that separately with a disposable file. Try changing the price after adding an item. Predict which check rejects checkout, then add that case to the suite. Before shipping, test backups, browser accessibility, peak load and recovery from interrupted connections.

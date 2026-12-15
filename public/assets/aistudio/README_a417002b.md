# BGS Perfume — Full-stack starter

This project includes a responsive storefront, separate customer and admin sign-in pages, a Node.js/Express backend, SQLite database, password hashing, session-based authentication, customer profiles, order tracking, admin order management, and customer support tickets.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
1. Extract the ZIP.
2. Open a terminal in this folder.
3. Install dependencies: `npm install`
4. Copy `.env.example` to `.env`.
5. Change `SESSION_SECRET` and `ADMIN_PASSWORD` in `.env`.
6. Start: `npm start`
7. Open `http://localhost:3000`

## Local demo admin login
- Email: `admin@bgsperfume.local`
- Password: `ChangeThisAdminPassword123!`

These are local-development demo credentials only. Change `ADMIN_PASSWORD` before first run and never deploy with the example password. The first admin account is created when the database is initialized. If you already started the app once, changing `ADMIN_PASSWORD` alone will not overwrite the existing admin's password; for a fresh local test, stop the server and delete `data/bgs-perfume.db`, then restart. This deletes local demo data.

## Customer login
There is no shared customer password. Use **Customer login → Create an account** to register a customer account with your own email and password. Passwords are hashed with bcrypt before storage.

## Important before going live
- This is a functional local full-stack starter, not a production-certified commerce system.
- Online payments are not integrated. Demo orders are created as unpaid. Add a payment provider and verify payment webhooks on the server before accepting money.
- The default Express session store is in-memory. Use a persistent session store for deployment.
- Add rate limiting, CSRF protection, email verification, password reset, backups, monitoring, HTTPS, and a production secret manager before public launch.
- Configure real product price, product copy, delivery, tax, returns, privacy policy, and contact/support details.
- Admin login is role-checked on the server; do not share the admin password with customers.

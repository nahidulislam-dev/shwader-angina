# Shwader Angina

A food ordering website: MongoDB/Express/Node backend, plain HTML/CSS/JS
storefront, and an admin panel — with Cash on Delivery and online payments
(SSLCommerz) at checkout.

## Structure
- `backend/` — Express API (products, orders, users, payment)
- `fornend/` — storefront (`index.html`) + `adminPanel/` (admin dashboard)

## Setup
1. `npm install`
2. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `MONGO_URI` — your MongoDB connection string
   - `JWT_SECRET` — a long random string (used to sign admin login sessions).
     Generate one with: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   - `SSLCZ_STORE_ID` / `SSLCZ_STORE_PASSWD` — SSLCommerz sandbox credentials
     ([get free sandbox credentials here](https://developer.sslcommerz.com/registration/))
3. Create your first admin account (public registration only creates regular
   customer accounts, on purpose):
   ```
   npm run create-admin -- <phone> <password> "<name>"
   ```
4. `npm start` (runs on `http://localhost:5000` by default)
5. Open `fornend/index.html` for the storefront, or
   `fornend/adminPanel/admin.html` for the admin panel — log in with the
   admin account you created in step 3.

## Auth model
- Customers can self-register (`POST /api/users/register`) — always as role
  `customer`.
- Admin accounts are created only via `npm run create-admin`, never through
  the public API.
- Passwords are hashed with bcrypt, never stored or returned in plaintext.
- Admin login returns a JWT; the admin panel sends it as
  `Authorization: Bearer <token>` on every request that adds/edits/deletes
  products or reads the full order/customer lists.
- Product listing (`GET /api/products`) and placing an order stay public —
  that's the storefront's normal, unauthenticated traffic.

## Known limitations / next improvements
- No email/OTP verification on customer registration.
- No rate limiting on the login route (worth adding if this goes live).
- Product name/description are rendered with `innerHTML` on the storefront;
  since only admins can create products now this is lower risk, but escaping
  that output would still be good defense-in-depth.
- `API_BASE` / `SERVER_BASE_URL` are hardcoded to `localhost` — update these
  before deploying anywhere else.

## Repo hygiene
- `.env` is git-ignored — never commit real database or payment credentials.
  If a real `.env` was ever shared or committed, rotate those credentials.

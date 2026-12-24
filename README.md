# WebKino — E-commerce Marketplace & Setup Service

WebKino is a full-stack e-commerce website marketplace, licensed source code delivery platform, and done-for-you setup service built with **React, Vite, Express, TypeScript, Tailwind CSS, SQLite, and JSZip**.

## Key Features

- **Bilingual UI (EN / বাংলা):** Persistent language switcher across navigation, marketplace, live demos, checkout, customer dashboard, and admin console.
- **Template Marketplace & Live Demos:** Filter by category (`Fashion`, `Electronics`, `Grocery`, `Cosmetics`), search instantly, and open interactive storefront previews (`/demo/:slug`) with Desktop/Mobile viewport toggling and a working cart drawer.
- **Manual Payment Checkout:** Zero-fee payment instructions for **bKash, Nagad, Rocket, and Bank Transfer** with sender number, Transaction ID (`TrxID`), WhatsApp number, and notes.
- **Customer Dashboard (`/dashboard`):** Live 5-step tracker (`Pending → Payment Verified → Code Delivered → Setup in Progress → Live`), unique license key, unlimited protected `.zip` downloads for verified orders, setup onboarding form (with safe image upload), support ticket thread, and direct WhatsApp link.
- **Admin Console (`/admin`):** Approve payments (auto-issues license keys & unlocks ZIP downloads), reject orders, update setup stages, manage templates (Add/Edit/Delete), and reply to support tickets.

## Local Setup (Zero-Cost)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure optional environment variables
Copy `.env.example` to `.env` if you want to override the default admin credentials or support WhatsApp number:
```bash
cp .env.example .env
```

### 3. Run the development server
```bash
npm run dev
```
Open `http://localhost:3000`. The SQLite database (`data/webkino.sqlite`) initializes automatically and seeds:
- **4 e-commerce templates:** Atelier Loom (Fashion), Circuit Haus (Electronics), Harvest Crate (Grocery), Flora Apothecary (Cosmetics)

*(For production sharing, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your environment before launching.)*

### 4. Production build
```bash
npm run build
npm start
```

## Deploying for Free on Netlify + Firebase

Because this local build uses **SQLite** and **Express** for the backend API and ZIP generator, hosting on **Netlify (static frontend)** + **Firebase (database & auth)** works best by splitting the layers:

### Step 1: Host the Frontend on Netlify (Free)
1. Push your repository to GitHub.
2. Log in to [Netlify](https://app.netlify.com) and select **Add new site → Import an existing project**.
3. Choose your repository and set:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
4. Add a `netlify.toml` (or `_redirects` file in `public/`) so SPA routes work on refresh:
   ```toml
   [build]
     command = "npm run build"
     publish = "dist"

   [[redirects]]
     from = "/*"
     to = "/index.html"
     status = 200
   ```
5. Click **Deploy site**.

### Step 2: Set up Firebase (Free Spark Plan)
1. Open the [Firebase Console](https://console.firebase.google.com) and create a new project.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Enable **Firestore Database** in production mode and create collections matching the SQLite schema:
   - `templates` (public read, admin write)
   - `orders` (owner read/create, admin update)
   - `tickets` & `messages` (owner & admin access)
4. Enable **Firebase Storage** (or host private ZIP archives behind a **Cloud Function / Netlify Function**) to verify the user's ID token, ownership, approved order status, and download limit before streaming the `.zip` file.
5. Add your Firebase web config values (`VITE_FIREBASE_*`) inside **Netlify → Site configuration → Environment variables**, then trigger a redeploy.

### Alternative: Single-Server Hosting (SQLite intact)
If you want to deploy this repository **as-is with zero refactoring** (keeping SQLite, Express, and JSZip), host it on a persistent Node.js platform such as **Render, Railway, Fly.io, or a small VPS** with a mounted volume for `data/webkino.sqlite` and `data/uploads/`.

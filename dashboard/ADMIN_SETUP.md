# PromptToInvoice Admin Console

The project now includes an admin console at `/admin`.

## 1. Configure the backend

Create `backend/.env` locally (do not commit it) with your existing values:

```env
MONGODB_URI=your-existing-mongodb-atlas-uri
JWT_SECRET=your-existing-jwt-secret
GEMINI_API_KEY=your-existing-gemini-key
```

## 2. Install dependencies

From the backend folder:

```bash
npm install
```

From the frontend folder:

```bash
npm install
```

## 3. Start both apps

Backend:

```bash
npm run dev
```

Frontend:

```bash
npm run dev
```

The frontend is at `http://localhost:5173` and the backend is at `http://localhost:4000`.

## 4. Make your account an admin

Use MongoDB Compass and open the same database used by `MONGODB_URI`.

Open the `users` collection, find your own user document, and add/change:

```json
"role": "admin"
```

If the field does not exist, add it. Do not change `passwordHash`.

Then sign out of PromptToInvoice and sign back in so `/api/auth/me` returns the updated role.

## 5. Open the admin console

Go to:

`http://localhost:5173/admin`

Only users whose MongoDB `role` is exactly `admin` can use the admin API or dashboard.

# Dataflims â€” React.js + SQLite Edition

This is the modernized React.js + SQLite version of the Dataflims movie streaming and download platform. The frontend UI, styles, responsive layout, dark theme, and features have been preserved with pixel-perfect fidelity.

## Architecture

- **Frontend**: [React 19](https://react.dev/) + [Vite](https://vitejs.dev/) + [Tailwind CSS](https://tailwindcss.com/) + [React Router v7](https://reactrouter.com/)
  - Located in [`client/`](file:///client)
  - Pages: Home, Movie details, Video Player (with episodic part support & 3-free-play tracking), Subscription request (with WhatsApp integration), Login, Sign up, Forgot Password, Reset Password.
  - Admin Pages: Admin Dashboard, Movie Management, Multi-part Episode Management, User Subscription Management, Payment Approval.
- **Backend**: [Node.js](https://nodejs.org/) + [Express](https://expressjs.com/)
  - Located in [`server/`](file:///server)
  - Native SQLite driver (`node:sqlite DatabaseSync`) â€” zero native C++ compilation issues.
  - Session cookies, bcrypt password hashing, and CSRF protection.
- **Database**: [SQLite](https://www.sqlite.org/)
  - A local SQLite database is created at `data/dataflims.sqlite` when the server starts.
  - Runtime databases and exports are excluded from Git because they can contain account data.

## Configuration

Use `.env.example` as a reference and set `ADMIN_PASSWORD` and any database values in the environment used to start the app. This project does not load `.env` files automatically. Never commit credentials or database exports. The server skips creating the initial admin account until `ADMIN_PASSWORD` is set.

Poster images in `uploads/` are included; runtime logs and local database files are not.

## Running the Application

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Run in Development Mode
Starts both the Express API and Vite live-reload dev server concurrently:
```bash
npm run dev
```
- Client runs on: `http://localhost:5173`
- Backend API runs on: `http://localhost:4000`

### 3. Run in Production Mode
Builds the client and serves everything from a single Express server:
```bash
npm run build
npm start
```
- Application is accessible at: `http://localhost:4000`


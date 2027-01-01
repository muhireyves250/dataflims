# One image for the whole site: it builds the pages (client/) and runs the server, which also serves them.
# Used by Vercel (see vercel.json) and Railway (see railway.json).
FROM node:24-slim

WORKDIR /app

# Install dependencies first so code changes don't repeat this step.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY client/package.json client/package-lock.json client/
RUN npm --prefix client ci --include=dev

COPY . .
RUN npm run build && rm -rf client/node_modules

ENV NODE_ENV=production
# Vercel sends visitors to port 80. Railway sets its own PORT, which wins over this one.
ENV PORT=80
CMD ["node", "server/index.js"]

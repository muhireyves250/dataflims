# The old PHP site is still in this repo, and its index.php makes Railway's
# automatic builder treat the project as PHP. This file builds the Node app.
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
CMD ["node", "server/index.js"]

FROM node:22-slim

WORKDIR /app

# Install dependencies first for faster Docker layer caching
COPY package.json .npmrc* bun.lock* package-lock.json* ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

# Copy application source and build the Vite frontend
COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "start"]

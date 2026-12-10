FROM node:22-alpine AS base
WORKDIR /app

# Dependencies & build steps will be activated once Next.js is initialized in Phase 4.
COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

EXPOSE 3000
CMD ["npm", "run", "start"]

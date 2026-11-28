# Build the app, then serve it with a tiny Node server (static files + /api/intent).
# No secret keys are needed. Set GROQ_API_KEY to turn on the optional AI helper for instructions.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm test && npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=80
COPY package.json ./
COPY --from=build /app/dist ./dist
COPY server ./server
COPY shared ./shared
EXPOSE 80
CMD ["node", "server/serve.js"]

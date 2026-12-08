FROM node:24-bookworm-slim AS interfaz
WORKDIR /app/frontend
ENV NG_CLI_ANALYTICS=false
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build && test -s dist/frontend/browser/index.html

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY backend/src/ ./src/
COPY --from=interfaz /app/frontend/dist/frontend/browser/ /app/frontend/dist/frontend/browser/
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]

# EL PAÑOL 360 — Imagen Docker Full-Stack (Frontend Vite + Backend Express + SQLite WAL)
FROM node:24-slim

WORKDIR /app

# Instalar dependencias completas (incluye Vite/Tailwind para construir dist/ y tsx para runtime)
COPY package*.json ./
RUN npm ci

# Copiar código fuente y compilar el cliente de producción
COPY . .
RUN npm run build

ENV PORT=3000
ENV SERVE_STATIC=true
ENV NODE_ENV=production

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["npm", "run", "start"]

FROM node:24-alpine AS base

WORKDIR /app/back
COPY --from=lifehub_scripts /release-info.cjs /app/scripts/release-info.cjs

# Cài đặt dependencies
COPY package*.json ./
COPY prisma ./prisma/
COPY prisma.config.js ./

RUN npm ci --omit=dev

# Sinh Prisma Client cho môi trường Linux container
RUN npx prisma generate

# Copy toàn bộ mã nguồn backend
COPY . .

RUN chown -R node:node /app
USER node

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

CMD ["sh", "-c", "npx prisma migrate deploy && node app.js"]

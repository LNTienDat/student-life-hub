# Stage 1: Build Frontend
FROM node:24-alpine AS builder

WORKDIR /app/front
COPY --from=lifehub_scripts /release-info.cjs /app/scripts/release-info.cjs

COPY package*.json ./
RUN npm ci

COPY . .

# Argument build thời điểm biên dịch
ARG VITE_API_URL
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build

# Stage 2: Serve với Nginx siêu nhẹ
FROM nginx:alpine

COPY --from=builder /app/front/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

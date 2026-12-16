# syntax=docker/dockerfile:1
# Build from the frontend folder:  docker build -t expense-tracker-web frontend

# ---- build ----
FROM node:24-alpine AS build
WORKDIR /app

# Install first (cached until package.json / package-lock.json change), then copy the source.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build -- --configuration production

# ---- run ----
# The unprivileged nginx image runs as a non-root user and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.27-alpine AS final
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
EXPOSE 8080

# === build stage ===
FROM node:20-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
ARG VITE_API_URL=http://localhost:3000
ARG VITE_GUACAMOLE_URL=http://localhost:8080
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_GUACAMOLE_URL=$VITE_GUACAMOLE_URL
RUN npm run build

# === serve stage ===
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

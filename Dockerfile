# Uygulama dili değişirse yalnızca bu dosya değişir. VM'in beklediği tek şey:
# kapsayıcı 80 numaralı porttan http yanıtı versin.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vite bu değerleri derleme sırasında sayfaya yazar.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_KEY
RUN npm run build

FROM nginx:alpine
LABEL app=canli-soru-cevap
COPY --from=build /app/dist /usr/share/nginx/html

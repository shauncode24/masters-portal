# The web app for running on your computer. Hosted builds are deployed with wrangler.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Public values, baked into the bundle at build time. Never add a secret here.
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_API_URL
ARG VITE_TURNSTILE_SITE_KEY
ARG VITE_SIGNUP_ENABLED
RUN npm run build

EXPOSE 5173
CMD ["npx", "vite", "preview", "--host", "0.0.0.0"]

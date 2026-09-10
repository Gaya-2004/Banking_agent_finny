FROM node:20-slim
WORKDIR /app

ENV NODE_ENV=production

# Install production deps first for better layer caching
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy app code (plain JS, no build step; entry point is app.js)
COPY app.js ./
COPY config ./config
COPY controllers ./controllers
COPY middleware ./middleware
COPY routes ./routes
COPY utils ./utils

# Default backend port; Azure may provide WEBSITES_PORT (or PORT).
EXPOSE 3000

CMD ["sh", "-c", "export PORT=${PORT:-${WEBSITES_PORT:-3000}}; node app.js"]

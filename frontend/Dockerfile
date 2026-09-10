FROM node:20-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Build static web output
RUN npx expo export --platform web --output-dir dist

# Inject runtime env loader into index.html (served as /env.js)
RUN node -e "const fs=require('fs');const p='dist/index.html';let h=fs.readFileSync(p,'utf8');if(!h.includes('src=\"/env.js\"')){h=h.replace('</head>','  <script src=\"/env.js\"></script>\\n</head>');fs.writeFileSync(p,h);}console.log('env.js injected');"


FROM nginx:1.27-alpine AS runtime

COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker-entrypoint.sh /docker-entrypoint.sh

# Ensure Unix line endings for Alpine (/bin/sh) and make it executable.
# Without this, Windows CRLF can cause: "exec /docker-entrypoint.sh: no such file or directory"
RUN sed -i 's/\r$//' /docker-entrypoint.sh && chmod +x /docker-entrypoint.sh

EXPOSE 80
ENTRYPOINT ["/docker-entrypoint.sh"]




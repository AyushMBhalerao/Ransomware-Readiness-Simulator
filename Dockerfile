FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY public ./public
COPY sandbox ./sandbox

EXPOSE 3000
VOLUME ["/app/sandbox"]

CMD ["node", "src/server.js"]

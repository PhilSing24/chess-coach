# ---- Stage 1: build the React client ----
FROM node:lts-slim AS client-build
WORKDIR /build
COPY client/package*.json ./
RUN npm install
COPY client/ ./
# Place the Stockfish engine files where the app expects them, from the installed package.
RUN mkdir -p public/stockfish \
 && cp node_modules/stockfish/bin/stockfish-18-lite-single.js public/stockfish/ \
 && cp node_modules/stockfish/bin/stockfish-18-lite-single.wasm public/stockfish/
RUN npm run build

# ---- Stage 2: runtime (server + built client) ----
FROM node:lts-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY server/package*.json ./
RUN npm install --omit=dev
COPY server/ ./
# The compiled client is served as static files by the server.
COPY --from=client-build /build/dist ./public
EXPOSE 3001
CMD ["node", "server.js"]

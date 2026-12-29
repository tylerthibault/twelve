FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY App.tsx app.json index.ts tsconfig.json ./
COPY src ./src
COPY server ./server
ENV EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_DEMO=false
RUN npm run typecheck && npm run build -- --max-workers 2 && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=build /app/src ./src
COPY --from=build /app/server ./server
COPY migrations ./migrations
USER node
EXPOSE 4000
CMD ["node","--experimental-strip-types","server/main.ts"]

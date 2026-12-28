FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production ORBIT_HOST=0.0.0.0 ORBIT_DB=/data/orbit.db
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/web/dist ./web/dist
COPY --from=build /app/examples ./examples
COPY package.json ./
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["node", "dist/cli.js"]
CMD ["start"]

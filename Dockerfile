FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4173

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --chown=node:node servidor.cjs ./
COPY --chown=node:node servidor ./servidor
COPY --chown=node:node assets ./assets
COPY --chown=node:node css ./css
COPY --chown=node:node js ./js
COPY --chown=node:node *.html ./
RUN mkdir -p /app/dados && chown node:node /app/dados

USER node
EXPOSE 4173
CMD ["node", "servidor.cjs"]

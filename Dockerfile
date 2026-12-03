# Local development stack; keeps credentials and host dependencies out of image.
FROM node:22-bookworm-slim
WORKDIR /app
RUN chown node:node /app
USER node
ENV NEXT_TELEMETRY_DISABLED=1
ENV FONTCONFIG_FILE=/app/assets/fonts/fonts.conf
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY --chown=node:node . .
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "dev", "--hostname", "0.0.0.0", "--port", "3000"]

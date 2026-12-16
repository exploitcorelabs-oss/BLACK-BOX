# Deliberately vulnerable CTF target — run ONLY inside the isolated network in
# banks/docker-compose.banks.yml. Build context is the banks/ directory.
FROM node:22-alpine
RUN adduser -D -u 10001 bankuser
WORKDIR /app
COPY lib ./lib
COPY branch4-cmdi ./branch4-cmdi
USER bankuser
ENV PORT=3000 NODE_ENV=production
EXPOSE 3000
CMD ["sh","-c","node branch4-cmdi/server.js"]

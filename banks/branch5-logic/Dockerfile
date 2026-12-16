# Deliberately vulnerable CTF target — run ONLY inside the isolated network in
# banks/docker-compose.banks.yml. Build context is the banks/ directory.
FROM node:22-alpine
RUN adduser -D -u 10001 bankuser
WORKDIR /app
COPY lib ./lib
COPY branch5-logic ./branch5-logic
USER bankuser
ENV PORT=3000 NODE_ENV=production
EXPOSE 3000
CMD ["sh","-c","node branch5-logic/server.js"]

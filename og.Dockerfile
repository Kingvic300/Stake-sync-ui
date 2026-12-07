FROM gcr.io/distroless/nodejs24-debian12:nonroot
WORKDIR /app
COPY package.json og-server.mjs ./
COPY api ./api
EXPOSE 3001
CMD ["og-server.mjs"]

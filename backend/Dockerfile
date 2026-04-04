# IBM Cloud Code Engine / generic container
FROM node:20-alpine
WORKDIR /app
COPY package.json server.js spotify.js env.js ./
ENV NODE_ENV=production
EXPOSE 8080
USER node
CMD ["node", "server.js"]

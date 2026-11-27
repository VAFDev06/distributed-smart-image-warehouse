FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY planner.js ./

CMD ["node", "planner.js"]


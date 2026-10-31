FROM node:22-bookworm-slim AS build

WORKDIR /app

ARG GITHUB_PACKAGES_TOKEN
ENV GITHUB_PACKAGES_TOKEN=${GITHUB_PACKAGES_TOKEN}

COPY package.json yarn.lock .npmrc ./
RUN yarn install --frozen-lockfile

COPY . .
RUN yarn build

# Runtime: official Playwright image (Chromium + system deps) for the Designer.
# The tag must match the playwright-core version in package.json.
FROM mcr.microsoft.com/playwright:v1.63.0-noble

ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

WORKDIR /app

ARG GITHUB_PACKAGES_TOKEN
ENV GITHUB_PACKAGES_TOKEN=${GITHUB_PACKAGES_TOKEN}

COPY package.json yarn.lock .npmrc ./
RUN (command -v yarn >/dev/null || npm i -g yarn@1.22.22) && \
    yarn install --frozen-lockfile --production && yarn cache clean

ENV GITHUB_PACKAGES_TOKEN=

COPY --from=build /app/build ./build

EXPOSE 8080

CMD ["node", "build/server.js"]

FROM node:26.13.1

# Corepack is not bundled with Node 26, so pnpm is installed explicitly and pinned.
RUN npm install --global pnpm@12.23.0

WORKDIR /app

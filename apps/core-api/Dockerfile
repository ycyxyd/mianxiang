FROM node:20-slim AS build
WORKDIR /repo
RUN corepack enable
COPY pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/core-api ./apps/core-api
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @mianxiang/config --filter @mianxiang/schema --filter @mianxiang/rule-engine build
RUN pnpm --filter @mianxiang/core-api prisma:generate
RUN pnpm --filter @mianxiang/core-api build

FROM node:20-slim
WORKDIR /repo
RUN corepack enable
COPY --from=build /repo /repo
WORKDIR /repo/apps/core-api
EXPOSE 3000
CMD ["node", "dist/main.js"]

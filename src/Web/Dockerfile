# The web image: the front end's build, served by the web app, which is also its backend-for-frontend (BFF). Stage 1
# builds web/dist with pnpm. Stage 2 publishes the web app with the .NET SDK. Stage 3 is the chiseled ASP.NET runtime:
# no shell, no package manager, a non-root user, on port 8080, with the build in wwwroot. The base images are pinned
# by digest; Renovate bumps them from roadmap phase 12 on. The build context is the repository root (platform.yaml).
# The framework's npm and NuGet packages come from GitHub Packages, which asks for a token: the build gets it as the
# BuildKit secret `packages` (docker build --secret id=packages,env=PACKAGES_TOKEN), and no layer keeps it.

FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS front-end
WORKDIR /app
# Node 26 has no Corepack, so npm installs pnpm, at the version in packageManager of package.json. pnpm trusts a
# token only in ~/.npmrc, so the same RUN writes it there, installs and deletes it. The pnpm store is a BuildKit cache
# mount: it outlives the layers, so a changed lockfile downloads only the packages that changed.
COPY web/package.json web/pnpm-lock.yaml web/.npmrc ./
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"
RUN --mount=type=secret,id=packages,env=PACKAGES_TOKEN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    echo "//npm.pkg.github.com/:_authToken=${PACKAGES_TOKEN}" > ~/.npmrc \
    && pnpm install --frozen-lockfile --store-dir /pnpm-store \
    && rm ~/.npmrc
# vite.config.ts reads the ports from ../ports.json.
COPY ports.json /ports.json
COPY web/ ./
RUN pnpm build

FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute@sha256:d50f6bd1a60bcc7a16eb0ea542e5663a7ddba5308a35f106c53e5c4465873831 AS build
WORKDIR /repo
# Restores first, from the project files only, so the layer is reused while the dependencies stay the same.
COPY global.json nuget.config ./
COPY src/Directory.Build.props src/Directory.Packages.props src/
COPY src/Web/Web.csproj src/Web/
# The NuGet download cache is a BuildKit cache mount: it outlives the layers, so a changed project file
# downloads only the packages that changed. The packages themselves stay in the layer.
RUN --mount=type=secret,id=packages,env=PACKAGES_TOKEN --mount=type=cache,id=nuget-http,target=/nuget-http \
NUGET_HTTP_CACHE_PATH=/nuget-http dotnet restore src/Web/Web.csproj
COPY src/Web/ src/Web/
RUN dotnet publish src/Web/Web.csproj --configuration Release --no-restore --output /app

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute-chiseled@sha256:a6fc620aae47a926d932f1e076c5f0e97028e39ae3619ddffb8bdc7570b163d4
WORKDIR /app
COPY --from=build /app .
COPY --from=front-end /app/dist wwwroot/
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Web.dll"]

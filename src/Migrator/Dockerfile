# The migrator image, the init container of the api app. The same base images
# and user as src/Api/Dockerfile; it listens on no port. The build context is
# the repository root. The packages come with the BuildKit secret `packages`, as in src/Api/Dockerfile.

FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute@sha256:d50f6bd1a60bcc7a16eb0ea542e5663a7ddba5308a35f106c53e5c4465873831 AS build
WORKDIR /repo
COPY global.json nuget.config ./
COPY src/Directory.Build.props src/Directory.Packages.props src/
COPY src/Api/Api.csproj src/Api/Modules.g.props src/Api/
# The product's own modules, which the Api references (src/Api/Dockerfile).
COPY src/Modules/ src/Modules/
COPY src/Migrator/Migrator.csproj src/Migrator/
# The NuGet download cache is a BuildKit cache mount: it outlives the layers, so a changed project file
# downloads only the packages that changed. The packages themselves stay in the layer.
RUN --mount=type=secret,id=packages,env=PACKAGES_TOKEN --mount=type=cache,id=nuget-http,target=/nuget-http \
NUGET_HTTP_CACHE_PATH=/nuget-http dotnet restore src/Migrator/Migrator.csproj
COPY src/Api/ src/Api/
COPY src/Migrator/ src/Migrator/
RUN dotnet publish src/Migrator/Migrator.csproj --configuration Release --no-restore --output /app

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute-chiseled@sha256:a6fc620aae47a926d932f1e076c5f0e97028e39ae3619ddffb8bdc7570b163d4
WORKDIR /app
COPY --from=build /app .
USER $APP_UID
ENTRYPOINT ["dotnet", "Migrator.dll"]

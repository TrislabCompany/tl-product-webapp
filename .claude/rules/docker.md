---
paths:
  - "src/*/Dockerfile"
  - "docker-compose.yml"
  - ".dockerignore"
---

# Docker

Checked by: review; `ci / ci` builds the three images. How images, containers and volumes are made, reused and
cleaned on a developer's machine. Read before you build an image, start containers or clean up Docker. Several
worktrees and agents share one Docker, so whatever a task leaves behind stays on the disk of everyone who works here.

## Images

- Build the app's images with `docker compose build`, or with `docker build` as the pipeline does. Never pull or pin
  `latest`: every image has a version, and in a Dockerfile or `docker-compose.yml` also a digest.
- Every Dockerfile copies the project files and the props files first, restores, and only then copies the code, so a
  change to the code reuses the restore layer. The NuGet download cache and the pnpm store are BuildKit cache mounts
  (`nuget-http`, `pnpm-store`), so a version bump downloads only what changed. Keep that shape when you add a project,
  a stage or an image: a new project the image references gets its own `COPY` of the `.csproj` before the restore.
- A one-off image (a smoke test, a trial build) is tagged `tl-tmp-<topic>`, or built with
  `docker compose -p tl-tmp-<topic> build` so its images are named `tl-tmp-<topic>-*`. Remove it with `docker rmi` when
  the task ends. Never build a one-off image under the app's own names (`tl-product-webapp-*`): they belong to the copy
  the user runs.

## Containers

- Start the app with its compose project (`docker compose up`, [docs/getting-started.md](../../docs/getting-started.md)),
  never with a plain `docker run`. The compose project has one name for the main clone and every worktree, so one copy
  runs at a time: `docker compose down` the one that runs before you start another.
- Integration tests start their own Postgres with Testcontainers and remove it at the end (Ryuk). Never stop the Ryuk
  container.

## Volumes

- The named volume `tl-product-webapp_postgres` holds the local database. Delete it, drop its database, or run
  `docker compose down -v`, only when the user asks for it.

## Cleaning up

- When a worktree is removed, also remove the `tl-tmp-*` images its tasks built.
- When Docker takes too much disk (`docker system df`), remove only what nothing uses and nothing names:

  ```sh
  docker builder prune -f --filter until=168h   # build cache older than 7 days; the cache mounts go too
  docker image prune -f                         # untagged images only
  docker volume prune -f                        # unused volumes without a name only
  ```

  Never add `--all` to `docker volume prune`, and never run `docker system prune --volumes`: both delete named volumes,
  the local database among them. Removing a tagged image (`docker rmi`) is fine when nothing runs it; it is pulled or
  built again when needed.

# NODE-02 shared deployment worker

The active AIC queue processor is `node02-runtime/queue-processor.js`. It provisions every bot through the same Docker runtime in `node02-runtime/manager-runtime/src/docker-runtime.js`; bot-specific repository, branch, session variable, install/start commands, runtime versions, and additional environment are supplied by the deployment catalogue. The worker keeps one isolated container and encrypted session per deployment. It does not depend on Keith's repository or source conventions.

The runtime catalogue includes KEITH-MD and the other currently deployable bots. `SESSION` and `SESSION_ID` are passed exactly as configured. Node/Bun runtime versions are selected from the bot's compatibility settings and package manifest; package manager, install command, and start command remain bot-specific. Add a bot's runtime values to the catalogue rather than creating another worker.

## Authenticated WhatsApp owner detection

For new deployments, the worker provides a deployment-scoped callback URL and random bearer token to the container. The token is stored encrypted in the worker's deployment record; the website stores only its SHA-256 hash. A successful callback stores the normalized phone number encrypted on that deployment's `bots` record. Repeated callbacks for the same number reuse the existing value, and an explicitly configured `OWNER_NUMBER` takes precedence. The callback never logs the JID, number, token, session, or encryption key.

`lib/owner-number-adapter.cjs` is copied into each newly built container as `.scanty-host-owner-adapter.cjs`. A bot must call the adapter from its own connection lifecycle because only that process can see its authenticated socket. For Baileys-compatible socket events:

```js
const {
  attachOwnerNumberDetection,
} = require("./.scanty-host-owner-adapter.cjs");

attachOwnerNumberDetection(sock, {
  onOwnerNumber(number) {
    // Update the bot's mutable owner configuration here.
    config.ownerNumber = number;
  },
});
```

Attach after creating the socket. The adapter waits for `connection.update` with `connection === "open"`, reads `sock.user.id`, strips the JID suffix/device, and ignores non-phone identities such as LIDs. Detection failures are non-fatal and can be retried after reconnect. The callback updates `process.env.OWNER_NUMBER` only as a convenience; bots whose owner value was loaded into a constant must update their live owner config in `onOwnerNumber`, and owner-command authorization must read that live config. Existing bots without this small adapter call retain their manual owner configuration; the host cannot safely detect identity by inspecting a session string or by changing a running container's environment.

The adapter contract is Baileys-independent: custom socket implementations can call `detectOwnerNumber(sock, { onOwnerNumber })` after authentication. No existing bot repository is patched by this host repository, so the integrations that need this call remain bot-side compatibility work.

## Legacy Keith template helper

`shared-keith-template.mjs` is a separate, opt-in component for the Keith source repository. It is not the active universal deployment worker and must not be used to route other bots.

## Keith facts verified from source

These source facts were verified against [Keith commit `cd72d74f5a46779806ed34174926f61f5bba771`](https://github.com/g819480-ai/Keith/tree/cd72d74f5a46779806ed34174926f61f5bba771). That revision uses `SESSION` (not `SESSION_ID`), validates a 6–32 character alphanumeric session code, reads the per-bot SQLite database from `./database.db` by default, uses `BOT_SESSION_NAME`, and reads its shared read-only session lookup connection from `KEITH_SESSION_DATABASE_URL`. Its Dockerfile uses `node:24-bookworm`, runs `npm install`, and starts `pm2-runtime start index.js`. The template manager preserves that Dockerfile/start process and refuses an update if the source no longer declares the expected `SESSION` config, Node Docker base, or package start script.

## Files and responsibilities

- `shared-keith-template.mjs` clones/fetches the Keith Git repository into a shared bare mirror, exports immutable per-commit source snapshots, builds one Docker image per commit, and atomically points *new* deployments at the selected version.
- The worker must call `manager.deploy()` only after decrypting a valid queued job. The helper passes the session to Docker's create API body rather than putting it on a shell command line, does not print it, and does not save it in template/deployment metadata.
- Each customer gets a different container, bridge network, private host directory, SQLite file mounted at `/app/database.db`, and session directory mounted at `/app/session`. All customer containers use the same pinned image for a given Keith commit. The shared template and Docker image never receive the per-customer `SESSION` value.
- `shared-keith-template.test.mjs` tests concurrent version preparation, source/image reuse, session rejection, isolation, version pinning, and cleanup safety.

## NODE-02 installation/integration

Run on NODE-02 only, with the existing worker's normal Node runtime, Git, tar, Docker CLI, access to `/var/run/docker.sock`, and enough disk for the configured build threshold. Use a worker service account with only the permissions already approved for the Docker worker. Protect its environment file and directories; do not put customer session values there.

Set or review these locations before using the component:

```text
SCANTY_KEITH_TEMPLATE_ROOT=/opt/scanty-host/templates/keith
SCANTY_CUSTOMER_DATA_ROOT=/var/lib/scanty-host/customers
SCANTY_KEITH_STATE_ROOT=/var/lib/scanty-host/template-state/keith
DOCKER_SOCKET_PATH=/var/run/docker.sock
SCANTY_KEITH_MIN_BUILD_FREE_BYTES=3221225472
SCANTY_KEITH_MIN_DEPLOY_FREE_BYTES=536870912
KEITH_SESSION_DATABASE_URL=<worker-managed read-only session lookup URL, if required>
```

The session lookup URL is a worker-side credential and must be stored in the VPS secret/environment mechanism, never in this repository, a Dockerfile, an image, or deployment metadata. Do not send it in logs. It is injected at container creation; the individual session code remains customer-specific.

After installing the code on NODE-02, prepare the first approved version explicitly:

```sh
node worker/shared-keith-template.mjs update main
node worker/shared-keith-template.mjs status
```

The update command records the Git commit and image tag and emits actual free-disk samples and Docker image size. It does not touch existing customer containers. Review its output and measure the VPS baseline before and after separately; do not infer or advertise disk savings solely from these measurements.

In the existing worker's KEITH-MD job handler, map the **decrypted** payload to the helper without logging it:

```js
const result = await keithTemplateManager.deploy({
  deploymentId: payload.deploymentId,
  sessionValue: payload.sessionId,
  sessionEnvVar: payload.sessionEnvVar || payload.botConfig?.sessionEnvVar || "SESSION",
  extraEnv: payload.botConfig?.extraEnv || {},
  healthCheck: existingKeithHealthProbe,
});
```

Keep the existing lease renewal/heartbeat while work is in progress. The helper returns `status: "starting"` and `healthVerified: false` unless the existing Keith-specific health probe succeeds (or Docker itself has an explicit `HEALTHCHECK`). Do not report `running`/`ready` to the job report endpoint until that health result is true. A running container alone is not proof of successful WhatsApp authentication. The inspected upstream image has no Docker `HEALTHCHECK`, so an operator must wire the existing worker's verified runtime/authentication signal; this helper intentionally will not invent one.

Integrate restart/stop/delete with the existing worker's command handler and labels. Deletion or cleanup must preserve/retire customer records according to the existing expiry policy; this component does not remove customer directories, SQLite databases, sessions, containers, or Docker volumes as part of image cleanup.

## Controlled source updates and cleanup

When an update is approved, explicitly run `update <branch>` again. A new commit creates a new immutable template directory and commit-tagged image; only the pointer for future deployment jobs changes. Each created customer record and container label retain the commit used at creation. Retries reuse that commit rather than silently upgrading a running customer. No running container is recreated by template update.

`cleanup-images` removes only manager-labelled images that are not current and are not referenced by any container (including stopped containers) or customer `deployment.json` record. It removes only version snapshot directories that have no current, pending-deployment, or container reference. If any deployment record cannot be parsed or does not identify a valid pinned commit, cleanup skips all artifact removals. It never runs `docker system prune`, removes customer data, or deletes a container. Do not remove a customer's persistent directory as part of image cleanup.

Measure real VPS storage before and after with the same commands and include Docker's shared-layer report, for example:

```sh
df -B1 /opt/scanty-host /var/lib/docker
sudo docker system df -v
```

Record date, active container count, image count, image tag/commit, and both outputs. A Docker image's reported virtual size is not equivalent to bytes saved because layers can be shared. Do not claim savings until this before/after measurement is available.

## Test on a non-production machine first

```sh
npm run test:keith-template
```

The tests use a local Git fixture and mocked Docker operations; they do not build a real image, contact WhatsApp, or measure NODE-02. Production rollout and concurrent real-customer tests must be performed by the VPS operator on NODE-02 after integrating the component with the current worker and routing/health implementation. Do not run destructive Docker pruning on production.

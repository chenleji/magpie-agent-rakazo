// The package's Bun main: applies the models magpie writes into Rakazo's .env
// to the running stack. Compose reads .env only when it creates a container, so
// when a model key in .env differs from what the running api/worker hold, this
// recreates them with `docker compose up -d --no-deps <services>`.
//
// Options (magpie plugin options magpie-agent-rakazo '<json>'): autoApply,
// dir, composeFile, envFile, services, debounceMs, docker (path to the CLI).
import { execFile } from "node:child_process"
import { existsSync, readFileSync, watch } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

// Every key the rakazo agents write; the stack's other settings are not ours to apply.
const MODEL_KEYS = [
  "PI_DEFAULT_PROVIDER",
  "PI_DEFAULT_MODEL",
  "PI_DEFAULT_CREDENTIALS",
  "RAKAZO_LOCAL_MODELS",
  "RAKAZO_LOCAL_MODELS_URL",
  "RAKAZO_LOCAL_MODELS_API_KEY",
  "RAKAZO_LOCAL_VISION_MODELS",
  "RAKAZO_LOCAL_REASONING_MODELS",
  "RAKAZO_LOCAL_CONTEXT_WINDOW",
  "RAKAZO_LOCAL_MAX_TOKENS",
  "RAKAZO_AUTO_REVIEW_PROVIDER",
  "RAKAZO_AUTO_REVIEW_MODEL",
  "TEAM_CHAT_JUDGE_PROVIDER",
  "TEAM_CHAT_JUDGE_MODEL",
]

const DEFAULTS = {
  autoApply: true,
  dir: "~/rakazo",
  composeFile: "docker-compose.images.yml",
  envFile: ".env",
  services: ["api", "worker"],
  debounceMs: 3000,
}

const DOCKER_CANDIDATES = [
  "/usr/local/bin/docker",
  "/opt/homebrew/bin/docker",
  join(homedir(), ".docker/bin/docker"),
  "/Applications/Docker.app/Contents/Resources/bin/docker",
]

const log = (...args) => console.log("[rakazo]", ...args)

const expandHome = (p) => (p === "~" || p.startsWith("~/") ? join(homedir(), p.slice(1)) : p)

// Compose's .env syntax as far as these keys use it: KEY=value, optional
// `export `, single or double quotes, and ` #` comments after unquoted values.
function parseEnv(text) {
  const out = new Map()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim().replace(/^export\s+/, "")
    if (!line || line.startsWith("#")) continue
    const eq = line.indexOf("=")
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let value = line.slice(eq + 1).trim()
    const q = value[0]
    if ((q === '"' || q === "'") && value.indexOf(q, 1) > 0) {
      value = value.slice(1, value.indexOf(q, 1))
      if (q === '"') value = value.replace(/\\n/g, "\n").replace(/\\(["\\])/g, "$1")
    } else {
      value = value.replace(/\s+#.*$/, "")
    }
    out.set(key, value)
  }
  return out
}

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { cwd, timeout: 180_000, maxBuffer: 8 << 20, env: process.env }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${[cmd, ...args].join(" ")}: ${(stderr || err.message).trim()}`))
      else resolve(stdout)
    })
  })
}

export async function RakazoAgentPlugin(_input, options) {
  const o = { ...DEFAULTS, ...(options ?? {}) }
  if (!o.autoApply) {
    log("autoApply is off: recreate api/worker yourself after a model change")
    return {}
  }
  const dir = expandHome(o.dir)
  const envPath = join(dir, o.envFile)
  if (!existsSync(envPath)) {
    log(`no ${envPath}: nothing to apply`)
    return {}
  }
  const docker = o.docker ? expandHome(o.docker) : DOCKER_CANDIDATES.find((p) => existsSync(p)) ?? "docker"
  // An app started from the Dock has a bare PATH; compose's credential helpers sit beside the CLI.
  if (docker.includes("/")) process.env.PATH = `${dirname(docker)}:${process.env.PATH ?? "/usr/bin:/bin"}`
  const compose = ["compose", "-f", o.composeFile, "--env-file", o.envFile]

  async function runningEnv(service) {
    const id = (await run(docker, [...compose, "ps", "-q", service], dir)).trim().split("\n")[0]
    if (!id) return null // stopped on purpose: starting it is not ours to decide
    const env = JSON.parse(await run(docker, ["inspect", "--format", "{{json .Config.Env}}", id], dir)) ?? []
    return new Map(env.map((kv) => [kv.slice(0, kv.indexOf("=")), kv.slice(kv.indexOf("=") + 1)]))
  }

  async function apply() {
    const want = parseEnv(readFileSync(envPath, "utf8"))
    const stale = []
    for (const service of o.services) {
      const have = await runningEnv(service)
      if (!have) continue
      const changed = MODEL_KEYS.filter((k) => (have.get(k) ?? "") !== (want.get(k) ?? ""))
      if (changed.length) stale.push(service), log(`${service}: ${changed.join(", ")} changed`)
    }
    if (!stale.length) return
    log(`recreating ${stale.join(", ")}`)
    await run(docker, [...compose, "up", "-d", "--no-deps", ...stale], dir)
    log(`${stale.join(", ")} now on ${want.get("PI_DEFAULT_MODEL") ?? "(no default model)"}`)
  }

  // One apply at a time; a change during one runs another after it.
  let timer = null
  let running = false
  let again = false
  async function drain() {
    if (running) return void (again = true)
    running = true
    try {
      do {
        again = false
        await apply().catch((e) => log(`apply failed: ${e.message}`))
      } while (again)
    } finally {
      running = false
    }
  }
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(drain, o.debounceMs)
  }

  // Watch the folder: magpie may replace the file rather than write into it.
  watch(dir, (_event, name) => {
    if (!name || name === o.envFile) schedule()
  })
  schedule() // a change made while magpie was closed
  log(`watching ${envPath} for ${o.services.join(", ")}`)
  return {}
}

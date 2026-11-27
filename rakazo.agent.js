// Rakazo (self-hosted, Docker Compose) as a magpie agent.
//
// Rakazo's api and worker containers read their models from the stack's .env:
// the deployment default is PI_DEFAULT_PROVIDER/PI_DEFAULT_MODEL, and the
// "local" provider is any OpenAI-compatible server named by
// RAKAZO_LOCAL_MODELS_URL, serving the ids in RAKAZO_LOCAL_MODELS. magpie's
// gateway is that server: the row's model becomes Rakazo's default, and every
// model magpie offers Rakazo is listed so bots can pick any of them in Rakazo.
//
// Runs in moejs: no Node APIs, no imports. Applying the .env to the running
// containers is index.mjs's job (the package's Bun main).
const home = "~/rakazo"

export const agent = {
  id: "rakazo",
  name: "Rakazo",
  dir: home, // the stack's folder says Rakazo is installed
  config: `${home}/.env`,
  format: "env",
  model: "PI_DEFAULT_MODEL",
  notice:
    "Rakazo 的 api/worker 容器重建后才读到新的 .env：插件 autoApply 开着时会自动执行 docker compose up -d --no-deps api worker。",
}

// The containers reach the host through host.docker.internal; Rakazo's local
// provider takes RAKAZO_LOCAL_MODELS_URL as is, without a loopback rewrite.
function fromContainers(url) {
  return url.replace(/^(https?:\/\/)(127\.0\.0\.1|localhost|\[::1\]|0\.0\.0\.0)([:/].*)?$/i, "$1host.docker.internal$3")
}

function ids(list, keep) {
  return list.filter(keep).map((m) => m.id).join(",")
}

export function connect({ gateway, model, models }) {
  if (!gateway?.v1 || !gateway?.key) throw new Error("magpie gave no gateway address or key")
  const list = [...(models ?? [])]
  if (model?.id && !list.some((m) => m.id === model.id)) list.push(model) // the default is always served
  const keys = {
    PI_DEFAULT_PROVIDER: "local",
    // Rakazo runs the local default only with host credentials declared; the key is the one below.
    PI_DEFAULT_CREDENTIALS: "host",
    RAKAZO_LOCAL_MODELS_URL: fromContainers(gateway.v1),
    RAKAZO_LOCAL_MODELS_API_KEY: gateway.key,
    RAKAZO_LOCAL_MODELS: ids(list, () => true),
    RAKAZO_LOCAL_VISION_MODELS: ids(list, (m) => m.images === true),
    RAKAZO_LOCAL_REASONING_MODELS: ids(list, (m) => Array.isArray(m.efforts) && m.efforts.length > 0),
  }
  // Rakazo has one window and one output cap for all local models: the default model's.
  if (model?.context > 0) keys.RAKAZO_LOCAL_CONTEXT_WINDOW = String(model.context)
  if (model?.output > 0) keys.RAKAZO_LOCAL_MAX_TOKENS = String(model.output)
  return keys
}

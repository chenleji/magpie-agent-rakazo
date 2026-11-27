// Rakazo's Auto Review checker as its own magpie agent row.
// Rakazo reads RAKAZO_AUTO_REVIEW_PROVIDER + RAKAZO_AUTO_REVIEW_MODEL from the
// stack's .env; with provider "local" the model must be one of
// RAKAZO_LOCAL_MODELS, which the "rakazo" agent writes: keep that one connected.
export const agent = {
  id: "rakazo-review",
  name: "Rakazo · Auto Review",
  dir: "~/rakazo",
  config: "~/rakazo/.env",
  format: "env",
  model: "RAKAZO_AUTO_REVIEW_MODEL",
  notice: "需要 Rakazo 主 agent 也接在 magpie 上（模型须在 RAKAZO_LOCAL_MODELS 中）；api/worker 重建后生效。",
}

export function connect() {
  return { RAKAZO_AUTO_REVIEW_PROVIDER: "local" }
}

// Rakazo's team chat judge (decides whether a bot answers in Slack/Teams/Lark
// group chats) as its own magpie agent row. Rakazo reads
// TEAM_CHAT_JUDGE_PROVIDER + TEAM_CHAT_JUDGE_MODEL from the stack's .env; with
// provider "local" the model must be one of RAKAZO_LOCAL_MODELS, which the
// "rakazo" agent writes: keep that one connected.
export const agent = {
  id: "rakazo-judge",
  name: "Rakazo · Team Chat Judge",
  dir: "~/rakazo",
  config: "~/rakazo/.env",
  format: "env",
  model: "TEAM_CHAT_JUDGE_MODEL",
  notice: "需要 Rakazo 主 agent 也接在 magpie 上（模型须在 RAKAZO_LOCAL_MODELS 中）；api/worker 重建后生效。",
}

export function connect() {
  return { TEAM_CHAT_JUDGE_PROVIDER: "local" }
}

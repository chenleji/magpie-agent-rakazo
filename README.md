# magpie-agent-rakazo

把自托管的 Rakazo（`~/rakazo`，Docker Compose）接到 magpie：在 magpie 的 Agents 页面或 CLI 里选模型，写进 Rakazo 的 `.env`，再自动重建 api/worker 让新配置生效。

## 组成

| 文件 | magpie 里的 agent | 写入 `.env` 的键 |
| --- | --- | --- |
| `rakazo.agent.js` | `rakazo`（Rakazo） | `PI_DEFAULT_MODEL`（选中的模型）、`PI_DEFAULT_PROVIDER=local`、`PI_DEFAULT_CREDENTIALS=host`、`RAKAZO_LOCAL_MODELS_URL`（gateway，loopback 改成 `host.docker.internal`）、`RAKAZO_LOCAL_MODELS_API_KEY`（magpie 发给 Rakazo 的 key）、`RAKAZO_LOCAL_MODELS`（magpie 给 Rakazo 的全部模型）、`RAKAZO_LOCAL_VISION_MODELS` / `RAKAZO_LOCAL_REASONING_MODELS`（按 magpie 的 images / efforts 推出）、`RAKAZO_LOCAL_CONTEXT_WINDOW` / `RAKAZO_LOCAL_MAX_TOKENS`（取默认模型的值） |
| `roles/rakazo-review.agent.js` | `rakazo-review`（Auto Review） | `RAKAZO_AUTO_REVIEW_MODEL`、`RAKAZO_AUTO_REVIEW_PROVIDER=local` |
| `roles/rakazo-judge.agent.js` | `rakazo-judge`（Team Chat Judge） | `TEAM_CHAT_JUDGE_MODEL`、`TEAM_CHAT_JUDGE_PROVIDER=local` |
| `index.mjs` | 包的 Bun main | 监听 `.env`；模型相关键和运行中容器不一致时执行 `docker compose -f docker-compose.images.yml --env-file .env up -d --no-deps api worker` |

两个角色 agent 用的是 Rakazo 的 `local` provider，所以它们的模型必须在 `RAKAZO_LOCAL_MODELS` 里，也就是要求 `rakazo` 主 agent 同时接在 magpie 上。

## 安装

```sh
magpie plugin add ~/Project/magpie-agent-rakazo
magpie plugin add ~/Project/magpie-agent-rakazo/roles/rakazo-review.agent.js   # 可选
magpie plugin add ~/Project/magpie-agent-rakazo/roles/rakazo-judge.agent.js    # 可选
```

## 使用

```sh
magpie models rakazo                          # Rakazo 能选的模型
magpie rakazo huiz-ds/deepseek-v4-flash       # 默认对话模型（同时刷新本地模型清单）
magpie rakazo-review huiz-ds/deepseek-v4-pro  # Auto Review 模型
magpie rakazo-judge deepseek/deepseek-flash   # 团队聊天裁判模型
magpie rakazo default                         # 断开，.env 恢复成接入前的样子
```

在 Rakazo 里给某个 bot 单独选模型时，`Local (Ollama / LM Studio)` 下列出的就是 magpie 的全部模型。magpie 的模型列表有变化时会再调一次 `connect`，清单跟着更新。

## 选项

```sh
magpie plugin options magpie-agent-rakazo '{"autoApply": false}'
```

| 键 | 默认值 | 含义 |
| --- | --- | --- |
| `autoApply` | `true` | 是否自动重建容器；关掉后需要自己执行 `docker compose ... up -d api worker` |
| `dir` | `~/rakazo` | 栈目录（agent 文件里的 `~/rakazo` 是写死的，换目录时两边都要改） |
| `composeFile` | `docker-compose.images.yml` | compose 文件 |
| `envFile` | `.env` | env 文件 |
| `services` | `["api","worker"]` | 需要重建的服务 |
| `debounceMs` | `3000` | 连续修改合并成一次重建 |
| `docker` | 自动查找 | docker CLI 路径 |

## 限制

- 重建 api/worker 会打断正在运行的 bot 回合（约 15 秒）。
- Rakazo 对所有本地模型只用一个上下文窗口和一个输出上限，这里取默认模型的值。
- 媒体生成（fal）和 Fish TTS/ASR 只支持各自厂商，不走 OpenAI 兼容接口，本插件不处理。
- 插件启动时如果发现 `.env` 和运行中的容器不一致（比如之前手动改过 `.env` 但没重启），也会重建一次。
# magpie-agent-rakazo

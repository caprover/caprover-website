---
id: docker-compose
title: Docker Compose（实验性功能）
slug: /deployments/other/docker-compose
---

- **实验性功能：**CapRover 的 dashboard 可以导入部分 Docker Compose 配置，并创建由 CapRover 管理的应用。
- 打开 **Apps → Docker Compose**，粘贴 YAML，检查生成的应用后再部署。
- 部署后，逐一确认应用的 HTTP 端口、环境变量、持久化数据和对外开放的端口。

- 当前解析器支持 `image`、`environment`、`ports`、`volumes`、`depends_on`、`hostname`、`cap_add`、`command` 和 `entrypoint`（自 CapRover 1.17.0 起）。
- 其他 Compose 字段会被忽略。
- 尤其需要注意：`build`、自定义 `networks`、`secrets`、`configs`、`deploy`、`restart`、`container_name` 等字段的行为不能直接按 `docker compose` 推断。

命名卷由生成的 CapRover 应用管理。如果需要 CapRover 暂不支持的 Compose 功能，可以单独运行 Compose，并仅在必要时将相关服务显式连接到 CapRover 的外部网络 `captain-overlay-network`。CapRover 不负责管理这些外部服务的应用生命周期或备份。详情见[支持矩阵](docker-compose.md)。

<span id="source-reference-docker-compose"></span>

## Docker Compose 支持矩阵

CapRover 的 One-Click 模板支持 Docker Compose 服务配置的一个**子集**，不能完全替代 `docker compose up`。具体支持项由[数据模型](https://github.com/caprover/caprover/blob/master/src/models/IOneClickAppModels.ts)定义：

| 服务配置项 | 支持的内容 |
| --- | --- |
| `image`、`hostname`、`cap_add` | 镜像及部分容器参数。 |
| `command`、`entrypoint` | 覆盖容器启动配置，具体行为取决于版本，详见下文。 |
| `volumes` | 支持 `source:target` 字符串或包含 `type`（`volume` 或 `bind`）、`source` 和 `target` 的对象。短格式的 `:ro` 后缀会被忽略，长格式的 `read_only: true` 会被拒绝。 |
| `ports` | 支持 `HOST:CONTAINER`, `HOST:CONTAINER/tcp`, `HOST:CONTAINER/udp` 字符串或包含 `published`、`target`、可选 `protocol`（`tcp` 或 `udp`）及可选 `mode`（`ingress` 或 `host`）的对象。省略协议时，CapRover 会同时发布 TCP 和 UDP 端口。 |
| `environment` | 支持标量值映射或 `KEY=value` 字符串列表。没有值的键和 null 值会被忽略。 |
| `depends_on` | 用于确定 One-Click 部署顺序的服务名数组。 |
| `caproverExtra` | CapRover 扩展配置，包括 `dockerfileLines`、`containerHttpPort`、`notExposeAsWebApp` 和 `websocketSupport`。 |

自 CapRover 1.17.0 起，直接导入的 Compose 配置和使用 `captainVersion: 5` 的 One-Click 模板采用 Docker Compose 标准启动语义：

- `command` 覆盖镜像默认的 `CMD`。
- `entrypoint` 覆盖镜像的 `ENTRYPOINT`。
- 两者均支持字符串或字符串列表。字符串会根据引号和转义规则拆分为参数；列表则保留各参数的边界。
- 省略字段或使用 `null` 时继承镜像默认值，但当 `entrypoint` 非 null 且 `command` 被省略或为 `null` 时，镜像默认的 `CMD` 不会被继承。

Compose 字符串不会隐式调用 shell。若要使用 `&&` 等 shell 运算符，请显式指定 shell：

```yaml
services:
  worker:
    image: alpine:3.22
    entrypoint: ["/bin/sh", "-c"]
    command: ["echo ready && exec sleep 3600"]
```

Docker Swarm 限制了使用 `[]` 或 `''` 清除镜像默认值的方式：

- 空的 `entrypoint` 必须搭配非空的 `command`。
- 空的 `command` 必须搭配非空的 `entrypoint`。
- 不能同时清空两个字段。CapRover 会在创建应用之前拒绝不支持的组合。

使用 `captainVersion: 4` 或更早版本的 One-Click 模板保留原有行为：`command` 覆盖镜像的入口点，而 `entrypoint` 会被忽略。已部署的应用保留现有配置。

- 部署逻辑根据这些配置创建 CapRover 应用，并将部分额外的 Compose 选项转换为 Docker service override。
- 如需确认具体行为，请查看 [OneClickAppDeploymentHelper.ts](https://github.com/caprover/caprover/blob/master/src/user/oneclick/OneClickAppDeploymentHelper.ts)，并先在测试环境验证模板。
- 模型中未定义的 Compose 字段不保证受支持。

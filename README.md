# ClashRulesOverride

面向 **OpenWrt OpenClash（v0.47.081+，支持 `[YAML]` 覆写模块）+ Mihomo 内核** 的 Google 全服务分流覆写配置。

## 核心特性

* **全量覆盖**：使用官方 [`MetaCubeX/meta-rules-dat`](https://github.com/MetaCubeX/meta-rules-dat)（`meta` 分支）的 `geosite/google.mrs`（已完整涵盖 Google、YouTube、Gemini、DeepMind、`google-cn`）+ `asn/AS15169.mrs`（纯 Google 核心 ASN，不误伤托管在 GCP 上的 Claude IP）+ 本仓库自定义补漏规则。
* **每日自动更新，0 重启、0 断网**：所有规则均通过 Mihomo 原生 `rule-providers`（`interval: 86400`）在后台静默拉取并内存热重载，无需重启 OpenClash。
* **易于长期维护**：以后发现漏网的 Google 域名，只需编辑 [`rules/google-custom.yaml`](rules/google-custom.yaml) 并推送到 GitHub，路由器会自动热更新（也可在控制面板点击“刷新规则集”立即生效）。
* **干净接管原订阅**：将原订阅中的 `🤖 Gemini` 策略组直接覆写为 `Google` 组，自动清理旧引用规则，并将 Google 分流置顶，压制原订阅误分到直连的谷歌域名。

## 目录结构

```text
.
├── overwrite/
│   └── google-override.yaml   # OpenClash 覆写模块（[General] + [YAML]）
├── rules/
│   └── google-custom.yaml     # 自定义 Google 补漏规则（Mihomo classical YAML）
└── .gitignore                 # 忽略本地敏感订阅文件，防止节点信息泄漏
```

## OpenClash 使用步骤

1. 打开 OpenWrt 后台 → **服务 → OpenClash → 覆写设置 → 覆写模块**（或 **插件设置 → 覆写模块**，视版本菜单位置）。
2. 新建一个覆写模块（或通过 URL 订阅本仓库的 `overwrite/google-override.yaml` Raw 链接），填入 [`overwrite/google-override.yaml`](overwrite/google-override.yaml) 的内容并启用。
3. 保存并应用配置（仅首次启用需要重启一次 OpenClash）。
4. 验证生效：
   * 打开 MetaCubeXD / Yacd 面板，确认 `🤖 Gemini` 组已变为 **`Google`** 组，且只包含真实节点（无到期/重置假节点）；
   * 在面板「规则」页确认 `google-domain`、`google-ip`、`google-custom` 三个规则集加载正常；
   * 在 `Google` 组选择你希望固定用于 Google 服务的节点即可。

## 日常维护

* **上游规则**：官方每日 06:30（UTC+8）自动构建，OpenClash 每 24 小时后台热更新，无需任何操作。
* **新增自定义域名**：编辑 `rules/google-custom.yaml` → `git push` → 等待自动热更新，或在控制面板点击刷新 `google-custom` 规则集（全程不断网）。

## 注意事项

* 如果路由器开启了 **绕过大陆 IP**，建议在「绕过大陆 IP 排除列表」中加入 `google.cn`、`googleapis.cn`，并保持 **Fake-IP 模式**，避免国内可达的谷歌镜像域名绕过规则引擎。
* 如果路由器拉取 `raw.githubusercontent.com` 较慢，可将覆写模块中的 URL 替换为 `https://cdn.jsdelivr.net/gh/...` 或在各 `rule-provider` 下添加 `proxy: "🚀 节点选择"`。

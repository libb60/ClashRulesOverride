# ClashRulesOverride

面向 **OpenWrt OpenClash（v0.47.081+，支持 `[YAML]` + `[Overwrite]` 覆写模块）+ Mihomo 内核** 的统一策略与 DNS 覆写配置。

## 核心特性

* **Google 全服务统一分流**：新建专属 **`Google`** 策略组（仅自动拉取真实代理节点，**不含 `DIRECT`、不挂 `🚀 节点选择`**，避免间接切到直连或选到假节点；无论机场订阅是否已删除 `🤖 Gemini` 组均兼容），接入：
  * 官方 [`MetaCubeX/meta-rules-dat`](https://github.com/MetaCubeX/meta-rules-dat)（`meta` 分支）`geosite/google.mrs`（完整涵盖 Google、YouTube、Gemini、DeepMind、`google-cn`）
  * 官方 `asn/AS15169.mrs`（Google 核心 ASN，远窄于 `geoip/google`，与 Claude 当前两个专用网段零重叠；注：与 Google Cloud 官方网段仍有部分重叠，少数纯 IP 云客户连接也可能命中）
  * 本仓库自定义补漏规则 [`rules/google-custom.yaml`](rules/google-custom.yaml)（含官方未收录的 Google 周边域名、8 个已核实的 Google Workspace `.new` 快捷入口、`recaptcha.net` 子域名补全及 `DOMAIN-KEYWORD,google` 宽匹配兜底）
* **规则每日热更新，0 重启、0 断网**：三个远端规则集均通过 Mihomo 原生 `rule-providers`（`interval: 86400`）后台静默热重载；`[General]` 设置 `RESTART = false`。
* **统一策略与 DNS 分流**（合并自原 `openclash-policy-and-dns.conf`）：
  * 增强 `🐟 漏网之鱼` 策略组（`include-all: true`、剔除假节点，并自动清理机场改名后失效的组引用）
  * Google 域名 DNS 走 `https://cloudflare-dns.com/dns-query#Google`
  * Claude 域名 DNS 走 `https://cloudflare-dns.com/dns-query#🤖 Claude`
  * 未命中显式规则 / 非 `google-custom` / 非 `google-domain` / 非 `GEOSITE,private|cn` 的兜底域名 DNS 走 `tls://1.1.1.1:853#🐟 漏网之鱼&disable-reuse=true`
  * 纯 IP 直连规则自动追加 `NOT,((DOMAIN-REGEX,.+))` 限制并在 `MATCH` 前插入 `GEOSITE,private,DIRECT` 与 `GEOSITE,cn,🎯 全球直连`

## 目录结构

```text
.
├── overwrite/
│   └── openclash-policy-and-dns.conf  # 合并后的统一 OpenClash 覆写模块（[General] + [YAML] + [Overwrite]）
├── rules/
│   └── google-custom.yaml             # 自定义 Google 补漏规则（Mihomo classical YAML）
└── .gitignore                         # 忽略本地敏感机场订阅文件，防止节点信息泄漏
```

## OpenClash 使用步骤

1. 打开 OpenWrt 后台 → **服务 → OpenClash → 覆写模块**。
2. 替换或新建覆写模块，使用本仓库的合并覆写模块：
   * **远程订阅 Raw 链接**：`https://raw.githubusercontent.com/libb60/ClashRulesOverride/main/overwrite/openclash-policy-and-dns.conf`
   * 或直接复制 [`overwrite/openclash-policy-and-dns.conf`](overwrite/openclash-policy-and-dns.conf) 全文粘入本地模块。
3. 启用该覆写模块（**停用旧的单独覆写模块，避免重复执行**），保存并应用配置。
4. 打开控制面板核对：
   * 策略组列表中出现 **`Google`** 组（且仅包含真实代理节点，无 `DIRECT`、无到期/重置假节点、无旧 `🤖 Gemini` 组）；
   * 规则集页面可见 `google-domain`、`google-ip`、`google-custom`、`local-claude-dns-domains`、`local-fallback-dns-excluded`、`local-fallback-dns-domains` 全部正常加载；
   * 在 **`Google`** 组里选定你想固定使用的节点即可。

## 日常维护与已知取舍

* **上游 Google 规则**：官方每日 06:30（UTC+8）自动构建，OpenClash 每 24 小时后台热更新，无需操作。
* **热更新边界**：
  * 修改 [`rules/google-custom.yaml`](rules/google-custom.yaml) 并 `git push` → **无需登录路由器、无需重启 OpenClash**，内核自动热更新（急用可在面板点击刷新 `google-custom`）；
  * 修改 [`overwrite/openclash-policy-and-dns.conf`](overwrite/openclash-policy-and-dns.conf) 中的策略组或 DNS 结构 → 由于模块设置了 `RESTART = false`，需在 OpenClash 手动重新应用并重启一次生效。
* **已知取舍**：
  * `DOMAIN-KEYWORD,google` 会命中任意位置含 `google` 的第三方域名（如 `google-login.example.org`）；若不需要宽匹配，注释掉 [`rules/google-custom.yaml`](rules/google-custom.yaml) 中该行即可热生效。
  * `asn/AS15169.mrs` 与 Google Cloud 官方网段存在部分重叠，极少数指向对应 GCP 网段的**纯 IP 连接**（无域名）也会进入 `Google` 组；常规带域名的网站与当前订阅里的 Claude IPv4/IPv6 网段均不受影响。

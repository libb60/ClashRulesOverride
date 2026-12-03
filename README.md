# ClashRulesOverride

面向 **OpenWrt OpenClash（v0.47.081+）** 与 **Windows 桌面端 Clash Party（v2.x / Mihomo v1.19+）** 的统一 Google 全服务分流、自定义直连、策略与 DNS 覆写配置。双端共享 [`rules/google-custom.yaml`](rules/google-custom.yaml) 与 [`rules/direct-custom.yaml`](rules/direct-custom.yaml)，日常改规则一次提交、双端免重启热更新。

## 核心特性

* **自定义直连置顶**：
  * 双端通用：`GEOSITE,onedrive,DIRECT` + 本仓库热更新规则集 [`rules/direct-custom.yaml`](rules/direct-custom.yaml)（含 Bing 直连，自动压制机场原订阅的代理规则，并自动排除出 `🐟 漏网之鱼` DNS）
  * Windows Clash Party 专属：自动开启 `find-process-mode: strict`，置顶微软“手机连接”（`PhoneExperienceHost.exe` / `CrossDeviceService.exe` / `YourPhone.exe`）与 `OneDrive.exe` 进程直连（路由器 OpenClash 保持不开启进程扫描，避免无意义 CPU 开销）
* **Google 全服务统一分流**：新建专属 **`Google`** 策略组（仅自动拉取真实代理节点，**不含 `DIRECT`、不挂 `🚀 节点选择`**，避免间接切到直连或选到假节点；无论机场订阅是否已删除 `🤖 Gemini` 组均兼容），接入：
  * 官方 [`MetaCubeX/meta-rules-dat`](https://github.com/MetaCubeX/meta-rules-dat)（`meta` 分支）`geosite/google.mrs`（完整涵盖 Google、YouTube、Gemini、DeepMind、`google-cn`）
  * 官方 `asn/AS15169.mrs`（Google 核心 ASN，远窄于 `geoip/google`，与 Claude 当前两个专用网段零重叠；注：与 Google Cloud 官方网段仍有部分重叠，少数纯 IP 云客户连接也可能命中）
  * 本仓库自定义补漏规则 [`rules/google-custom.yaml`](rules/google-custom.yaml)（含官方未收录的 Google 周边域名、8 个已核实的 Google Workspace `.new` 快捷入口、`recaptcha.net` 子域名补全及 `DOMAIN-KEYWORD,google` 宽匹配兜底）
* **双端共享、每日热更新，0 重启、0 断网**：4 个远端规则集均通过 Mihomo 原生 `rule-providers`（`interval: 86400`）后台静默热重载；修改 `rules/` 下文件并推送后，路由器与电脑双端自动同步热更新。
* **统一策略与 DNS 分流**：
  * 增强 `🐟 漏网之鱼` 策略组（`include-all: true`、剔除假节点，并自动清理机场改名后失效的组引用）
  * Google 域名 DNS 走 `https://cloudflare-dns.com/dns-query#Google`
  * Claude 域名 DNS 走 `https://cloudflare-dns.com/dns-query#🤖 Claude`
  * 未命中显式规则 / 非 `direct-custom` / 非 `google-custom` / 非 `google-domain` / 非 `GEOSITE,onedrive|private|cn` 的兜底域名 DNS 走 `tls://1.1.1.1:853#🐟 漏网之鱼&disable-reuse=true`
  * 纯 IP 直连规则自动追加 `NOT,((DOMAIN-REGEX,.+))` 限制并在 `MATCH` 前插入 `GEOSITE,private,DIRECT` 与 `GEOSITE,cn,🎯 全球直连`

## 目录结构

```text
.
├── overwrite/
│   ├── openclash-policy-and-dns.conf  # OpenClash 覆写模块（[General] + [YAML] + [Overwrite]）
│   └── clash-party-policy-and-dns.js  # Clash Party JS 覆写脚本（含 Windows 进程直连）
├── rules/
│   ├── google-custom.yaml             # 双端共享的自定义 Google 补漏规则（classical YAML）
│   └── direct-custom.yaml             # 双端共享的自定义直连域名规则（含 Bing 直连，classical YAML）
└── .gitignore                         # 忽略本地敏感机场订阅文件，防止节点信息泄漏
```

## 使用步骤

### 1. OpenWrt · OpenClash（v0.47.081+）

1. 打开 OpenWrt 后台 → **服务 → OpenClash → 覆写模块**。
2. 替换或新建覆写模块：
   * **远程订阅 Raw 链接**：`https://raw.githubusercontent.com/libb60/ClashRulesOverride/main/overwrite/openclash-policy-and-dns.conf`
   * 或直接复制 [`overwrite/openclash-policy-and-dns.conf`](overwrite/openclash-policy-and-dns.conf) 全文粘入本地模块。
3. 启用该覆写模块（**停用旧的单独覆写模块，避免重复执行**），保存并应用配置。

### 2. Windows 桌面端 · Clash Party（v2.x / Mihomo v1.19+）

1. 打开 Clash Party → 左侧 **「覆写」** → 在顶部 **`输入覆写 URL`** 填入下方链接并点击 **`导入`**：
   * **远程脚本 Raw 链接**：`https://raw.githubusercontent.com/libb60/ClashRulesOverride/main/overwrite/clash-party-policy-and-dns.js`
2. **停用或删除旧的「自定义规则」YAML 覆写**（里面的手机连接、OneDrive、Bing 规则已完整合并进主流程）。
3. 开启新导入脚本的 **「全局启用」**（或在对应订阅的「编辑信息」里单独绑定）。
4. **关键设置检查**：
   * 保持左侧 **「DNS 覆写」关闭**（避免客户端自带的 DNS 覆写界面覆盖本脚本注入的 `nameserver-policy`）；
   * 确认左侧 **「外部资源」** 中 `GeoSite` 数据库正常可用（供 `GEOSITE,onedrive` / `private` / `cn` 生效）。

### 3. 生效验证（双端通用）

* 代理组列表中出现 **`Google`** 组（仅含真实代理节点，无 `DIRECT`、无到期/重置假节点、无旧 `🤖 Gemini` 组）；
* 规则/外部资源页面可见 `direct-custom`、`google-domain`、`google-ip`、`google-custom`、`local-claude-dns-domains`、`local-fallback-dns-excluded`、`local-fallback-dns-domains` 共 7 个规则集均加载正常；
* 在 **`Google`** 组中选定你希望固定使用的真实节点即可。

## 日常维护与已知取舍

* **上游 Google 规则**：官方每日 06:30（UTC+8）自动构建，双端内核每 24 小时后台热更新，无需操作。
* **热更新边界**：
  * 修改 [`rules/google-custom.yaml`](rules/google-custom.yaml) 或 [`rules/direct-custom.yaml`](rules/direct-custom.yaml) 并 `git push` → **无需重启 OpenClash 或 Clash Party**，双端自动热更新（急用可在面板/外部资源一键刷新）；
  * 修改 `overwrite/` 下的 `.conf` 或 `.js`（策略组、进程规则或 DNS 结构）→ 需在客户端手动更新覆写并重新应用一次。
* **已知取舍**：
  * `DOMAIN-KEYWORD,google` 会命中任意位置含 `google` 的第三方域名（如 `google-login.example.org`）；若不需要宽匹配，注释掉 [`rules/google-custom.yaml`](rules/google-custom.yaml) 中该行即可双端热生效。
  * `asn/AS15169.mrs` 与 Google Cloud 官方网段存在部分重叠，极少数指向对应 GCP 网段的**纯 IP 连接**（无域名）也会进入 `Google` 组；常规带域名的网站与当前订阅里的 Claude IPv4/IPv6 网段均不受影响。

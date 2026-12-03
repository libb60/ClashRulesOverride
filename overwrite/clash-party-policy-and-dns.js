// Clash Party (Mihomo Party) 覆写脚本：Windows 进程直连 + Google 全服务分流 + 统一策略与 DNS 分流
// 适用环境：Clash Party v2.x + Mihomo v1.19+（已针对 Windows v2.0.5 / Mihomo v1.19.34 适配）
// 与 overwrite/openclash-policy-and-dns.conf 保持核心分流/DNS 逻辑 1:1 一致，并共享 rules/google-custom.yaml 与 rules/direct-custom.yaml；
// 额外针对 Windows 桌面端开启 find-process-mode: strict，并置顶微软“手机连接”与 OneDrive 进程直连。
//
// 使用注意：
//   1. 启用本脚本后，请停用或删除旧的「自定义规则」YAML 覆写（其全部规则已合并进本主流程）
//   2. 请保持 Clash Party 左侧「DNS 覆写」关闭，避免覆盖本脚本注入的 dns.nameserver-policy
//   3. 确认「外部资源」中 GeoSite 数据库已正常加载（供 GEOSITE,onedrive / private / cn 使用）
//   4. 在「覆写」中导入本脚本后，可开启「全局启用」或在「订阅管理」→ 对应订阅 →「编辑信息」绑定本覆写

const EXCLUDE_INFO_FILTER = "(?i)到期|重置|订阅|流量|官网|剩余|expire|traffic|update";
const GOOGLE_GROUP = "Google";
const CLAUDE_GROUP = "🤖 Claude";
const GEMINI_GROUP = "🤖 Gemini";
const FISH_GROUP = "🐟 漏网之鱼";
const DIRECT_GROUP = "🎯 全球直连";
const MAIN_GROUP = "🚀 节点选择";

// 置顶规则：Windows 专属进程直连 + 通用直连（OneDrive / Bing）+ Google 全服务分流
const TOP_RULES = [
  // 1. 微软“手机连接”直连（Windows 进程）
  "PROCESS-NAME,PhoneExperienceHost.exe,DIRECT",
  "PROCESS-NAME,CrossDeviceService.exe,DIRECT",
  "PROCESS-NAME,YourPhone.exe,DIRECT",
  // 2. OneDrive 直连（进程 + GeoSite）
  "PROCESS-NAME,OneDrive.exe,DIRECT",
  "GEOSITE,onedrive,DIRECT",
  // 3. 自定义直连规则集（Bing 直连等，双端共享热更新）
  "RULE-SET,direct-custom,DIRECT",
  // 4. Google 全服务专属分流（双端共享热更新）
  "RULE-SET,google-custom,Google",
  "RULE-SET,google-domain,Google",
  "RULE-SET,google-ip,Google,no-resolve",
];

function buildPrecedenceExpression(blocks) {
  let expression = null;
  for (let i = blocks.length - 1; i >= 0; i--) {
    const [matched, terms] = blocks[i];
    if (!matched && expression === null) continue;
    const clause = terms.length === 1 ? terms[0] : `(OR,(${terms.join(",")}))`;
    if (expression === null) {
      expression = clause;
    } else if (matched) {
      expression = `(OR,(${clause},${expression}))`;
    } else {
      expression = `(AND,((NOT,(${clause})),${expression}))`;
    }
  }
  return expression ? expression.slice(1, expression.length - 1) : null;
}

function unique(list) {
  return Array.from(new Set(list));
}

function main(config) {
  if (!config || typeof config !== "object") {
    return config;
  }

  // 0. Windows 桌面端开启严格进程识别，使上方 .exe PROCESS-NAME 直连规则生效
  config["find-process-mode"] = "strict";

  // 1. 策略组处理：新建纯净 Google 组 + 增强 🐟 漏网之鱼 + 清理旧 🤖 Gemini + 剔除失效引用
  const rawGroups = Array.isArray(config["proxy-groups"]) ? config["proxy-groups"] : [];
  const googleGroup = {
    name: GOOGLE_GROUP,
    type: "select",
    "include-all": true,
    "exclude-filter": EXCLUDE_INFO_FILTER,
  };

  const seenGroups = new Set();
  const mergedGroups = [];
  for (const group of [googleGroup, ...rawGroups]) {
    if (!group || !group.name) continue;
    if (group.name === GEMINI_GROUP || seenGroups.has(group.name)) continue;
    seenGroups.add(group.name);
    mergedGroups.push(group);
  }

  const validTargets = new Set([
    ...mergedGroups.map((g) => g.name),
    ...(Array.isArray(config.proxies) ? config.proxies.map((p) => p && p.name).filter(Boolean) : []),
    "DIRECT",
    "REJECT",
  ]);

  for (const group of mergedGroups) {
    if (group.name !== FISH_GROUP) continue;
    group.type = "select";
    group["include-all"] = true;
    group["exclude-filter"] = EXCLUDE_INFO_FILTER;
    const existingProxies = Array.isArray(group.proxies) ? group.proxies : [];
    const combined = unique([
      ...existingProxies,
      MAIN_GROUP,
      "DIRECT",
      CLAUDE_GROUP,
      GOOGLE_GROUP,
    ]);
    group.proxies = combined.filter((item) => validTargets.has(item));
  }

  config["proxy-groups"] = mergedGroups;

  // 2. 合并规则集提供者（自定义直连 + Google 远端热更新 + 内联 DNS 规则集）
  const providers =
    config["rule-providers"] && typeof config["rule-providers"] === "object"
      ? config["rule-providers"]
      : {};

  // 自定义直连规则（含 Bing 直连等，与 OpenClash 共用本仓库同一文件，修改 push 后双端热更新）
  providers["direct-custom"] = {
    type: "http",
    behavior: "classical",
    format: "yaml",
    url: "https://raw.githubusercontent.com/libb60/ClashRulesOverride/main/rules/direct-custom.yaml",
    path: "./ruleset/direct-custom.yaml",
    interval: 86400,
  };

  // Google 全量核心域名（官方已 100% 包含 youtube / google-cn / google-gemini / google-deepmind）
  providers["google-domain"] = {
    type: "http",
    behavior: "domain",
    format: "mrs",
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/google.mrs",
    path: "./ruleset/google-domain.mrs",
    interval: 86400,
  };

  // Google 核心 ASN（AS15169，远窄于 geoip/google；与 Claude 当前两个专用网段零重叠，但与 Google Cloud 官方网段仍有部分重叠）
  providers["google-ip"] = {
    type: "http",
    behavior: "ipcidr",
    format: "mrs",
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/asn/AS15169.mrs",
    path: "./ruleset/google-ip.mrs",
    interval: 86400,
  };

  // 自定义 Google 补漏规则（与 OpenClash 共用本仓库同一文件，修改 push 后双端热更新）
  providers["google-custom"] = {
    type: "http",
    behavior: "classical",
    format: "yaml",
    url: "https://raw.githubusercontent.com/libb60/ClashRulesOverride/main/rules/google-custom.yaml",
    path: "./ruleset/google-custom.yaml",
    interval: 86400,
  };

  // 内联 DNS 匹配规则集（下方动态填充 payload）
  providers["local-claude-dns-domains"] = {
    type: "inline",
    behavior: "classical",
    payload: [],
  };
  providers["local-fallback-dns-excluded"] = {
    type: "inline",
    behavior: "classical",
    payload: [],
  };
  providers["local-fallback-dns-domains"] = {
    type: "inline",
    behavior: "classical",
    payload: [],
  };

  config["rule-providers"] = providers;

  // 3. 清理旧 🤖 Gemini 规则并置顶直连与 Google 全量规则
  const rawRules = Array.isArray(config.rules) ? config.rules : [];
  const geminiRuleRe = /,🤖 Gemini$/;
  const topSet = new Set(TOP_RULES);
  const cleanedRules = rawRules.filter((rule) => {
    const text = String(rule);
    return !geminiRuleRe.test(text) && !topSet.has(text);
  });
  let rules = [...TOP_RULES, ...cleanedRules];

  // 4. 生成 Claude 专属 DNS 域名集合（local-claude-dns-domains）
  const claudeKinds = new Set(["DOMAIN", "DOMAIN-SUFFIX", "DOMAIN-KEYWORD", "DOMAIN-WILDCARD"]);
  const claudeBlocks = [];
  for (const rule of rules) {
    const fields = String(rule).split(",").map((f) => f.trim());
    if (fields[0] === "MATCH") break;
    if (!claudeKinds.has(fields[0]) || !fields[1] || !fields[2]) continue;
    const isClaude = fields[2] === CLAUDE_GROUP;
    if (claudeBlocks.length === 0 || claudeBlocks[claudeBlocks.length - 1][0] !== isClaude) {
      claudeBlocks.push([isClaude, []]);
    }
    claudeBlocks[claudeBlocks.length - 1][1].push(`(${fields[0]},${fields[1]})`);
  }
  const claudeExpr = buildPrecedenceExpression(claudeBlocks);
  providers["local-claude-dns-domains"].payload = claudeExpr ? [claudeExpr] : [];

  // 5. 生成兜底 DNS 集合，并在 MATCH 前插入 GEOSITE,private / GEOSITE,cn + 改写直连纯 IP 规则
  const matchIdx = rules.findIndex((rule) => String(rule).split(",")[0].trim() === "MATCH");
  const hasDirectGroup = mergedGroups.some((g) => g.name === DIRECT_GROUP);

  if (matchIdx !== -1 && String(rules[matchIdx]).split(",")[1]?.trim() === FISH_GROUP && hasDirectGroup) {
    const geoRules = ["GEOSITE,private,DIRECT", `GEOSITE,cn,${DIRECT_GROUP}`];
    const geoRuleSet = new Set(geoRules);
    const beforeMatch = rules.slice(0, matchIdx).filter((rule) => !geoRuleSet.has(rule));

    const domainKinds = new Set([
      "DOMAIN",
      "DOMAIN-SUFFIX",
      "DOMAIN-KEYWORD",
      "DOMAIN-WILDCARD",
      "DOMAIN-REGEX",
      "GEOSITE",
    ]);
    const excluded = ["GEOSITE,private", "GEOSITE,cn"];
    const excludedSets = [];
    const fishBlocks = [];

    for (const rule of beforeMatch) {
      const fields = String(rule).split(",").map((f) => f.trim());
      if (fields[0] === "RULE-SET" && fields.length >= 3) {
        const provider = providers[fields[1]];
        if (provider && provider.behavior === "ipcidr") continue;
        const target = fields[2];
        const condition = `${fields[0]},${fields[1]}`;
        const isFish = target === FISH_GROUP;
        if (!isFish) excludedSets.push(condition);
        if (fishBlocks.length === 0 || fishBlocks[fishBlocks.length - 1][0] !== isFish) {
          fishBlocks.push([isFish, []]);
        }
        fishBlocks[fishBlocks.length - 1][1].push(`(${condition})`);
        continue;
      }

      if (!domainKinds.has(fields[0]) || fields.length < 3) continue;
      const target = fields.pop();
      const condition = fields.join(",");
      excluded.push(condition);
      const isFish = target === FISH_GROUP;
      if (fishBlocks.length === 0 || fishBlocks[fishBlocks.length - 1][0] !== isFish) {
        fishBlocks.push([isFish, []]);
      }
      fishBlocks[fishBlocks.length - 1][1].push(`(${condition})`);
    }

    providers["local-fallback-dns-excluded"].payload = unique(excluded);

    const notTerms = [
      "(NOT,((RULE-SET,local-fallback-dns-excluded)))",
      ...unique(excludedSets).map((rs) => `(NOT,((${rs})))`),
    ];
    const fallbackExpr =
      notTerms.length === 1
        ? "NOT,((RULE-SET,local-fallback-dns-excluded))"
        : `AND,(${notTerms.join(",")})`;

    const fishExpr = buildPrecedenceExpression(fishBlocks);
    const fallbackPayload = [fallbackExpr];
    if (fishExpr) fallbackPayload.unshift(fishExpr);
    providers["local-fallback-dns-domains"].payload = fallbackPayload;

    const ipKinds = new Set(["GEOIP", "IP-CIDR", "IP-CIDR6", "IP-SUFFIX", "IP-ASN"]);
    const revised = beforeMatch.map((rule) => {
      const fields = String(rule).split(",").map((f) => f.trim());
      const params = fields.slice(3);
      if (
        !ipKinds.has(fields[0]) ||
        (fields[2] !== DIRECT_GROUP && fields[2] !== "DIRECT") ||
        params.includes("src")
      ) {
        return rule;
      }
      const condition = [...fields.slice(0, 2), ...unique([...params, "no-resolve"])].join(",");
      return `AND,((NOT,((DOMAIN-REGEX,.+))),(${condition})),${fields[2]}`;
    });

    rules = [...revised, ...geoRules, ...rules.slice(matchIdx)];
  }

  config.rules = rules;

  // 6. 注入 DNS nameserver-policy（前置优先级：Google -> Claude -> 漏网之鱼 -> 原有其余策略）
  config.dns = config.dns && typeof config.dns === "object" ? config.dns : {};
  const existingPolicy =
    config.dns["nameserver-policy"] && typeof config.dns["nameserver-policy"] === "object"
      ? config.dns["nameserver-policy"]
      : {};
  const nextPolicy = {
    "rule-set:google-custom": "https://cloudflare-dns.com/dns-query#Google",
    "rule-set:google-domain": "https://cloudflare-dns.com/dns-query#Google",
    "rule-set:local-claude-dns-domains": "https://cloudflare-dns.com/dns-query#🤖 Claude",
    "rule-set:local-fallback-dns-domains": "tls://1.1.1.1:853#🐟 漏网之鱼&disable-reuse=true",
  };
  for (const [key, value] of Object.entries(existingPolicy)) {
    if (!(key in nextPolicy)) {
      nextPolicy[key] = value;
    }
  }
  config.dns["nameserver-policy"] = nextPolicy;

  return config;
}

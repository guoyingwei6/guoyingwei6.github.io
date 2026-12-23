# Yingwei Guo · Personal Academic Homepage & Technical Notes

基于 **Astro 6 + Tailwind CSS v4 + Pagefind** 构建的极简静态个人学术主页与技术笔记站点，采用 **Cloudflare Pages** 主力部署（支持私有仓库），并配套 **Obsidian Enveloppe** 单篇推送发布与 **OpenAlex + ORCID → CrossRef** 月度论文自动同步。

## 1. 站点定位与三站分工

| 站点 | 地址 | 仓库 / 部署 | 定位 |
| :--- | :--- | :--- | :--- |
| 学术主页与技术笔记 | `https://academic.guoyingwei.top` | `guoyingwei6/guoyingwei6.github.io`（Cloudflare Pages） | 英文站点主体（学术简介、首页最新 5 篇 `Recent publications`、全量 `Publications`），`Notes` 保留原稿中/英原生语言 |
| 生活随笔 | `https://moireblog.guoyingwei.top` | `guoyingwei6/moire-blog` | Apple Notes 直出随笔（仅在本站页脚低调用 `Jottings` 互链） |
| 摄影展廊 | `https://photos.guoyingwei.top` | 独立站点 | 个人摄影（仅在本站页脚低调用 `Photos` 互链） |
| 碎片闪念 | `https://moires.guoyingwei.top` | `guoyingwei6/moire` | 短句与临时灵感缓冲，不与学术站互链 |

## 2. 技术栈与架构特性

- **静态框架**：Astro `^6.0.0`（`output: "static"`）、Tailwind CSS `^4.3.5`（`@tailwindcss/vite`）、TypeScript、`@astrojs/sitemap`。
- **全站搜索**：Pagefind `^1.6.0`（构建期执行 `--force-language zh` 生成统一中英全文索引）；按 `/` 或 `Cmd/Ctrl + K` 弹出，按需懒加载 `/pagefind/pagefind.js`。
- **字体与排版**：全部通过 `@fontsource` 自托管——正文 `DM Sans Variable` + `Noto Sans SC`，代码块 `Lilex Variable`；支持浅/深主题切换。
- **Markdown 与科研公式**：
  - Markdown 解析配置：`smartypants: false`（避免生信 CLI 参数与含 `--` 文件名的双链被改写为破折号）；
  - 代码高亮：Shiki 构建期浅/深双主题（`github-light` / `github-dark`）；
  - 数学公式：`remark-math` + `rehype-katex`（`katex ^0.16.47`，`strict: false`），预处理支持 `\(...\)`、`\[...\]`、表格内未转义单竖线 `$P(A|B)$`、`\begin{flalign}`/`eqnarray` 转 `align`、Unicode 数学斜体与不换行/零宽字符清理，并给 `.katex-mathml` 标记 `data-pagefind-ignore`；
  - Obsidian 兼容（`src/lib/obsidian-markdown.mjs`）：完整支持 Callout 语义色系与别名（`note/info/todo`、`abstract/summary/tldr`、`tip/hint/important`、`success/check/done`、`question/help/faq`、`warning/caution/attention`、`failure/fail/missing/danger/error/bug`、`example`、`quote/cite`，含 `+`/`-` 折叠与嵌套层次）；同篇 `[[#标题]]` / `[[#^block-id]]` 与跨篇已发布笔记 `[[目标|别名]]` 跳转（未发布/私有目标自动退化为纯文本，清理残留本地附件 `![[...]]`）；隐藏 `%%...%%` 注释、渲染 `==高亮==`（含 6 色 emoji 前缀）、解析外链图片尺寸 `![图注|420](url)`、修复任务列表与脚注 `.sr-only` 排版、转义正文非标准尖括号占位符 `<placeholder>`；
  - Mermaid 流程图（`mermaid ^13.0.0`）：构建期将 ```` ```mermaid ```` 代码块标记为 `[data-mermaid]`，前端仅在页面存在图表时按需动态 `import('mermaid')` 并跟随浅/深主题自动重绘（无图页面 0 额外 Mermaid 下载）。
- **论文数据解析**：`@citation-js/core` + `@citation-js/plugin-bibtex` 构建期解析 `src/data/publications.bib`（展示标题、作者高亮、`期刊 · 年份 · DOI` 直达链接；页面不渲染 BibTeX 折叠引用框）。

## 3. 目录结构速查

```text
.
├── astro.config.mjs                 # Astro 配置（CF_PAGES 切换 site、smartypants: false）
├── package.json                     # 依赖与构建脚本（锁定 pnpm@10.6.5）
├── pnpm-lock.yaml
├── public/
│   └── favicon.svg                  # 站点图标
├── scripts/
│   └── sync-publications.mjs        # OpenAlex + ORCID -> CrossRef 论文增量同步脚本
├── .github/workflows/
│   ├── deploy.yml                   # GitHub Pages 部署（私有仓库自动 skipped）
│   └── sync-publications.yml        # 每月 1 日定时 + 手动触发论文同步
└── src/
    ├── assets/
    │   └── avatar.jpg               # 首页头像（512×512 JPEG，去 EXIF）
    ├── components/
    │   ├── Header.astro             # 顶部导航、主题切换与搜索按钮
    │   ├── Footer.astro             # 页脚（Jottings · Photos）
    │   └── SearchModal.astro        # Pagefind 按需加载搜索弹窗
    ├── content.config.ts            # notes 集合 schema、generateId 与跨篇双链 manifest 摘要
    ├── content/notes/               # Markdown 笔记原稿（Enveloppe 固定投递目录）
    ├── data/
    │   ├── profile.ts               # 姓名、简介、履历与外部链接（含 Google Scholar）
    │   ├── publications.bib         # 全部论文 BibTeX 源数据
    │   └── publications.meta.ts     # 作者高亮别名（首页自动按时间倒序取最新 5 篇 Recent publications）
    ├── layouts/BaseLayout.astro     # 全局 HTML 布局与主题初始化
    ├── lib/
    │   ├── notes.ts                 # 标题前缀剥离、UTC+8 日期回退、FNV-1a 短码与年份分组
    │   ├── publications.ts          # BibTeX 解析、排序与年份分组
    │   └── obsidian-markdown.mjs    # Obsidian 预处理、Callout / 双链 / 公式兼容 / HTML 安全清洗
    ├── pages/
    │   ├── index.astro              # 英文首页（含最新 5 篇 Recent publications）
    │   ├── publications.astro       # 英文 Publications 全列表（按年份分组）
    │   ├── notes/
    │   │   ├── index.astro          # 英文站点壳 + 原生语言 Notes 平铺列表（仅按年份分组）
    │   │   └── [slug].astro         # 英文站点壳 + 原生语言正文、自动 TOC 与按需 Mermaid
    │   └── 404.astro
    └── styles/global.css            # 全局 CSS 变量、浅深主题与正文样式
```

## 4. 新电脑本地环境搭建与开发

### 环境要求

- **Git**
- **Node.js**：推荐 `22.22.2` 或 `24` LTS（`package.json` 已声明 `"engines": { "node": ">=22.22.1" }`；当前锁文件中 `sitemap@10.0.0` 要求 Node.js `>= 22.22.1`，`undici@8.14.1` 要求 `>= 22.19.0`，Astro 6 自身要求 `>= 22.12.0`）
- **pnpm**：锁定 `10.6.5`（见 `package.json` 的 `packageManager` 字段）

### 安装与启动

```bash
# 1. 启用 Corepack 并激活锁定版本的 pnpm
corepack enable
corepack prepare pnpm@10.6.5 --activate

# 2. 克隆私有仓库（按本机已配置的认证方式二选一）
# SSH 方式（配置了 SSH Key 时用这条）
git clone git@github.com:guoyingwei6/guoyingwei6.github.io.git
# HTTPS 方式（配置了 Git Credential / PAT 时用这条）
# git clone https://github.com/guoyingwei6/guoyingwei6.github.io.git
cd guoyingwei6.github.io

# 3. 严格按锁文件安装依赖
pnpm install --frozen-lockfile

# 4. 本地热更新开发（不生成 Pagefind 搜索索引）
pnpm dev

# 5. 完整静态构建（Astro + Pagefind 中文索引）
pnpm build

# 6. 本地预览完整构建产物（含搜索功能）
pnpm preview
```

> 说明：`pnpm dev` 模式下 `/pagefind/pagefind.js` 尚未生成，搜索弹窗会提示先运行 `pnpm build`；如需在本地测试全文搜索，请执行 `pnpm build && pnpm preview`。

## 5. 云端部署（Cloudflare Pages 主力 + GitHub Pages 可选）

### 5.1 Cloudflare Pages（当前线上主力，支持私有仓库）

在 Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** 选择 `guoyingwei6/guoyingwei6.github.io` 后，按以下参数配置：

| 配置项 | 值 |
| :--- | :--- |
| Production branch | `main` |
| Framework preset | `None`（或 `Astro`） |
| Build command | `pnpm build` |
| Build output directory | `dist` |
| Environment variable `NODE_VERSION` | `22.22.2`（或 `24`） |
| Environment variable `PNPM_VERSION` | `10.6.5` |

**自定义域名与 `site` 自适应**：

- 在 Cloudflare Pages 项目的 **Custom domains** 中绑定 `academic.guoyingwei.top`（需确认 DNS 区域存在指向 `<project>.pages.dev` 的代理 CNAME）。
- `astro.config.mjs` 已内置环境变量切换：
  ```js
  site: process.env.CF_PAGES ? "https://academic.guoyingwei.top" : "https://guoyingwei6.github.io",
  ```
- **避坑提醒**：新绑定子域名时，先在 Cloudflare 完成 DNS 记录创建与生效，再从本机浏览器或代理节点访问；在 DNS 记录尚未创建前提前预查该域名，容易让本地 DNS 或代理内核缓存约 30 分钟的 `NXDOMAIN` 负缓存（`guoyingwei.top` 的 SOA 负缓存 TTL 为 `1800` 秒）。

### 5.2 GitHub Pages（公开仓库 / GitHub Pro 自动恢复）

- `.github/workflows/deploy.yml` 的 `build` 和 `deploy` 两个 job 均设置了：
  ```yaml
  if: ${{ !github.event.repository.private || github.event_name == 'workflow_dispatch' }}
  ```
- 仓库为 **Private** 时，日常 `push` 到 `main` 会自动 `skipped`，不消耗 Actions 分钟数也不会发送失败通知；若日后升级 GitHub Pro 且仍保持 Private，可直接通过 Actions 页面手动触发（`workflow_dispatch`）完成部署。
- 若切回 **Public**，并在仓库 `Settings → Pages → Build and deployment → Source` 选择 **GitHub Actions**，无需改动代码即可恢复 `https://guoyingwei6.github.io` 自动双端同步部署。

## 6. 新电脑 Obsidian 一键发布复刻（Enveloppe）

本站支持在 Obsidian 任意笔记原位勾选 `site_publish: true` 后直接推送到仓库 `src/content/notes/`，无需搬移原稿（也不影响原有目录的 Dataview 统计）。

### 6.1 确认活跃配置目录并预注册属性类型

不同设备可能使用默认 `.obsidian` 或自定义独立配置目录（例如 `.obsidian_Macmini`）。先在目标设备的 Obsidian **设置 → 文件与链接 → 覆盖配置文件夹** 确认当前生效目录 `<config_dir>`，然后编辑 `<vault>/<config_dir>/types.json`，在 `"types"` 中保留原有项并新增：

```json
"site_publish": "checkbox"
```

保存后（或重启 Obsidian），在任意笔记点 `+ 添加笔记属性` 即可直接选到 `site_publish` 复选框。

### 6.2 安装并配置 Enveloppe 插件

1. 确认 Obsidian 版本 **`>= 1.11.14`**（Enveloppe `v7.8.2` 的 `minAppVersion`），在 **设置 → 第三方插件 → 社区插件市场** 搜索安装并启用 **Enveloppe**（插件 ID：`obsidian-mkdocs-publisher`）。
2. 将以下脱敏模板写入 `<vault>/<config_dir>/plugins/obsidian-mkdocs-publisher/data.json`（或按对应字段在 UI 中逐项填写；**切勿把明文 Token 写入仓库或笔记**）。若插件已处于启用状态，手工写入 `data.json` 后需**重新加载插件或重启 Obsidian**，避免内存中的旧配置继续生效或回写覆盖：

```json
{
  "github": {
    "user": "guoyingwei6",
    "repo": "guoyingwei6.github.io",
    "branch": "main",
    "automaticallyMergePR": true,
    "dryRun": {
      "enable": false,
      "folderName": "enveloppe"
    },
    "tokenSecret": "",
    "api": {
      "tiersForApi": "Github Free/Pro/Team (default)",
      "hostname": ""
    },
    "workflow": {
      "commitMessage": "[PUBLISHER] Merge",
      "name": ""
    },
    "otherRepo": [],
    "verifiedRepo": false,
    "rateLimit": 5000
  },
  "upload": {
    "behavior": "obsidian",
    "defaultName": "src/content/notes",
    "rootFolder": "src/content/notes",
    "yamlFolderKey": "",
    "frontmatterTitle": {
      "enable": false,
      "key": "title"
    },
    "replaceTitle": [],
    "replacePath": [],
    "autoclean": {
      "includeAttachments": false,
      "enable": true,
      "excluded": [
        "/^(?!src\\/content\\/notes\\/.+\\.md$).*/"
      ]
    },
    "folderNote": {
      "enable": false,
      "rename": "index.md",
      "addTitle": {
        "enable": false,
        "key": "title"
      }
    },
    "metadataExtractorPath": ""
  },
  "conversion": {
    "hardbreak": false,
    "dataview": false,
    "censorText": [],
    "tags": {
      "inline": false,
      "exclude": [],
      "fields": []
    },
    "links": {
      "internal": false,
      "unshared": false,
      "wiki": false,
      "wikiDisplayText": false,
      "slugify": "disable",
      "unlink": true,
      "relativePath": true,
      "textPrefix": "/",
      "slugifyAnchor": "disable"
    }
  },
  "embed": {
    "attachments": false,
    "overrideAttachments": [],
    "keySendFile": [],
    "notes": false,
    "folder": "",
    "convertEmbedToLinks": "keep",
    "charConvert": "->",
    "unHandledObsidianExt": [],
    "sendSimpleLinks": false,
    "forcePush": true
  },
  "plugin": {
    "shareKey": "site_publish",
    "fileMenu": true,
    "editorMenu": true,
    "excludedFolder": [
      "00.Inbox",
      "01.Projects",
      "04.Archives",
      "_Obsidian",
      "03.Resources/MP/科研之外",
      "/^01\\.Projects\\//",
      "/^_Obsidian\\//"
    ],
    "copyLink": {
      "enable": false,
      "links": "",
      "removePart": [],
      "addCmd": false,
      "transform": {
        "toUri": true,
        "slugify": "lower",
        "applyRegex": []
      }
    },
    "noticeError": false,
    "displayModalRepoEditing": false,
    "setFrontmatterKey": "Set",
    "migrated": true
  }
}
```

> 说明：`tokenSecret` 保存的是 Obsidian 内置 SecretStorage 的 **Secret 名称**（而非明文 Token 本身），留空后请在步骤 6.3 通过插件界面创建或选择；`behavior: "obsidian"` 会把笔记按库内原目录结构镜像到 `src/content/notes/<原目录>/<文件名>.md`（隔离跨目录同名冲突，前端 `/notes/` 依然平铺不设分类）。`rootFolder: "src/content/notes"` 与 `autoclean.excluded` 正则共同将清理范围严格锁定在 `src/content/notes/**/*.md`（即使单篇笔记 frontmatter 覆盖 `behavior: yaml`，也不会触碰根目录 `README.md` 或其他代码文件）。其他安全开关保持 `conversion.dataview: false`、`embed.attachments: false`、`embed.notes: false`、`sendSimpleLinks: false`，并通过 `excludedFolder` 屏蔽未公开项目与记忆目录。
>
> **多设备同步提醒**：Enveloppe 的 `autoclean` 在**单篇上传**时同样会按本机当前具备 `site_publish: true` 的笔记计算保留列表。因此，**换新电脑首次执行上传或清理前，必须先等 Obsidian 同步（EasySync / iCloud）完成全库拉取与属性索引**，避免误删远端已有文章。

### 6.3 申请最小权限 GitHub Token

1. 打开 GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**。
2. **Repository access** 选择 **Only select repositories** → 仅勾选 `guoyingwei6/guoyingwei6.github.io`。
3. **Repository permissions** 仅开启两项：
   - **Contents**: `Read and write`
   - **Pull requests**: `Read and write`
4. 生成后打开 Obsidian **设置 → Enveloppe → GitHub token**，通过插件界面新建或选择对应 Secret（写入 `secretStorage`），点击 **Test connection**，看到 `guoyingwei6/guoyingwei6.github.io seems to be valid!` 即可完成基础连通性验证。
5. **合并前置条件**：`Test connection` 仅验证身份、仓库访问和目标分支存在性；实际自动合并固定使用 `merge_method: "squash"`，需确保仓库 **Settings → General → Pull Requests** 已允许 **Squash merging**，且分支保护规则允许该 Token 执行合并。

### 6.4 日常发布一篇新 Note

1. 图片统一使用图床外链（如 PicList 上传后的 `https://...`），避免依赖本地附件路径。
2. **目录镜像防同名冲突**：Enveloppe 已设 `behavior: "obsidian"`，不同目录下的同名笔记会分别投递到 `src/content/notes/<各自目录>/<文件名>.md`，不再互相覆盖（前端页面仍按年份平铺展示，不显示目录或分类）。
3. 在笔记属性中勾选 **`site_publish`**（确保至少具备 `date`、`mp_publish_date`、`created`、`updated` 四者之一的有效日期）。
4. 右键该笔记选择 **`Upload <文件名> to DEFAULT`**（或按 `Cmd/Ctrl + P` 执行 **`Enveloppe: Upload single current active note`**）。
5. 插件自动向 `main` 提交并 squash 合并 PR，Cloudflare Pages 会在约 1 分钟内自动完成构建上线。
6. **撤稿方式**：
   - 在 Obsidian 中取消勾选 `site_publish` 后，插件的 `isShared()` 会拒绝单篇上传该文；请按 `Cmd/Ctrl + P` 执行 **`Enveloppe: Purge depublished and deleted files`** 立即清理远端 `src/content/notes/` 中的旧副本（也可在下次上传任意其他 `site_publish: true` 笔记时由 `autoclean` 顺带清理）；
   - 若直接在 Git 仓库中将某个文件的 frontmatter 改为 `site_publish: false`，Astro 构建期（`src/lib/notes.ts`）会直接过滤跳过该篇，不生成页面与搜索索引。

## 7. 日常内容维护

### 7.1 修改个人简介与外部链接

编辑 `src/data/profile.ts`。填写 `googleScholarUrl` 时请使用公开主页地址（如 `https://scholar.google.com/citations?user=<12位ID>&hl=en`），**去掉个人多账号参数 `&authuser=...`**。

### 7.2 更换头像

将新照片（避免与输出文件同名覆盖）用仓库自带的 `sharp` 缩放为 `512×512` JPEG（默认剥离 EXIF / GPS / ICC 隐私元数据）：

```bash
node --input-type=module -e '
import sharp from "sharp";
await sharp("/path/to/your-photo.jpg")
  .rotate()
  .resize(512, 512, { fit: "cover", position: "attention" })
  .jpeg({ quality: 88, mozjpeg: true })
  .toFile("src/assets/avatar.jpg");
'
```

### 7.3 Publications 自动与手动更新

- **云端自动同步**（`.github/workflows/sync-publications.yml` + `scripts/sync-publications.mjs`）：
  - **调度频率**：每月 1 日 UTC `01:00`（北京时间 `09:00`）自动运行一次，也支持在 GitHub **Actions → Sync publications from OpenAlex and ORCID → Run workflow** 手动触发。
  - **数据源**：免 Key 并行查询 **OpenAlex**（`author.id:A5038391614` 与 `author.orcid:0000-0003-4236-0111`）和 **ORCID**（`0000-0003-4236-0111`）正式发表条目，过滤预印本（如 `10.1101/`、`10.21203/`、`10.20944/`）与数据集。
  - **入库与防错**：仅对 `src/data/publications.bib` 中尚未收录的新 DOI 调用 CrossRef 生成标准 BibTeX；若 citation key 与已有条目重名，自动追加 `_2`、`_3` 等后缀防止冲突；将新条目前置写入 `src/data/publications.bib` 顶部并重写文件；先执行 `pnpm build` 校验通过，再提交并推送至 `main` 触发 Cloudflare Pages 更新。无新增时静默退出不提交。
- **本地运行与演练**：
  ```bash
  # 仅检查不写入
  node scripts/sync-publications.mjs --dry-run

  # 实际拉取并将新条目前置写入 src/data/publications.bib
  node scripts/sync-publications.mjs
  ```
- **调整作者高亮**：首页 `Recent publications` 默认自动按年份与月份倒序展示最新 5 篇（新论文同步后无需手动改列表）；如需调整作者名加粗高亮，编辑 `src/data/publications.meta.ts` 中的 `AUTHOR_ALIASES`。

### 7.4 Notes 解析与路由规则

- **语言约定**：站点界面壳统一为英文（导航、搜索、副标题、`Contents`、`← All notes` 等），笔记标题与正文保持原稿自身语言（含中文内容自动标记 `lang="zh-CN"` 匹配中文字形，纯英文笔记标记 `lang="en"`）。
- **极简平铺布局**：跨目录统一投递到 `src/content/notes/`，`/notes/` 页面不设主题分类筛选与标签，仅按**年份分组**并显示「左标题 + 右侧东八区日期」。
- **标题提取**：优先取 frontmatter `title`，缺省取文件名（不含 `.md`）；若包含全角竖线 `｜`，自动剥离首个 `｜` 及其前缀以保持展示标题统一。
- **日期回退链（东八区 UTC+8）**：按 `date → mp_publish_date → created → updated` 顺序跳过空缺/空白、`null` 或无法解析的字段（字符串日期会校验真实日历日期，拒绝 `2026-02-30` 与 `"2026-02-30 12:00"` 等静默跨月进位；注：YAML 中未加引号的裸日期会由 YAML 解析器先行按 `Date` 解析，非标准格式或需严格校验时建议使用标准 `YYYY-MM-DD`），取**第一个有效日期**；四项均无有效日期时直接报错阻断构建（附各非空字段失败原因），不会回退到构建当天时间。
- **发布开关过滤**：`src/lib/notes.ts` 会在构建期自动跳过 `site_publish: false`（或 `"false"`）的笔记；未显式填写 `site_publish` 的既有 `.md` 仍按默认收录处理。
- **确定性 URL 路由**：默认生成 `/notes/YYYYMMDD-<6位FNV1a-base36短码>/`（如 `/notes/20260726-9twm4n/`），基于文件名 NFC 归一化计算，中文和英文标题统一；跨目录同名且同日发布的笔记会自动退回按相对路径生成 6 位短码消歧（按 `entry.id` 排序确保结果稳定）。如需自定义，可在 frontmatter 显式填写 `slug`（首尾空格会被裁剪；空字符串改用自动生成的短码；仅允许 ASCII 英文字母、数字、`.`、`_`、`-`，禁止单独 `.`、`..` 与空格）。

## 8. 常见问题排障（FAQ）

| 现象 | 原因与处理 |
| :--- | :--- |
| `pnpm dev` 里搜索弹窗提示索引不可用 | Pagefind 仅在 `pnpm build` 阶段生成 `/pagefind/`；改用 `pnpm build && pnpm preview` 测试搜索 |
| 构建报错 `Missing valid date for note ...` | 该篇 Markdown 的 `date`、`mp_publish_date`、`created`、`updated` **四个日期字段全部缺失、为空或均为无法解析的非法日期**，补齐其一有效日期即可 |
| 取消勾选 `site_publish` 后网页依然显示该文章 | 取消勾选后插件 `isShared()` 会拒绝单篇上传该文；请在 Obsidian 执行 **`Enveloppe: Purge depublished and deleted files`** 立即清理远端旧副本（或在下次上传其他 `site_publish: true` 笔记时由 `autoclean` 顺带清理）。直接改 Git 仓库时设为 `site_publish: false` 会在构建期跳过隐藏 |
| 构建报错 `Duplicate BibTeX citation key` | 手动向 `src/data/publications.bib` 粘贴了重复 key；改写其中一个 key（如加 `_2`） |
| 新电脑 Obsidian 点 `+ 添加笔记属性` 看不到 `site_publish` 复选框 | 检查活跃配置目录下的 `types.json` 是否已写入 `"site_publish": "checkbox"`，重启 Obsidian 或重新加载窗口 |
| 私有仓库推送后 GitHub Actions 里 `Deploy Astro site to GitHub Pages` 显示 `skipped` | 预期行为：工作流配置了 `!github.event.repository.private \|\| github.event_name == 'workflow_dispatch'`，私有仓库 `push` 自动跳过（Pro 私有仓可手动触发）；线上主力请访问 `https://academic.guoyingwei.top` |
| 本地跑 `node scripts/sync-publications.mjs` 报 `unable to get local issuer certificate` | 本机开启了自签代理 CA；临时加 `node --use-openssl-ca --use-env-proxy scripts/sync-publications.mjs --dry-run` 执行即可 |
| 刚绑定新域名后浏览器报 `ERR_EMPTY_RESPONSE` 或 `NXDOMAIN` | DNS 提前查询触发了 SOA 负缓存（`1800` 秒）；确认 DNS 记录已生效并等待负缓存过期（或刷新对应 DNS 缓存） |

## 许可

仓库源码按 [LICENSE](LICENSE) 发布；个人论文元数据版权归各出版商与作者所有。

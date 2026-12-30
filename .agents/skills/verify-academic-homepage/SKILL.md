---
name: verify-academic-homepage
description: 学术主页与技术笔记静态站（Astro 6 + Pagefind + Research Map）的隔离构建、预览与功能验收流程。
---

# 学术主页隔离验收（verify-academic-homepage）

面向 `guoyingwei6.github.io` 静态站的可执行验收清单，不修改业务内容、不触发外部写入。

## 1. Doctor（环境与构建核验）

1. 按需懒安装（本仓不设 `.agents/environment.json`，避免多仓云端项目冷启动装包；仅在验收/构建时按需启用 `pnpm` 并安装依赖）：
   ```bash
   export PATH="$HOME/.local/bin:$PATH" COREPACK_ENABLE_DOWNLOAD_PROMPT=0
   if ! command -v pnpm >/dev/null 2>&1; then
     mkdir -p "$HOME/.local/bin"
     if command -v corepack >/dev/null 2>&1; then corepack enable --install-directory "$HOME/.local/bin" pnpm; else npm install -g --prefix "$HOME/.local" pnpm@10.6.5; fi
   fi
   node -v && pnpm -v
   [ -d node_modules ] || pnpm install --frozen-lockfile
   ```
2. 检查工具版本：Node `>= 22.22.1`（`package.json` `engines.node`）、pnpm `10.6.5`（`packageManager`）、Python 3（`scripts/research-map/vendor_build.py` 仅用标准库）。
3. 执行完整生产构建（真实 `package.json` 脚本：`node scripts/prepare-katex.mjs && node scripts/sync-image-dimensions.mjs && node scripts/build-research-map.mjs && astro build && pagefind --site dist --force-language zh`）：
   `pnpm run build`
4. 校验产物均存在且非空、`languages.zh.page_count > 0`，并确认 `public/research-map.js` 仍被 `.gitignore` 忽略：
   `test -s dist/index.html && test -s dist/publications/index.html && test -s dist/notes/index.html && test -s dist/research-map.js && test -s dist/pagefind/pagefind.js && test -s dist/pagefind/pagefind-entry.json`
5. `pnpm avatar <图片路径>`（`scripts/prepare-avatar.mjs`）仅在主动更换头像时使用，验收期不运行。

## 2. Launch & Isolate（预览启动与硬红线）

1. 建议在同一 `bash` 会话内使用 `mktemp -d` 隔离临时状态并通过 `trap` 清理本次启动的 PID/进程组（`pnpm 10` 下勿额外插入 `--`，否则 `astro preview` 会忽略端口参数回退至 `4321`）：
   ```bash
   set -euo pipefail
   STATE=$(mktemp -d)
   pnpm run preview --port 14321 --host 127.0.0.1 >"$STATE/preview.log" 2>&1 &
   PID=$!
   echo "$PID" >"$STATE/preview.pid"
   trap 'pkill -P "$PID" 2>/dev/null || true; kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; rm -rf "$STATE"' EXIT
   for i in $(seq 1 30); do
     kill -0 "$PID" 2>/dev/null || { cat "$STATE/preview.log"; exit 1; }
     curl -sf --max-time 2 http://127.0.0.1:14321/ >/dev/null && break
     sleep 0.5
   done
   curl -sf --max-time 5 http://127.0.0.1:14321/ >/dev/null || { cat "$STATE/preview.log"; exit 1; }
   ```
   （注：`pkill -P` 仅覆盖直接子进程；在独立进程组启动时可改用 `setsid` + `kill -TERM -"$PID"` 清理整棵进程树。）
2. **硬红线**：
   - 短码路由沿用 `fnv1a6`（`src/lib/notes.ts`、`src/lib/obsidian-markdown.mjs`），禁引入 SHA256 校验；
   - 禁提交 PAT、API 密钥、私人凭据或本地绝对路径；
   - 验收期禁执行 `node scripts/sync-publications.mjs`（避免联网改写 `src/data/publications.bib` / `src/data/research-map.json` 或配合 `.github/workflows/sync-publications.yml` 自动推送 `main`；排查仅可用只读 `--dry-run`）；
   - 正式上线经 `git push origin main`：当前仓库为 `PUBLIC`，按 `.github/workflows/deploy.yml` 条件（`!github.event.repository.private || github.event_name == 'workflow_dispatch'`）会同时触发 **GitHub Pages**（`https://guoyingwei6.github.io`）与 **Cloudflare Pages**（`https://academic.guoyingwei.top`，由 `CF_PAGES` 切换 `astro.config.mjs` 的 `site`）。

## 3. Drive（页面与交互验收）

1. 首页 `/`：HTTP `200`，核验个人简介、头像、近期文献与顶栏导航渲染正常。
2. `/publications/`：HTTP `200`，核验 BibTeX 年份分组（`id="year-YYYY"`）与文献条目（`<li id="...">`）；初始 HTML 不应含直接引入 `/research-map.js` 的 `<script src>` 标签，点击 `Map`（`#view-map-btn`）或访问 `/publications/#map` 后懒加载 `/research-map.js`（HTTP `200`）并渲染 Research Map（主题布局、时间轴与物种筛选）。
3. `/notes/` 与至少 1 篇 `/notes/YYYYMMDD-xxxxxx/` 详情页：HTTP `200`，抽查 KaTeX 公式（`.katex`）、Obsidian Callout（`.callout`）、Mermaid 块（`[data-mermaid]`，如样本含图）及 `[[双链]]` 兼容解析（当前若无可点击双链样本，确认正文无裸 `[[...]]` 残留且 `remarkObsidianCompat` 未报错）。
4. Pagefind 中文检索：`/pagefind/pagefind.js` 与 `/pagefind/pagefind-entry.json` 返回 `200`，打开检索弹窗（`[data-search-open]` 或按 `/`）输入中/英文关键词能返回结果。
5. 浅/深主题切换：点击 `#theme-toggle`，确认 `<html data-theme>` 在 `light` / `dark` 间切换且 `localStorage.getItem("theme")` 同步更新；全程浏览器控制台零报错、无 404 资源。

## 4. Teardown（清理与收尾）

1. 若跨 shell 拆步执行，仅停止本次 `$STATE/preview.pid` 记录的进程（优先用上方同 shell `trap`），并 `rm -rf "$STATE"`，避免按端口误杀其他进程。
2. 确认 `14321` 端口已释放（优先 `lsof`/`ss`，缺失时用 Python 标准库 TCP 探测，退出码 `0` 表示已释放）：
   `python3 -c 'import socket; s=socket.socket(); r=s.connect_ex(("127.0.0.1",14321)); s.close(); raise SystemExit(0 if r!=0 else 1)'`
3. 仅在确认由本次验收新建时才清理 `dist/`、`.astro/` 与 `public/research-map.js`，最后核对 `git status --porcelain` 无额外未跟踪或误改文件。

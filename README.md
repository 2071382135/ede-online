# EDE 核对 · 在线版站点

把这些文件推到 GitHub 仓库根目录，再用 Altare App Hosting 建 Static site 应用即可。

| 文件 | 作用 |
|---|---|
| `index.html` | 入口页：把「EDE 核对」按钮拖到书签栏 + 查看服务器版本 |
| `ede.js` | 主脚本（v5.0.11） |
| `version.js` | 版本号（JSONP，被 `<script>` 加载；面板靠它判断有没有新版） |
| `version.json` | 版本信息，只给人看 |

发新版：把 `ede.js` 顶部 `const VERSION` 和 `version.js` 里的 `"version"` 改成同一个更大的号 → git push → Altare 自动重新部署。

# EDE 核对 · 在线更新站点

| 文件 | 作用 |
|---|---|
| `index.html` | 引导页：把「EDE 核对」拖到书签栏 |
| `ede.js` | 主脚本（v5.0.12），内置更新源 `https://ede-online.go.altare.global` |
| `version.js` | 版本号（面板加载它判断有没有新版） |
| `version.json` | 版本信息，只给人看 |

发新版：改 `ede.js` 的 `const VERSION` 和 `version.js`、`version.json` 的 `version` 为同一个更大的号 → 推到 `main` → Altare 自动部署 → 用户下次打开面板自动更新。

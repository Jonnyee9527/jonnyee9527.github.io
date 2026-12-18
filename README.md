# Jonnyee 个人站点

基于 [GitHub Pages](https://pages.github.com/) 的静态个人网站，用来集中放置日常使用的 Web 小工具。

**线上地址：** <https://jonnyee9527.github.io/>

## 工具列表

| 名称 | 路径 | 说明 |
| --- | --- | --- |
| 咖啡烘焙记录 | [`pages/coffee-roasting-tool/`](pages/coffee-roasting-tool/) | 烘焙计时、豆子信息与记录管理（数据保存在浏览器本地） |
| 手冲助手 | [`pages/pour-over-assistant/`](pages/pour-over-assistant/) | 克重/比例换算目标水量、一刀流/三段式/四六法分段计划、可自定义注水段与冲煮计时（设置保存在浏览器本地） |

主页 [`index.html`](index.html) 提供各工具的入口链接。站点已配置 **PWA**：从首页安装后，`start_url` 为站点根路径 `/`，支持离线打开已缓存页面（工具数据仍保存在浏览器 `localStorage`）。

## 项目结构

```text
jonnyee9527.github.io/
├── index.html                 # 主页（PWA 安装入口）
├── manifest.webmanifest       # Web App Manifest
├── sw.js                      # Service Worker（离线缓存）
├── assets/
│   └── pwa-register.js        # 注册 Service Worker
├── icons/                     # PWA / 主屏幕图标
├── pages/
│   ├── coffee-roasting-tool/
│   │   └── index.html         # 咖啡烘焙记录工具
│   └── pour-over-assistant/
│       ├── index.html         # 手冲助手工具
│       └── js/                # 拆分脚本：utils（工具函数）、recipes（内置配方）
│                              # custom（自定义分段）、timer（计时器）、app（页面逻辑）
└── README.md
```

各工具为独立的静态 HTML 页面，无需构建步骤；推送到默认分支后由 GitHub Pages 自动发布。

## 本地预览

在项目根目录启动任意静态文件服务即可，例如：

```bash
# Python 3
python -m http.server 8080
```

浏览器访问 <http://localhost:8080/>。PWA 与 Service Worker **需要**通过 `http://localhost` 访问（直接打开 `file://` 无效）。

安装验证（Chrome / Edge）：打开线上站点 → 地址栏或菜单中的「安装应用」。发布后可在开发者工具 → **Application** → Manifest / Service Workers 中检查。

## 添加新工具

1. 在 `pages/` 下新建子目录，放入 `index.html`（并在页面中引用 `/manifest.webmanifest` 与 `/assets/pwa-register.js`，与现有工具页一致）。
2. 在根目录 `index.html` 的「工具」列表中增加对应链接。
3. 在 `sw.js` 的 `PRECACHE_URLS` 中加入新页面路径，并视需要增大 `CACHE_NAME` 版本号以触发缓存更新。
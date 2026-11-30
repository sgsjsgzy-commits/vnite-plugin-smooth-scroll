# 流畅滚动与液态玻璃优化 · Vnite Smooth Scroll & Liquid Glass

> **Tags / 标签**: `vnite-plugin` · `common` · `performance` · `smooth-scroll` · `liquid-glass` · `gpu` · `optimization`

*English summary: A non-invasive performance & visual optimization plugin for [Vnite](https://github.com/ximu3/Vnite) (v4.x). It eliminates scroll stutter in the poster grid by disabling per-card 40px `backdrop-blur-2xl` loading masks, offloading fullscreen `<Light>` backdrop blur to a static composited background layer, suppressing `@react-spring` hover animations during active wheel/scroll, tuning `ConfigDB` appearance/scanner defaults, and providing a scroll-safe Liquid Glass UI.*

---

## 用在哪（适用范围）

本插件专为桌面端游戏管理软件 **Vnite（v4.x，实测基于 v4.15.0）** 设计，**无需解包或修改 `app.asar`**，通过官方插件 API 与渲染层注入按需生效，主要作用于以下位置：

| 作用位置 | 解决的问题 | 插件优化方式 |
| :--- | :--- | :--- |
| **游戏库 / 海报墙 (`AllGames` / 虚拟滚动网格)** | 滚轮滑动时新行挂载触发每张卡片 40px `.backdrop-blur-2xl` 遮罩；鼠标掠过 `.group` 卡片频繁触发 `HoverCardAnimation` 弹簧缩放动画 | 隐藏 `.backdrop-blur-2xl` 遮罩；在滚动及惯性期间（约 160ms）暂停 `.group` 悬浮命中检测，停止滚动后自动恢复；隔离行/卡片 `contain` 与加速显隐过渡 |
| **全局背景层 (`Light` 组件)** | 全屏覆盖层 `div.pointer-events-none.-z-10 > div.z-10` 实时执行全窗口 `backdrop-filter`，每次滚动重绘整屏像素 | 关闭覆盖层实时 `backdrop-filter`，改为对静态底层背景图施加合成级 GPU `filter: blur(...)` 与 `translateZ(0)` |
| **滚动视口与滚动条 (`[data-slot="scroll-area-viewport"]`)** | 未强制 GPU 分层且滚动条滑块带 `backdrop-filter` 拖动/滑动发粘 | 提升视口 `transform: translateZ(0)` + `will-change: scroll-position`，移除滑块模糊 |
| **卡片、弹窗与右键菜单 (`.bg-card` / `[role="dialog"]` / `.bg-popover`)** | 传统全卡片毛玻璃在滚动中性能开销极高 | 提供**滚动安全液态玻璃视觉**：滚动区卡片仅用半透明色 + 高光内描边（零实时模糊）；静止浮窗与弹出菜单保留 `blur(18px) saturate(155%)` |
| **Vnite 配置库 (`ConfigDB`)** | 默认滚动条模糊、过高玻璃模糊或后台定时扫库引发掉帧/刷新 | 可通过开关自动将 `appearances.scrollbar.blur` 设为 `0`、`appearances.glass.{dark,light}.blur` 限制在 `<= 16`，并支持一键关闭后台定时扫库 (`game.scanner.interval = 0`) |

---

## 怎么用（安装与配置）

### 方式一：通过 `.vnpkg` 离线安装（推荐）

1. 前往本仓库 [Releases](https://github.com/sgsjsgzy-commits/vnite-plugin-smooth-scroll/releases/latest) 下载最新 `vnite-plugin-smooth-scroll-v1.0.0.vnpkg`
2. 打开 **Vnite** → 左下角 **设置** → **插件** → 选择 **从文件安装**，导入该 `.vnpkg` 文件
3. 在已安装插件列表中打开 **流畅滚动与液态玻璃优化** 的启用开关，即可立即生效

### 方式二：通过 Vnite 插件商店（GitHub Registry）

仓库已携带 `vnite-plugin` 与 `common` 标签，可在 Vnite **插件商店** 搜索 `vnite-plugin-smooth-scroll` 或作者名直接安装。

### 方式三：手动放到插件目录

将仓库文件克隆或解压至 Vnite 插件目录（插件文件夹名必须与 `id` 一致）：

```text
%AppData%\vnite\app\plugins\vnite-plugin-smooth-scroll\
├── manifest.json
├── package.json
├── index.cjs
├── renderer.js
└── smooth-scroll.css
```

重启 Vnite 后，在 **设置 → 插件** 中启用即可。

---

## 插件配置项说明

在 **Vnite → 设置 → 插件 → 流畅滚动与液态玻璃优化 → 设置** 中可按需独立开关：

| 配置项 ID | 默认值 | 用途与说明 |
| :--- | :--- | :--- |
| `enableGpuScrollPipeline` | `true` | 开启零实时模糊滚动管线（禁用 `.backdrop-blur-2xl`、背景层模糊卸载、滚动视口 GPU 分层、卡片 `contain` 隔离） |
| `suppressHoverWhileScrolling` | `true` | 滚轮或滚动触发后约 160ms 内屏蔽卡片悬浮动画，消除快速翻页时的弹簧重绘掉帧 |
| `enableLiquidGlassTheme` | `true` | 启用浅/深色自适应的滚动安全液态玻璃外观（静态弹窗保留毛玻璃，滚动列表无实时模糊） |
| `optimizeAppearanceConfig` | `true` | 启动/刷新设置时通过 `ConfigDB` 自动优化 `appearances.scrollbar.blur = 0` 并限制玻璃模糊 `<= 16` |
| `disableAutoScan` | `false` | 可选开关：将 `game.scanner.interval` 设为 `0`，防止定时扫描库目录导致周期性界面刷新或微卡顿 |

> 提示：切换插件设置后，切回主窗口获焦或关闭再重新开启插件即可自动同步生效；停用插件会自动移除所有注入的样式、事件监听与属性标记，不改动 Vnite 本体文件（`app.asar`）。

---

## 文件结构

```text
vnite-plugin-smooth-scroll/
├── manifest.json      # Vnite 本地插件清单与配置面板 Schema
├── package.json       # GitHub Registry / 插件市场兼容元数据
├── index.cjs          # 主进程入口：读取 PluginDB/ConfigDB、管理窗口注入与生命周期
├── renderer.js        # 渲染进程脚本：注入样式、动态应用开关与滚动悬浮抑制器
├── smooth-scroll.css  # GPU 滚动优化与液态玻璃 CSS 规则表
└── LICENSE            # MIT License
```

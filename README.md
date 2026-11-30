# theGreatWar · 大战图

**世界著名战役三维动态地图 · Famous battles of the world as animated 3D maps**

[中文](#中文) · [English](#english)

![长津湖战役](docs/images/hero.jpg)

![渡江战役 · 沙盘](docs/images/sandtable.jpg)

## 中文

在三维地球上按时间回放战役：拖动时间轴，看部队进攻、迂回、撤退，战线随时间推移；每个阶段配有中英双语讲解和文献出处。

**在线访问**：<https://zongyangbigpolo.github.io/theGreatWar/>

**已收录**

| 战役 | 时间 |
| --- | --- |
| 台儿庄战役 | 1938年3月23日—4月7日 |
| 渡江战役 | 1949年4月20日—6月2日 |
| 抗美援朝：五次战役与停战 | 1950年10月19日—1953年7月27日 |
| 长津湖战役 | 1950年11月27日—12月24日 |
| 上甘岭战役 | 1952年10月14日—11月25日 |

### 使用

- 左侧选择战役；右上角切换中文 / English。
- 空格键播放 / 暂停，← → 切换阶段；点击时间轴上的圆点跳到对应阶段。
- 链接可分享当前战役、时间和语言，例如 `?battle=1938-taierzhuang&t=1938-04-03&lang=en`。
- 左上角可切换“卫星影像”“作战地图”“沙盘”三种视图，均带三维地形和河流湖泊；沙盘视图采用低角度斜视、高程放大 4 倍，并用带旗帜的立体兵牌表示部队位置。
- 可选参数：`basemap=map` 或 `basemap=sandtable` 指定视图；`cam=经度,纬度,高度,朝向,俯仰` 指定镜头；`terrain=0` 关闭三维地形；`exaggeration=3` 调整地形放大倍数；`ion=<token>` 改用 Cesium ion 全球地形。

### 本地开发

需要 Node.js 20+，用 Corepack 启用 pnpm：

```bash
corepack enable
pnpm install
pnpm dev          # 编译战役数据并启动开发服务器
pnpm check        # 类型检查 + 单元测试 + 数据校验
pnpm build        # 生产构建，输出到 apps/web/dist
pnpm e2e          # 浏览器冒烟测试（需先 pnpm build 和 pnpm exec playwright install chromium）
```

### 仓库结构

```
packages/core             与地图引擎无关的通用层：数据结构、时间（支持公元前）、几何、播放控制、渲染接口
packages/renderer-cesium  CesiumJS 三维渲染适配器
packages/ui               无框架的界面组件：战役列表、时间轴、阶段讲解、信息面板
packages/cli              数据校验、编译、新建战役模板、生成 JSON Schema
apps/web                  网站（组装以上各包），部署到 GitHub Pages
content/                  战役数据（YAML）：wars/ 战争、battles/ 战役、sources.yaml 文献
locales/                  界面文案（zh / en）
schema/                   由 zod 生成的 JSON Schema，供编辑器自动补全
```

想新增一场战役？见 [贡献指南](CONTRIBUTING.md) 和 [数据格式](docs/DATA_FORMAT.md)。

### 许可

代码采用 [MIT](LICENSE)；战役内容采用 [CC BY-SA 4.0](DATA_LICENSE.md)。地图为示意图，部队位置依据文献概略绘制。

## English

Replay battles on a 3D globe: scrub the timeline to watch attacks, flanking moves and retreats unfold, with bilingual (Chinese / English) narration and references for every phase.

**Live site**: <https://zongyangbigpolo.github.io/theGreatWar/>

**Battles**: Battle of Tai'erzhuang (23 Mar – 7 Apr 1938); Yangtze River Crossing Campaign (20 Apr – 2 Jun 1949); Korean War: the Five Campaigns and the Armistice (1950–1953); Battle of Chosin Reservoir (27 Nov – 24 Dec 1950); Battle of Triangle Hill (14 Oct – 25 Nov 1952).

### Usage

- Pick a battle on the left; switch 中文 / English at the top.
- Space plays / pauses, ← → step through phases; click a dot on the timeline to jump to a phase.
- Links capture battle, time and language, e.g. `?battle=1938-taierzhuang&t=1938-04-03&lang=en`.
- Switch between Satellite, Campaign map and Sand table at the top left. The sand table uses a low oblique camera, 4× terrain and 3D unit tokens with banners.
- Optional: `basemap=map|sandtable`, `cam=lon,lat,height,heading,pitch`, `terrain=0`, `exaggeration=3`, or `ion=<token>` to use Cesium ion world terrain instead.

### Development

Node.js 20+ with pnpm via Corepack:

```bash
corepack enable
pnpm install
pnpm dev     # compile content and start the dev server
pnpm check   # typecheck + unit tests + content validation
pnpm build   # production build in apps/web/dist
pnpm e2e     # browser smoke tests (after pnpm build and pnpm exec playwright install chromium)
```

The engine-agnostic core (`packages/core`) holds the data model, BCE-safe time handling, geometry and playback;
`packages/renderer-cesium` is one renderer implementing its `BattleRenderer` interface, so other engines can be added later.
See [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/DATA_FORMAT.md](docs/DATA_FORMAT.md) to add a battle.

### License

Code: [MIT](LICENSE). Battle content: [CC BY-SA 4.0](DATA_LICENSE.md). Maps are schematic; positions are approximated from the cited sources.

# 战役数据格式 · Battle data format

每场战役是 `content/battles/<id>.yaml` 中的一个文件，文件名必须与 `id` 相同。结构由
[`packages/core/src/schema.ts`](../packages/core/src/schema.ts) 定义，`pnpm schema` 会据此生成
[`schema/battle.schema.json`](../schema/battle.schema.json)；文件首行的 `# yaml-language-server: $schema=…`
让 VS Code（YAML 插件）提供自动补全和即时报错。

Each battle is one file, `content/battles/<id>.yaml`, named after its `id`. The structure is defined in
`packages/core/src/schema.ts`; `pnpm schema` exports it as JSON Schema for editor completion.

## 约定 · Conventions

| 项目 | 规则 |
| --- | --- |
| 双语文本 | 所有面向读者的文字都写成 `{ zh: …, en: … }`，两种语言都必填 |
| 日期 | `YYYY-MM-DD` 或 `YYYY-MM-DDTHH:MM`，公历、当地时间；公元前写负数年份，无公元 0 年：`-216-08-02` 即公元前216年8月2日 |
| 坐标 | `[经度, 纬度]`，十进制度（WGS84） |
| id | 小写短横线格式（kebab-case），如 `seya-south` |
| 颜色 | `#rrggbb` |

YAML 小提示：行内写法 `{ … }` 中，含逗号的值要加引号，如 `en: "Commander, 5th War Zone"`。

## 字段 · Fields

```yaml
id: 1938-taierzhuang                 # = 文件名
war: second-sino-japanese-war        # 可选，所属战争（content/wars/*.yaml）
name / summary / location / result   # 双语文本
period: { start: 1938-03-23, end: 1938-04-07T23:00 }
precision: day                       # day | hour，时间轴显示精度
camera: { lon, lat, height, heading, pitch }   # 初始视角；height 单位米，pitch -90（俯视）到 0
note: { zh, en }                     # 可选，示意说明、史料分歧

sides:        # 至少两方
  - { id, name, short?, color }
commanders:   # { side, name, role? }
forces:       # { side, name, strength?, note? }
casualties:   # { side, text }

places:       # 地图标注
  - { id, name, coord: [lon, lat], kind: city|town|fort|hq|river|mountain|landmark, rank: 1|2|3, note? }
    # rank 1 最重要，远景也显示；rank 3 只在近景显示

movements:    # 行动箭头：随时间逐步伸展
  - id: seya-south
    side: ija
    kind: attack        # attack | advance | retreat | reinforce | encircle
    label: { zh, en }
    widthKm: 1.5        # 可选，箭头宽度（公里）；默认按初始视角高度自动计算
    path:               # 至少两点，时间不能倒退
      - [117.59, 34.77, 1938-03-23]
      - [117.72, 34.595, 1938-03-24T12:00]

zones:        # 控制区 / 战线：关键帧之间顶点数相同时平滑过渡，否则直接切换
  - id, side, label?, until?          # until 之后消失
    keyframes:
      - { at: 1938-03-27, polygon: [[lon, lat], …] }

phases:       # 阶段讲解，按时间排序；播放到该时刻时显示，开启“镜头跟随”时飞到 camera
  - { at, title, text, camera?, sources? }

sources:      # 至少一条，引用 content/sources.yaml 中的 id
  - { ref: kzzmzc, loc: { zh: 徐州会战·台儿庄战役, en: "Xuzhou Campaign: Tai'erzhuang" } }
```

`loc` 和 `publisher` 可以是普通字符串（如页码）或双语对象。

## 校验 · Validation

`pnpm validate` 检查：结构与必填字段、双语齐全、未知字段、日期合法、各时间点都在战役时间范围内、
路径与关键帧时间顺序、阵营与文献引用存在、id 不重复、界面文案中英一致。CI 中同样会运行。

`pnpm validate` checks structure, translations, unknown fields, valid dates within the battle period, chronological
order, references to sides and sources, duplicate ids and UI string parity. CI runs it on every pull request.

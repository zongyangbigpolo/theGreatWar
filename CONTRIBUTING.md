# 贡献指南 · Contributing

欢迎补充新的战役或修正史实！/ New battles and corrections are welcome!

## 新增一场战役 · Adding a battle

1. `pnpm new:battle 1815-waterloo` 生成模板 `content/battles/1815-waterloo.yaml`。
2. 按 [数据格式](docs/DATA_FORMAT.md) 填写；所属战争写在 `content/wars/` 并把战役 id 加入其 `battles` 列表，文献加入 `content/sources.yaml`。
3. `pnpm dev` 打开 <http://localhost:5173/?battle=1815-waterloo> 边改边看（修改 YAML 后重新运行 `pnpm compile` 并刷新页面）。
4. `pnpm check` 通过后提交 PR。

## 史料要求 · Sourcing

- 每场战役至少引用一部文献，关键阶段尽量在 `phases[].sources` 注明出处，写到章节或页码。
- 叙述文字请自己撰写，不要整段复制他人作品；内容以 CC BY-SA 4.0 发布。
- 部队位置和战线是示意，请以文献为依据概略绘制；存在争议的数字（如伤亡）注明分歧。
- 地名使用战役当时的名称，可在 `note` 中注明今地。

- Cite at least one work per battle and, where possible, per phase (chapter or page).
- Write narration in your own words; content is published under CC BY-SA 4.0.
- Positions and front lines are schematic but must follow the sources; note disputed figures.

## 代码 · Code

- `packages/core` 不得依赖任何地图引擎或 DOM，新增引擎请实现 `BattleRenderer` 接口并新建 `packages/renderer-<engine>`。
- 提交前运行 `pnpm check`；涉及界面或渲染时再运行 `pnpm build && pnpm e2e`。
- 新增界面文案需同时加入 `locales/zh.json` 和 `locales/en.json`。

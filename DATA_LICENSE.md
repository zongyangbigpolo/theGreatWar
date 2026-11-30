# Content license / 内容许可

The code in this repository is licensed under the [MIT License](LICENSE).

The battle content in `content/` (narrative text, place lists, movements, front lines and phase descriptions) is licensed under
[Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)](https://creativecommons.org/licenses/by-sa/4.0/).
You may share and adapt it, including commercially, as long as you give credit to the theGreatWar contributors and
license your changes under the same terms.

本仓库代码采用 [MIT 许可证](LICENSE)。`content/` 目录中的战役内容（叙述文字、地名、部队行动、战线与阶段说明）采用
[知识共享 署名-相同方式共享 4.0 国际许可协议（CC BY-SA 4.0）](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans)：
可自由分享和改编（包括商业用途），但须署名 theGreatWar 贡献者，并以相同协议发布改编内容。

Third-party components / 第三方组件:

- [CesiumJS](https://cesium.com/platform/cesiumjs/) — Apache License 2.0
- Elevation for terrain and hillshade: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED2010, ETOPO1 and other public sources), loaded at runtime
- Satellite imagery: [Sentinel-2 cloudless 2016](https://s2maps.eu) by EOX IT Services GmbH, CC BY 4.0 (contains modified Copernicus Sentinel data 2016), loaded at runtime
- Rivers and lakes (`content/basemap/hydro.json`, built by `pnpm hydro`): [Natural Earth](https://www.naturalearthdata.com/) 1:10m, public domain

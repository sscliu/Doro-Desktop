<p align="center">
  <img src="app/art/doro.png" width="88" height="88" alt="桃乐丝桌宠图标">
</p>

<h1 align="center">Doro Desktop</h1>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md" lang="en">English</a></p>

<p align="center">《胜利女神：妮姬》非官方 Windows / macOS 桌面大厅</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="docs/使用指南.md">使用指南</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a> ·
  <a href="sources/引用说明.md">素材来源</a>
</p>

<p align="center"> 把你喜欢的装饰大厅（与BGM）放到桌面！ </p>

## 实机演示

| 立绘互动 | 技能演出 | 动态壁纸 |
| :---: | :---: | :---: |
| [![桃乐丝的立绘与表情选择面板](docs/demo/portrait.png)](docs/demo/portrait.png) | [![小红帽的爆裂待机画面、台词气泡与重播按钮](docs/demo/burst.png)](docs/demo/burst.png) | [![诺伊尔和布兰的双人活动壁纸](docs/demo/event-wallpaper.png)](docs/demo/event-wallpaper.png) |
| 自由更换角色表情 | 播放你喜欢的爆裂动画&BGM | 以及动态壁纸！ |



<details>
<summary>操作示例（8 秒，无声）</summary>

![实录节选：调整立绘、蹲姿射击和菜单切换](docs/demo/interaction-preview.webp)
[▶ 完整演示](docs/demo/lobby-demo.mp4?raw=true) 
</details>

## 安装

**按需下载版（Lite）** 可从[源码构建](CONTRIBUTING.md#按需下载版lite)。首次打开即可离线体验拉毗、机库和《Good Day Commander》。只浏览列表不会下载其他立绘或演出。菜单里的「资源管理」支持分类下载、校验、清理和仅使用本地资源。以下 v1.0 链接仍为原有离线版。

**macOS 13 及以上** 可在原仓库[构建离线版](CONTRIBUTING.md#构建-macos-离线版)。基础版与 Windows 共用角色、背景、配音和点唱机素材。Mac 测试包采用本地签名，尚未公证。

以下下载器适用于 **Windows x64**，内含 Electron 运行环境。当前版本为 **1.0**。

| 安装内容        | 包含素材                                       | 分包下载量      |
| ----------- | ------------------------------------------ | ----------:|
| [基础大厅](https://github.com/sscliu/Doro-Desktop/releases/download/v1.0/Doro-Basic-Windows.zip)        | 404 项角色与时装立绘、战斗模型、背景、配音，以及 56 张专辑的 959 首曲目 | 约 10.3 GiB |
| [基础大厅 + 动态壁纸](https://github.com/sscliu/Doro-Desktop/releases/download/v1.0/Doro-Full-Windows.zip) | 基础大厅全部内容，加上活动壁纸、爆裂演出和珍藏品                   | 约 35.3 GiB |
1. **在线安装（Windows x64）**：前往 [Doro Desktop 1.0 下载页](https://github.com/sscliu/Doro-Desktop/releases/tag/v1.0)，选择对应版本下载器。解压下载器 ZIP 后，双击 `Install.cmd`。想先体验角色互动和点唱机，选基本版即可；动态壁纸可以之后补装。


## 功能

| 功能        | 操作与表现                                                           |
| --------- | --------------------------------------------------------------- |
| **角色互动**  | 和游戏中的大厅互动一样，点击触发角色互动与随机好感度台词，待机一段时间后触发待机台词。                     |
| **取景与桌宠** | 立绘可自由缩放拖动，为每套方案保留自己的构图。窗口顶边可切换透明桌宠模式（窗口缩小背景消失，仅保留角色立绘或者对应动态壁纸）。 |
| **蹲姿射击**  | 切至射击姿势后，可以欣赏角色射击，躲掩体与换弹动作，大部分角色都有射击和换弹音效。少部分由于数据库数据不足当前版本没有加入。  |
| **点唱机**   | 按专辑或曲名检索，把单曲或整张专辑加入播放列表，自定义顺序或随机播放。左下角唱片可随时暂停、切歌和调节音量。          |
| **动态壁纸**  | 收录 84 张活动或剧情大厅壁纸、21 件珍藏品和 236 段爆裂演出。爆裂结束后进入待机，可随时重播。            |

具体按键、存档位置、各语种收录范围及旧版演出说明见[使用指南](docs/使用指南.md)。

## 参与贡献

欢迎补充素材、校对译名和反馈播放问题。反馈时请写明程序版本、角色或时装、复现操作。提交资源时请附原始出处，便于维护者核对和署名。[贡献与构建指南](CONTRIBUTING.md) · [待补战斗音效](sources/战斗音效待办.md) · [爆裂实录征集](sources/征集爆裂大厅连续录像.md)

## 来源与致谢

感谢 PlumButa、NIKKE-DB、NKAS、GameKee、ArtHub 和参与归档的玩家。立绘与互动依托社区整理的 Spine 模型，点唱机采用 NKAS 的曲目与循环段资料，爆裂演出的实录另按角色列出提供者。[完整引用说明](sources/引用说明.md) · [逐项壁纸来源](sources/壁纸来源.md) · [原始链接索引（ZIP）](sources/公开来源索引.zip)

游戏角色、美术、音乐、配音及第三方实录归相应权利人所有。分发含第三方素材的版本时，请核对相应许可。随包运行库附带各自的许可文件。[Spine Runtimes 许可](app/vendor/SPINE-LICENSE.txt) · [NIKKE-DB 附带许可](app/vendor/NIKKE-DB-LICENSE.txt)

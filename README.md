<p align="center">
  <img src="app/art/doro.png" width="88" height="88" alt="桃乐丝桌宠图标">
</p>

<h1 align="center">Doro Desktop</h1>

<p align="center"><strong>简体中文</strong> · <a href="README.en.md" lang="en">English</a></p>

<p align="center">
  <a href="https://github.com/sscliu/Doro-Desktop/releases/latest"><img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square"></a>
  <a href="https://github.com/sscliu/Doro-Desktop/releases/tag/v1.0.1"><img alt="macOS · Apple silicon" src="https://img.shields.io/badge/macOS-Apple%20silicon-222222?style=flat-square&amp;logo=apple&amp;logoColor=white"></a>
  <a href="https://github.com/sscliu/Doro-Desktop/releases/latest"><img alt="最新正式版" src="https://img.shields.io/github/v/release/sscliu/Doro-Desktop?label=release&amp;style=flat-square"></a>
</p>

<p align="center">《胜利女神：妮姬》非官方跨平台桌面大厅<br>
把你喜欢的妮姬、动态壁纸和音乐带到桌面。</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="docs/使用指南.md">使用指南</a> ·
  <a href="#参与贡献">参与贡献</a> ·
  <a href="#来源与致谢">素材来源</a> ·
  <a href="#版权声明">版权声明</a>
</p>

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

按平台选择下表中的版本，展开 **Assets** 下载对应客户端。启动器内置 SR 拉毗、机库背景和《Good Day Commander》。

| 平台 | Lite 客户端 | 大小 | 启动方式 |
| --- | --- | ---: | --- |
| Windows x64 | [Doro-Desktop-1.0.2-Windows-x64-lite.zip](https://github.com/sscliu/Doro-Desktop/releases/tag/v1.0.2) | 217 MiB | 完整解压到新文件夹，双击 `Start.cmd` |
| macOS 13+ · Apple 芯片 | [Doro-Desktop-1.0.1-macOS-arm64-lite.dmg](https://github.com/sscliu/Doro-Desktop/releases/tag/v1.0.1) | 188 MiB | 打开镜像，将 Doro Desktop 拖入「应用程序」后启动 |

Windows v1.0.2 的 F11 和最大化按钮均保留任务栏。最大化时暂停大厅置顶，桌宠仍然置顶。[查看更新说明](docs/releases/v1.0.2.md)

> [!IMPORTANT]
> **从 v1.0 升级？** 旧版通用下载器和「检查更新」无法安装 Lite。请先退出旧版，再按上表手动安装。Lite 单独保存大厅方案，建议先保留旧版。

Mac 版仅做了本地签名，未经 Apple 公证，系统可能阻止打开。下载校验和首次打开的说明见[使用指南](docs/使用指南.md#安装轻量版)。

**浏览不消耗素材流量。** 头像、缩略图和专辑封面已内置。选用新角色、切换背景、播放演出或音乐时，程序从 GitHub 下载所需文件，校验后保存在本机。想提前备好素材，可在「资源管理」批量下载，或在点唱机下载整张专辑。

**无法访问 GitHub？** 可选[百度网盘 · Windows 完整离线版](docs/使用指南.md#baidu-full)。轻量版无需旧安装器和壁纸补丁，也无需手动下载素材 ZIP。

[按需下载与离线使用](docs/使用指南.md#按需下载与离线使用) · [更新客户端](docs/使用指南.md#更新客户端) · [从源码构建](CONTRIBUTING.md#构建轻量版)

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

Doro Desktop 基于 **Electron** 和 **JavaScript** 开发。Electron 负责桌面窗口、托盘和本地文件访问，JavaScript 负责大厅交互、音乐播放和素材下载。角色动画使用 Spine 渲染。

欢迎补充素材、校对译名和反馈播放问题。反馈时请写明程序版本、角色或时装、复现操作。提交资源时请附原始出处，便于维护者核对和署名。[贡献与构建指南](CONTRIBUTING.md) · [待补战斗音效](sources/战斗音效待办.md) · [爆裂实录征集](sources/征集爆裂大厅连续录像.md)

## 来源与致谢

感谢 PlumButa、NIKKE-DB、NKAS、GameKee、ArtHub 和参与归档的玩家。立绘与互动依托社区整理的 Spine 模型，点唱机采用 NKAS 的曲目与循环段资料，爆裂演出的实录另按角色列出提供者。[完整引用说明](sources/引用说明.md) · [逐项壁纸来源](sources/壁纸来源.md) · [原始链接索引（ZIP）](sources/公开来源索引.zip)

## 版权声明

Doro Desktop 是非官方粉丝项目，与 SHIFT UP 及《胜利女神：妮姬》的发行商无隶属关系，亦未获得其赞助或背书。

《胜利女神：妮姬》（GODDESS OF VICTORY: NIKKE）的角色、美术、模型、音乐、配音及影像等内容归 SHIFT UP 或相应权利人所有。第三方录像、代码及其他作品的权利归各自权利人所有。本项目不对上述内容另行授权。使用或转载前，请核对适用的许可，并在需要时向权利人取得授权。

[SHIFT UP 二次创作指引](https://policy.shiftup.co.kr/ip/en/index.html) · [Spine Runtimes 许可](app/vendor/SPINE-LICENSE.txt) · [NIKKE-DB 附带许可](app/vendor/NIKKE-DB-LICENSE.txt)

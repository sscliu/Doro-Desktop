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

在 [GitHub Releases](https://github.com/sscliu/Doro-Desktop/releases) 找到 **Lite 轻量版**，展开 **Assets**，只下载适合自己系统的一个文件。首次启动无需联网，内置拉毗原皮、机库和《Good Day Commander》。

| 平台 | v1.0.1 文件 | 大小 | 启动方式 |
| --- | --- | ---: | --- |
| Windows x64 | `Doro-Desktop-1.0.1-Windows-x64-lite.zip` | 217 MiB | 完整解压到新文件夹，双击 `Start.cmd` |
| macOS 13+ · Apple 芯片 | `Doro-Desktop-1.0.1-macOS-arm64-lite.dmg` | 188 MiB | 打开镜像，将 Doro Desktop 拖入「应用程序」后启动 |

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

欢迎补充素材、校对译名和反馈播放问题。反馈时请写明程序版本、角色或时装、复现操作。提交资源时请附原始出处，便于维护者核对和署名。[贡献与构建指南](CONTRIBUTING.md) · [待补战斗音效](sources/战斗音效待办.md) · [爆裂实录征集](sources/征集爆裂大厅连续录像.md)

## 来源与致谢

感谢 PlumButa、NIKKE-DB、NKAS、GameKee、ArtHub 和参与归档的玩家。立绘与互动依托社区整理的 Spine 模型，点唱机采用 NKAS 的曲目与循环段资料，爆裂演出的实录另按角色列出提供者。[完整引用说明](sources/引用说明.md) · [逐项壁纸来源](sources/壁纸来源.md) · [原始链接索引（ZIP）](sources/公开来源索引.zip)

游戏角色、美术、音乐、配音及第三方实录归相应权利人所有。分发含第三方素材的版本时，请核对相应许可。随包运行库附带各自的许可文件。[Spine Runtimes 许可](app/vendor/SPINE-LICENSE.txt) · [NIKKE-DB 附带许可](app/vendor/NIKKE-DB-LICENSE.txt)

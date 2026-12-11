# 参与维护 Doro Desktop

## 克隆后同步素材（Windows）

在仓库根目录运行以下命令（Python 3.11 或更高版本）。脚本从 `origin` 对应的 GitHub Release 获取与当前程序版本匹配的素材和 Windows 运行环境。默认基本版约 10.3 GiB，含动态壁纸的完整版约 35.3 GiB，运行期间请关闭大厅。

```powershell
python release/sync_assets.py
.\启动大厅.cmd
```

要获取完整版，运行 `python release/sync_assets.py --edition full`。基本版包含角色、背景、配音、战斗模型和完整音乐库。再次运行会跳过已同步的分包。需要修复的分包会重新写入其管理的素材，自己修改的素材请先另存。使用 fork 时可加 `--repo 原作者/仓库名`，已有发行分包时可加 `--offline "分包所在目录"`。对应版本的 Release 需要先发布。

角色、背景和曲目以 `app/catalog.json` 中的稳定 ID 关联。已有大厅存档会引用这些 ID，改译名或补语音时请保留 ID。提交改动时请写明上游页面、游戏版本、语言、角色或时装编号，以及你如何在大厅里验证它。来源记录在 [引用说明](sources/引用说明.md)。

单条改动可以用维护脚本操作。下例会导出一首歌及其专辑封面。编辑生成的 JSON，给新歌使用新编号，然后合并；修改已有编号时在 merge 后加 `--replace`。也可将单条 JSON、来源和实测结果附在社区 issue 中，交由维护者合并。

~~~powershell
python release/catalog_entry.py export music 8989001 song.json
python release/catalog_entry.py merge song.json
~~~

| 内容 | 从哪里开始 | 如何验收 |
| --- | --- | --- |
| 角色或时装 | 在 `characters` 里参考同一角色，填写独立 ID、code、dbId、模型、头像、四语名称、touch 和 idle 台词。每句按触发编号匹配配音和字幕。额外的掩体与瞄准模型按 dbId 登记在 `app/poses.json`，文件名来自固定版本的 NIKKE-DB。 | 检查立姿、脸部点选、缩放、待机、切换时装。两套战斗模型齐备后登记蹲姿。在 firingProfiles 按基础 code 登记该角色普攻的按压类型、蓄力时间和连发节奏，时装自动沿用。原声按角色或时装 code 存在 combatSounds（普通射击 fire、持续声 loop、依次播放的 reload 机械声）及 reloadLines（含独立 speech 编号、按语言配对的 voices 和 texts）。 |
| 背景 | 在 `backgrounds` 添加 ID、url、thumb、names 和 group。游戏大厅用 lobby，补充场景用 extra。 | 在基础版切换背景，切换语言，并重启检查方案。 |
| 音乐 | 在 `music` 添加唯一 ID、name、artist、album 和 loop。有独立前奏时填 intro，同时在 albums 里登记封面。 | 在基础版听过前奏和结尾，确认可以切到下一首，检查专辑和检索。 |
| 动态壁纸 | 活动与珍藏品在 events，爆裂在 bursts。登记来源及开场到待机的接点。 | 安装动态壁纸后测试播放、待机、重播，以及进出桌宠。 |

本地媒体按原始 URL 的 UTF-8 字节计算 SHA-256，文件名为哈希加 URL 路径的小写后缀，放在 `media/`。项目专用成片与特效使用 `/art/...`，对应 `app/art/`。构建器按目录条目引用分配资源，缺文件会报错。开发版首次打开未缓存的 URL 时可以下载，构建发行包前须准备好全部必装素材。运行 `python release/battle_models.py` 可按固定 Git 提交下载并核对全部掩体和瞄准模型。基础版必装战斗模型与全部音乐。

`app/stage.mjs` 负责 Spine 与相机，`portrait.mjs` 处理脸部几何与战斗模型路径，`cinema.mjs` 管理壁纸播放，`jukebox.mjs` 负责歌曲衔接与播放顺序。`range-trigger.mjs` 管理射靶的按压、蓄力、连发与取消。菜单与方案仍在 `ui.mjs`。Windows 托盘、音频会话和媒体协议在 `main.cjs`。音量合成器辅助程序的源码为 `release/AudioSession.cs`，可用 Windows .NET Framework 的 csc 编译为 `app/AudioSession.exe`。


## 按需下载版（Lite）

Windows 和 macOS 共用同一份索引。构建需要 Python 3.11+。轻量客户端内置拉毗原皮和大厅配音、机库、Good Day Commander、操作反馈、全部头像、缩略图和专辑封面。首次选中其他角色时获取立绘和当前语种配音，切换姿势再取相应素材。背景和演出在应用时下载，曲目在播放时下载。整张专辑也可以手动下载。

### 首次建立索引

在仓库外准备同一版本的完整发行目录，包含 `doro-release.json` 和清单中所有 actor、battle、music、walls ZIP。Windows 打包还需要 `runtime.zip`。以 v1.0 为例：

```sh
python3.12 release/lite.py --release ../Doro-release --repo sscliu/Doro-Desktop --output ../v1.0-index
python3.12 release/build_macos.py --lite ../v1.0-index --output ../Mac-Lite --dmg
python3.12 release/build_windows_lite.py --lite ../v1.0-index --release ../Doro-release --output ../Windows-Lite.zip
```

保留输出的 `asset-index.json.gz` 和 `starter/` 供下次更新使用。索引和首发素材已经嵌入客户端，无需额外的在线索引服务。初次建索引检查 ZIP 整包哈希、读取本地文件头和内容，并为每个文件记录版本标签、ZIP 名、字节偏移、长度和 SHA-256。只支持未加密的 ZIP_STORED 媒体。应用仅接受匹配范围的 HTTP 206 响应，逐文件校验后才写入缓存。网络代理必须支持 Range。

### 更新游戏内容

1. 保持旧版标签和附件可访问。更新目录与素材，保留角色、时装、曲目 ID。新文件和修改后的文件放在源码对应的 `app/art/` 或 `media/`。未准备在本地的旧文件会继续引用旧版。替换同路径文件时，先确认本地确为希望发布的版本。
2. 选用新的版本标签，运行下列命令。每次更新使用最新一次输出作为 `--previous`。

```sh
python3.12 release/lite.py --previous ../v1.0-index --tag v1.1 --repo sscliu/Doro-Desktop --output ../v1.1-index
```

3. 构建器按内容哈希复用旧文件。新内容按角色时装、专辑、背景、活动和共用素材分别生成 ZIP，超过约 1,500 MiB 自动拆分。共享素材只分配一次。角色包里即使同时有配音和演出，选取立绘也只传输被选中的文件。无素材变动时没有新增 ZIP。添加或移除条目可能改变后续偏移，切勿在旧标签下覆盖 ZIP。
4. 将版本号与正式发布计划对齐，用新索引目录重新构建两个客户端。将**本次新生成的 ZIP** 和客户端放在指定标签的 GitHub Release 下。新客户端内置累计索引，缓存按内容哈希跨版本复用。旧客户端继续使用各自内置目录，不会自动发现新内容。若要让旧 Windows 安装器继续更新，应另保留其完整清单及兼容的分包。
5. 发行前运行 `node --test tests/assets.test.cjs`（Node 22+），再用空白配置验证首次启动、断网、切换角色、点唱机和视频。Mac 使用本地签名，发布前需另行签名、公证并核实素材许可。

## 构建 macOS 离线版

需要 macOS 13 或以上、Command Line Tools、Python 3.11+ 和 Git。下例使用 Python 3.12，在仓库根目录执行。基础版需要为源码素材和应用各留约 11 GiB 空间。首次构建还需联网下载 Electron。

```sh
python3.12 release/sync_assets.py --edition basic
python3.12 release/build_macos.py --output ../Doro-macOS
open "../Doro-macOS/Doro Desktop.app"
```

同步脚本在 Mac 上跳过 Windows 运行环境，复用同版本的角色、战斗和音乐分包。已有分包可加 `--offline "/分包目录"`。构建脚本会按目录检查素材，验证 Electron 压缩包的 SHA-256，打包后进行本地签名和验证。默认使用本机架构，也可传入 `--arch arm64` 或 `--arch x64`。完整版需在同步和构建两条命令中都指定 `--edition full`。输出位置应在仓库外，构建器不会覆盖已有应用。

如需分卷，在构建命令后加 `--dmg`，并为基础版镜像及临时文件另留约 25 GiB。将同一版本的 `.dmg`、全部 `.dmgpart` 和 `SHA256SUMS.txt` 放在同一目录，在该目录执行 `shasum -a 256 -c SHA256SUMS.txt`。校验通过后双击第一份 `.dmg`，将应用拖入 Applications。构建脚本仅用于本地签名。公开分发前应使用 Developer ID 签名并公证，同时确认第三方素材的分发许可。

验收时断开网络，确认角色和背景出现，点击角色检查字幕与配音。切换大厅、播放和暂停音乐，进入桌宠后退出并重启，检查是否恢复原方案与窗口位置。Mac 离线版不调用 Windows 安装器，更新时退出并替换应用即可，存档位于 `~/Library/Application Support/NikkeOutpostLobby`。

## 构建 Windows 发行包

准备好完整的 `runtime/`、`media/` 和 `app/art/` 后，在工程根目录用 Python 3.11 或以上版本运行。输出目录须在工程外，且为空目录或新目录。

```powershell
python release/build.py --output ..\Doro-release
.\release\Doro-Setup.ps1 -Offline ..\Doro-release -Edition characters -InstallRoot ..\Doro-test-base
.\release\Doro-Setup.ps1 -Offline ..\Doro-release -Edition full -InstallRoot ..\Doro-test-full
```

用独立安装目录分别验收基础版和含壁纸版。检查壁纸入口是否与安装选择一致，重启后是否保留已有方案，以及角色和音乐能否离线加载。

公开发布时，在构建命令中加入 `--repo OWNER/REPO`，使用与 `app/package.json` 对应的版本标签创建 GitHub Release，将构建输出全部作为附件上传。安装器读取 `doro-release.json`，校验并复用已下载的分包。分享整包前请核实游戏素材和第三方录像的再分发许可。[GitHub Releases 文档](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

## 社区待办

- 补充角色或时装的射击声与换弹机械声。[音效清单](sources/战斗音效待办.md)
- 为旧版爆裂演出补充从开场持续到大厅待机的同一段实录。[录像征集](sources/征集爆裂大厅连续录像.md)

## 制作便携分卷

先用 `release/build.py` 生成发行分包，再用 Python 3.11+ 和 7-Zip 分别执行以下命令。每个输出目录包含可独立解压运行的完整版本及逐卷 SHA-256。

```powershell
python release/build_portable.py --release "发行分包" --edition basic --output "便携版/基本版"
python release/build_portable.py --release "发行分包" --edition full --output "便携版/完整版"
```

# 参与维护 Doro Desktop

[构建轻量版](#构建轻量版) · [更新素材](#更新素材) · [发布前检查](#发布前检查) · [贡献内容](#贡献内容) · [制作便携分卷](#制作便携分卷)

普通用户请看[使用指南](docs/使用指南.md)。GitHub 以 **Lite** 为主要发行方式，Windows 与 macOS 共用一份累计索引。百度网盘保留独立的 Windows 完整离线版。

## 版本与文件放在哪里

| 位置 | 内容 | 何时更新 |
| --- | --- | --- |
| Git | 源码、`app/catalog.json`、`app/poses.json`、[压缩索引](release/index/asset-index.json.gz) | 目录或素材发生变化时，连同新索引一起提交。仅改界面可复用原索引。 |
| 维护者本机，仓库外 | 每次构建的 `asset-index.json.gz` 与 `starter/`、运行环境、客户端和待上传分包 | 备份已发布版本的构建输入。不要把运行环境、素材目录或发布包加入 Git。 |
| GitHub Releases | 每版两个 Lite 客户端、`SHA256SUMS.txt` 和本次新增的素材 ZIP | 按发布批次建新标签，历史标签及被索引引用的附件必须保持原样。 |
| 百度网盘 | Windows 完整离线版的全部分卷、校验文件和解压说明 | 可独立更新，注明版本。 |

`app/package.json` 的 `version` 是客户端版本，`assetVersion` 是旧版离线同步所用的完整清单版本。以 **v1.0.1** 为例，客户端使用 **v1.0** 的 96 个素材包，共 21,075 个文件。仅发布两个客户端和一个校验文件即可，保留 v1.0 的原始附件。不要把旧版 `doro-release.json` 复制到新版充当更新清单。旧 Windows 安装器的「检查更新」要求最新 Release 含兼容清单，切换为纯 Lite 后可能报错，请在发布说明里引导用户手动安装 Lite。

### 为什么提交索引

`release/index/asset-index.json.gz` 保存当前目录对应的完整映射，Git 历史保存旧版。构建脚本把指定构建目录的索引嵌入客户端 `app/asset-index.json.gz`，并将打包后的目录标记为 `lite`。请勿直接把索引放进源码的 `app/`。用户无需单独下载索引，也不会在启动时读取 Git 分支或查询最新标签。

每个文件对应 `[标签/ZIP名, 字节偏移, 长度, SHA-256]`。客户端从指定的 Release 按范围读取文件，要求返回准确的 HTTP 206 和 `Content-Range`，通过校验后按内容哈希缓存。重打旧 ZIP 可能改变偏移、总长度或内容，导致已发出的客户端无法下载。即使以后不再提供旧下载器，也要保留这些素材包。

## 构建轻量版

在仓库根目录执行，使用 Python 3.11+。以下以 macOS 和 Python 3.12 为例，Windows 可将 `python3.12` 换为 `python`。所有输出使用仓库外的新目录。

1. **准备索引和内置素材。** 已有对应的构建目录时直接复用，下文称为 `../lite-input`。全新克隆可下载与当前索引匹配的 Windows Lite ZIP，在任意平台运行以下命令，无需启动 Windows。恢复脚本只提取目录选中的文件，使用仓库里的索引验证每个文件，并检查目录和姿势表的哈希。先恢复，再开始改目录。

```sh
python3.12 release/restore_starter.py --client ../Doro-Desktop-1.0.1-Windows-x64-lite.zip --output ../lite-input
```

2. **准备运行环境。** Windows 打包只需从 [v1.0](https://github.com/sscliu/Doro-Desktop/releases/tag/v1.0) 下载 [doro-release.json](https://github.com/sscliu/Doro-Desktop/releases/download/v1.0/doro-release.json) 和 [runtime.zip](https://github.com/sscliu/Doro-Desktop/releases/download/v1.0/runtime.zip)，放进 `../Doro-release/`。脚本根据清单校验运行环境。Mac 打包需 macOS、Command Line Tools 和 Git，脚本自动下载并校验 Electron。

3. **构建两个客户端。** 先核对 `app/package.json` 中的 `version` 和输出文件名。仅改代码时不必重建素材包。如有素材或目录改动，请先按下一节生成新输入，将两条命令的 `--lite` 都换成新的目录。

```sh
python3.12 release/build_windows_lite.py --lite ../lite-input --release ../Doro-release --output ../publish/Doro-Desktop-1.0.2-Windows-x64-lite.zip
python3.12 release/build_macos.py --lite ../lite-input --arch arm64 --output ../Mac-Lite --dmg
cp ../Mac-Lite/Doro-Desktop-1.0.2-macOS-arm64-lite/*.dmg ../publish/
```

### 没有可恢复的客户端时

首次建立 v1.0 基线才需要完整读取约 35 GiB。使用与当时清单一致的目录及姿势表，在 `../Doro-release/` 准备 `doro-release.json` 和全部 actor、battle、music、walls ZIP，执行以下命令。脚本检查整包 SHA-256，读取未加密、未压缩的 ZIP 条目，计算每个文件的偏移和哈希，并提取内置素材。后续增量已有自己的标签，不能只靠 v1.0 分包恢复新增内容。

```sh
python3.12 release/lite.py --release ../Doro-release --repo sscliu/Doro-Desktop --output ../lite-input
```

## 更新素材

**按更新批次建标签，批次内按内容分类。** 例如一次活动新增一套时装、两首同专辑歌曲和一张背景，只上传本次新增或改变的素材，旧音乐和旧背景仍从原标签读取。无需每次重新打一个全量包，也无需每首歌曲单独占一个附件。

1. 保留上一版的索引和 `starter/`。先在干净的工作目录更新目录、姿势表及素材，保留已有 ID。新文件和替换文件按原路径放入 `app/art/` 或 `media/`。本地没有的旧文件会沿用旧记录，本地存在的文件会重新计算哈希。注意排除残留的旧素材，尤其是同路径的替换文件。
2. 选定未使用过的正式标签。以下用 `v1.1` 举例，`--previous` 指向上一次发布的完整构建输入。只改名称或目录也要重新生成索引。

```sh
python3.12 release/lite.py --previous ../lite-input --tag v1.1 --repo sscliu/Doro-Desktop --output ../v1.1-index
```

3. 核对新目录中的 ZIP。生成器复用已有哈希，新内容按角色与时装、专辑、背景、活动和共用素材归组，约 1,500 MiB 分卷。没有素材变化时生成零个 ZIP。若输出数量或大小异常，先排查本地文件，再从旧输入重新生成。不要手工调整生成的 ZIP。
4. 将 `version` 更新到对应版本，用 `../v1.1-index` 构建两端。把新索引复制到 `release/index/asset-index.json.gz`，与目录改动一并测试、提交。将本次新产生的素材 ZIP 一并放入新发布目录。保留 `../v1.1-index` 供下次作为 `--previous`。
5. 正式发布使用与 `--tag` 完全相同的标签。发布后在空缓存中各选择一个新内容和一个旧内容，验证可以跨版本下载。旧客户端继续使用自己的目录，用户更新客户端后才能看到新增内容。

## 发布前检查

- 在项目根目录运行 `python3.12 tests/test_lite.py` 和 `node --test tests/assets.test.cjs`（Node 22+）。确认构建输入中的索引与 Git 中的文件逐字节相同，例如 `cmp ../lite-input/asset-index.json.gz release/index/asset-index.json.gz`。
- 用空白配置断网启动，确认拉毗、机库和《Good Day Commander》可用。联网后测试新角色、切换语种、播放音乐及壁纸，重启并验证缓存、取消与离线模式。
- 仅在空的发布目录汇总当前版本的客户端和新增 ZIP。Mac 构建目录里的校验清单只涵盖镜像，应重新生成覆盖所有附件的校验文件。以下命令在 macOS 上运行。

```sh
cd ../publish
shasum -a 256 *.zip *.dmg > SHA256SUMS.txt
shasum -a 256 -c SHA256SUMS.txt
```

- 核对两份 README 的版本、文件名和网盘入口。核实素材再分发许可。Mac 构建脚本使用本地签名，未经公证，若改用 Developer ID 签名与公证，应在生成最终校验文件前完成。
- 仅上传发布目录内的文件。不要上传 `starter/`、独立索引、临时构建目录或旧版安装器。保留历史素材和构建输入。

<a id="windows-v101"></a>

### v1.0.1 Windows 验收

Windows 11 x64 轻量版验收通过。已验证全新解压启动、联网下载、离线缓存、角色互动和点唱机。96 个素材分包中的 21,075 个文件均通过校验，959 首曲目均能起播，236 套爆裂开场与待机视频均通过软件解码和衔接测试。

桑迪爆裂在初测中出现过停顿，维护者下载全部资源后实机复测未再遇到。另有 24 套 Spine 图集的标称尺寸与 PNG 不同，目前没有确认的显示异常。两项均留作观察，不阻塞本版验收。

## 贡献内容

角色、背景和曲目以 `app/catalog.json` 中的稳定 ID 关联。已有大厅存档会引用这些 ID，改译名或补语音时请保留 ID。提交改动时请写明上游页面、游戏版本、语言、角色或时装编号，以及你如何在大厅里验证它。来源记录在 [引用说明](sources/引用说明.md)。

单条改动可以用维护脚本操作。下例会导出一首歌及其专辑封面。编辑生成的 JSON，给新歌使用新编号，然后合并；修改已有编号时在 merge 后加 `--replace`。也可将单条 JSON、来源和实测结果附在社区 issue 中，交由维护者合并。

~~~powershell
python release/catalog_entry.py export music 8989001 song.json
python release/catalog_entry.py merge song.json
~~~

| 内容 | 从哪里开始 | 如何验收 |
| --- | --- | --- |
| 角色或时装 | 在 `characters` 里参考同一角色，填写独立 ID、code、dbId、模型、头像、四语名称、touch 和 idle 台词。每句按触发编号匹配配音和字幕。额外的掩体与瞄准模型按 dbId 登记在 `app/poses.json`，文件名来自固定版本的 NIKKE-DB。 | 检查立姿、脸部点选、缩放、待机、切换时装。两套战斗模型齐备后登记蹲姿。在 firingProfiles 按基础 code 登记该角色普攻的按压类型、蓄力时间和连发节奏，时装自动沿用。原声按角色或时装 code 存在 combatSounds（普通射击 fire、持续声 loop、依次播放的 reload 机械声）及 reloadLines（含独立 speech 编号、按语言配对的 voices 和 texts）。 |
| 背景 | 在 `backgrounds` 添加 ID、url、thumb、names 和 group。游戏大厅用 lobby，补充场景用 extra。 | 在轻量版切换背景，切换语言，并重启检查方案。 |
| 音乐 | 在 `music` 添加唯一 ID、name、artist、album 和 loop。有独立前奏时填 intro，同时在 albums 里登记封面。 | 在轻量版听过前奏和结尾，确认可以切到下一首，检查专辑和检索。 |
| 动态壁纸 | 活动与珍藏品在 events，爆裂在 bursts。登记来源及开场到待机的接点。 | 应用壁纸后测试播放、待机、重播，以及进出桌宠。 |

本地媒体按原始 URL 的 UTF-8 字节计算 SHA-256，文件名为哈希加 URL 路径的小写后缀，放在 `media/`。项目专用成片与特效使用 `/art/...`，对应 `app/art/`。构建器按目录条目引用分配资源，缺文件会报错。开发版首次打开未缓存的 URL 时可以下载，重建完整离线包前须准备好全部必装素材。运行 `python release/battle_models.py` 可按固定 Git 提交下载并核对全部掩体和瞄准模型。

`app/stage.mjs` 负责 Spine 与相机，`portrait.mjs` 处理脸部几何与战斗模型路径，`cinema.mjs` 管理壁纸播放，`jukebox.mjs` 负责歌曲衔接与播放顺序。`range-trigger.mjs` 管理射靶的按压、蓄力、连发与取消。菜单与方案仍在 `ui.mjs`。托盘、音频会话和媒体协议在 `main.cjs`。音量合成器辅助程序的源码为 `release/AudioSession.cs`，可用 Windows .NET Framework 的 csc 编译为 `app/AudioSession.exe`。

`app/assets.cjs` 负责分段下载、校验和缓存，`app/library.mjs` 将界面选择映射到文件集合。修改后请在轻量版中验证浏览列表、首次选择、断网重用与取消下载。

## 离线开发与旧版工具

以下命令用于本地离线开发、旧版安装器和网盘分卷。日常发布轻量版可跳过。

### 克隆后同步素材（Windows）

在仓库根目录运行以下命令（Python 3.11 或更高版本）。脚本从 `origin` 对应的 GitHub Release 获取`assetVersion` 指定的素材和 Windows 运行环境。默认基本版约 10.3 GiB，含动态壁纸的完整版约 35.3 GiB，运行期间请关闭大厅。

```powershell
python release/sync_assets.py
.\启动大厅.cmd
```

要获取完整版，运行 `python release/sync_assets.py --edition full`。基本版包含角色、背景、配音、战斗模型和完整音乐库。再次运行会跳过已同步的分包。需要修复的分包会重新写入其管理的素材，自己修改的素材请先另存。使用 fork 时可加 `--repo 原作者/仓库名`，已有发行分包时可加 `--offline "分包所在目录"`。此脚本只认识完整分包清单，无法同步后续 Lite 增量包。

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

## 旧版 Windows 离线分包

准备好完整的 `runtime/`、`media/` 和 `app/art/` 后，在工程根目录用 Python 3.11 或以上版本运行。输出目录须在工程外，且为空目录或新目录。

```powershell
python release/build.py --output ..\Doro-release
.\release\Doro-Setup.ps1 -Offline ..\Doro-release -Edition characters -InstallRoot ..\Doro-test-base
.\release\Doro-Setup.ps1 -Offline ..\Doro-release -Edition full -InstallRoot ..\Doro-test-full
```

用独立安装目录分别验收基础版和含壁纸版。检查壁纸入口是否与安装选择一致，重启后是否保留已有方案，以及角色和音乐能否离线加载。

仅在单独维护旧版安装器时，才在构建命令中加入 `--repo OWNER/REPO`，使用与 `app/package.json` 对应的版本标签创建 GitHub Release，将构建输出全部作为附件上传。安装器读取 `doro-release.json`，校验并复用已下载的分包。分享整包前请核实游戏素材和第三方录像的再分发许可。[GitHub Releases 文档](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)

## 社区待办

- 补充角色或时装的射击声与换弹机械声。[音效清单](sources/战斗音效待办.md)
- 为旧版爆裂演出补充从开场持续到大厅待机的同一段实录。[录像征集](sources/征集爆裂大厅连续录像.md)

## 制作便携分卷

百度网盘保留 Windows 完整离线版，分享地址在[使用指南](docs/使用指南.md#baidu-full)的 `BAIDU_FULL_URL` 标记处维护。保留原始分卷、校验文件和解压说明，另外提供最新累计补丁和对应校验文件。每批使用独立目录，避免同名校验文件互相覆盖。先上传并验证网盘文件，再发布引用它的 GitHub Release。

### 和 Lite 一起生成完整版累计补丁

网盘用户只需保留 **v1.0 原始整包和最新一份累计补丁**。已打过中间补丁的用户也可以直接更新。维护者需要保留 Git 发布标签、上一版 Lite 构建目录和上一份完整版补丁 ZIP。v1.0 分卷对应的首个 Lite 索引是 `v1.0.1`，后续只更新客户端时保持 `app/package.json` 的 `assetVersion` 为 `1.0`。

下面用将来的 **v1.0.3** 举例。先把新增或修改的角色、背景、壁纸、歌曲及配套缩略图等放到原路径 `app/art/` 或 `media/`，更新 `app/catalog.json`，涉及战斗姿势时同步修改 `app/poses.json`。把客户端 `version` 改为 `1.0.3`，确认本地有原版和各中间版本的 Git 标签。沿用「更新素材」的流程，把原来的索引生成命令换成下面这一条。

```powershell
python release/lite.py --previous "../1.0.2/build/lite-input" --tag v1.0.3 --repo sscliu/Doro-Desktop --output "../1.0.3/build/lite-input" --previous-patch "../1.0.2/百度网盘/Doro-Desktop-1.0.2-Windows-x64-Full-Patch.zip" --full-patch "../1.0.3/百度网盘/Doro-Desktop-1.0.3-Windows-x64-Full-Patch.zip"
```

路径按实际发行目录调整。新 Lite 构建目录包含累计索引、内置文件和本次 GitHub 所需的新增素材分包。仍需按上文打包 Lite 客户端，复制新索引到 `release/index/`，将索引和对应目录一起提交并打标签。网盘 ZIP 放在 Lite 构建目录外，单独上传。

**已有本次 Lite 索引时**，可用下面的命令单独构建或重试网盘补丁。若不传 `--lite`，默认读取仓库里的索引。没有历史素材变动时可省略 `--previous-patch`。

```powershell
python release/build_full_patch.py --baseline v1.0.1 --lite "../1.0.3/build/lite-input" --previous-patch "../1.0.2/百度网盘/Doro-Desktop-1.0.2-Windows-x64-Full-Patch.zip" --output "../1.0.3/百度网盘/Doro-Desktop-1.0.3-Windows-x64-Full-Patch.zip"
Get-FileHash "../1.0.3/百度网盘/*.zip" -Algorithm SHA256
python tests/test_full_patch.py
python tests/test_full_assets.py
node tests/windows-window.cjs "../Doro Desktop Lite 1.0.1/runtime/electron.exe"
```

- **差异计算**。以原始分卷对应的索引为基准，读取当前分支已合并的中间版本标签及上次补丁清单。按路径和 SHA-256 比对，包含新增、改变及从中间版改回的文件。相同内容只存一份。补丁还包含客户端脚本、HTML、CSS、`full` 目录、版本和姿势表。
- **缺少素材**。构建器只读取本地文件，可重复传入 `--assets` 指向以前的 Lite 构建目录、包含 `app/art` 和 `media` 的素材根目录或本地分包目录。若找不到匹配内容，按报错补齐文件后重跑单独构建命令。缺件、校验失败或索引与目录不一致时不会留下可发布的半成品。
- **安装与回退**。新补丁沿用 `Update.cmd` 和 `Restore.cmd`。安装时跳过内容相同的素材，遇到未知版本的同名素材会停止。被替换的旧文件保存在各补丁自己的 `backup` 中。还原时会恢复旧文件、移除本次新增文件。下架素材只从目录移除，保留磁盘上的旧文件。多次回退按从新到旧的顺序执行。

用原版便携目录的副本验证安装、重复安装、还原、再次安装、离线启动和窗口切换。确认 Lite、错误目录和损坏文件均被拒绝。保留原始包与补丁，更新网盘首页说明，列出适用分卷、目标版本、安装步骤和回退方法。GitHub Lite 仍使用独立 ZIP，不让用户混装。

### 需要重新制作完整分卷时

补丁不更新 Electron、原生组件、`vendor` 和启动器。这些依赖或安装目录结构发生变化时，发布新的整套分卷。累计补丁过大时也可重新制作整包。旧版保留到新包验收完成，避免替换旧版的单个分卷。

准备新整包时先用 `release/build.py` 生成完整发行分包，再用 Python 3.11+ 和 7-Zip 执行以下命令，生成可独立解压运行的完整版及逐卷 SHA-256。

```powershell
python release/build_portable.py --release "发行分包" --edition full --output "便携版/完整版"
```

上传前用全部分卷试解压，断网运行 `启动大厅.cmd`，确认互动、点唱机和动态壁纸可用。上传所有分卷、校验文件和解压说明，避免混用不同版本的分卷。

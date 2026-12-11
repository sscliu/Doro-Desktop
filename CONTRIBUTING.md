# 参与维护 Doro Desktop

## 克隆后同步素材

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

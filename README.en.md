<p align="center">
  <img src="app/art/doro.png" width="88" height="88" alt="Dorothy desktop companion icon">
</p>

<h1 align="center">Doro Desktop</h1>

<p align="center"><a href="README.md" lang="zh-CN">简体中文</a> · <strong>English</strong></p>

<p align="center">An unofficial Windows and macOS desktop lobby for <em>GODDESS OF VICTORY: NIKKE</em></p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="docs/使用指南.md">User guide (中文)</a> ·
  <a href="#contributing">Contributing</a> ·
  <a href="#credits-and-sources">Credits and sources</a>
</p>

<p align="center">Bring your favorite lobby to your desktop, soundtrack and all!</p>

## See it in action

| Character interactions | Burst animations | Live wallpapers |
| :---: | :---: | :---: |
| [![Dorothy with the expression picker open](docs/demo/portrait.png)](docs/demo/portrait.png) | [![Red Hood after her Burst, with a dialogue bubble and replay button](docs/demo/burst.png)](docs/demo/burst.png) | [![Noir and Blanc on an event lobby wallpaper](docs/demo/event-wallpaper.png)](docs/demo/event-wallpaper.png) |
| Pick a facial expression. | Replay a Burst with your favorite music. | Set an event scene as your lobby. |

<details>
<summary>Watch an 8-second demo (no sound)</summary>

![Moving a character, firing from cover, and switching menus](docs/demo/interaction-preview.webp)

[▶ Watch the full demo](docs/demo/lobby-demo.mp4?raw=true)
</details>

## Installation

Find **Lite** on [GitHub Releases](https://github.com/sscliu/Doro-Desktop/releases), expand **Assets**, and download one file for your platform. You can start offline with Rapi in her original outfit, the Hangar, and “Good Day Commander”.

| Platform | v1.0.1 file | Size | How to start |
| --- | --- | ---: | --- |
| Windows x64 | `Doro-Desktop-1.0.1-Windows-x64-lite.zip` | 217 MiB | Extract the entire ZIP into a new folder and double-click `Start.cmd`. |
| macOS 13+ · Apple silicon | `Doro-Desktop-1.0.1-macOS-arm64-lite.dmg` | 188 MiB | Open the disk image, drag Doro Desktop to Applications, then launch it. |

The Mac app is ad-hoc signed and has not been notarized by Apple. macOS may block it. See the [installation and checksum guide (中文)](docs/使用指南.md#安装轻量版).

**Browse offline.** Portrait thumbnails, scene previews, and album covers are included. When you select a character or background, play a scene, or listen to a track, Lite fetches the files it needs from GitHub, verifies them, and caches them locally. To prepare for offline use, open **Downloads** or download an entire album in the jukebox.

**Trouble reaching GitHub?** See the [full offline Windows edition on Baidu Netdisk](docs/使用指南.md#baidu-full). Lite needs no legacy installer, wallpaper add-on, or manual asset downloads.

[Offline use (中文)](docs/使用指南.md#按需下载与离线使用) · [Updating Lite (中文)](docs/使用指南.md#更新客户端) · [Build from source (中文)](CONTRIBUTING.md#构建轻量版)

## Features

| Feature | What you can do |
| --- | --- |
| Character interactions | Click a Nikke to trigger an animation and a random bond voice line. Leave her idle for a while to hear an idle line. |
| Framing and desktop companion | Drag or zoom a portrait and save the framing for each lobby. Use the control at the top of the window to switch to a smaller, transparent companion window showing just the character or the selected live wallpaper. |
| Firing from cover | Switch to the combat pose to see the character take cover, fire, and reload. Most characters have firing and reload sounds. Some sounds are missing from the available sources. |
| Jukebox | Search by album or track, add individual songs or whole albums to a playlist, and choose a custom order or shuffle. Use the record player in the lower-left corner to pause, skip tracks, or adjust the volume. |
| Live wallpapers | Choose from 84 event and story wallpapers, 21 Favorite Item scenes, and 236 Burst animations. Each Burst continues into its idle scene and can be replayed. |

The [user guide (in Chinese)](docs/使用指南.md) covers controls, save locations, voice coverage by language, and notes on older animations.

## Contributing

Contributions are welcome, including missing assets, name corrections, and playback bug reports. For a bug report, include the app version, the character or costume, and the steps to reproduce it. When contributing an asset, link its original source so maintainers can verify it and credit its creator.

The [build and contribution guide](CONTRIBUTING.md), [list of missing combat sounds](sources/战斗音效待办.md), and [request for Burst-to-lobby recordings](sources/征集爆裂大厅连续录像.md) are available in Chinese.

## Credits and sources

Thanks to PlumButa, NIKKE-DB, NKAS, GameKee, ArtHub, and the players who archived these materials. Character interactions use community-archived Spine models. The jukebox uses track and loop data from NKAS. Contributors of in-game Burst footage are credited by character.

[Source credits (in Chinese)](sources/引用说明.md) · [Wallpaper sources (in Chinese)](sources/壁纸来源.md) · [Original source links (ZIP)](sources/公开来源索引.zip)

Game characters, artwork, music, voice recordings, and third-party footage belong to their respective rights holders. Check the applicable permissions before redistributing a build that includes third-party assets. Bundled runtimes include their own license files.

[Spine Runtimes license](app/vendor/SPINE-LICENSE.txt) · [License included with NIKKE-DB](app/vendor/NIKKE-DB-LICENSE.txt)

const words={
 installWalls:["补装动态壁纸","Add animated wallpapers","動く壁紙を追加","라이브 배경화면 추가"],
 panAim:["拖动立绘（射击时也可用右键拖动）","Move portrait (also drag with the right mouse button)","立ち絵を移動（右ドラッグでも移動）","일러스트 이동 (오른쪽 드래그로도 이동)"],
 fireAuto:["按住连发","Hold to fire","長押しで連射","길게 눌러 연사"],
 fireRelease:["按住蓄力，松开发射","Hold to charge, release to fire","長押しでチャージ、離して発射","길게 눌러 충전, 떼면 발사"],
 fireChargeAuto:["蓄满后按住连发","Hold through the charge to fire continuously","長押しでチャージ後に連射","길게 눌러 완충 후 연사"],
 create:["新建大厅", "New lobby", "ロビーを追加", "로비 추가"],
 queue:["播放列表", "Playlist", "プレイリスト", "재생 목록"],
 order:["顺序播放", "In order", "順番に再生", "순서대로"],
 shuffle:["列表随机", "Shuffle playlist", "リストをシャッフル", "목록 셔플"],
 allRandom:["全曲随机", "Shuffle library", "全曲シャッフル", "전체 셔플"],
 albumAdd:["添加整张专辑", "Add album", "アルバムを追加", "앨범 추가"],
 masterMute:["全部静音", "Mute all audio", "すべて消音", "전체 음소거"],
 musicMute:["音乐静音", "Mute music", "BGM消音", "음악 음소거"],
 cover:["蹲姿 / 射靶", "Take cover / targets", "遮蔽・射撃", "엄폐 / 표적"],
 stand:["返回立姿", "Stand up", "立ち絵に戻る", "일어서기"],
 natural:["自然", "Natural", "通常", "기본"],
 missingPack:["未安装此资源包", "Pack not installed", "未インストール", "팩 미설치"],
 pausePlay:["播放 / 暂停", "Play / pause", "再生・一時停止", "재생 / 일시정지"],
 prevSong:["上一首", "Previous track", "前の曲", "이전 곡"],
 nextSong:["下一首", "Next track", "次の曲", "다음 곡"],
 fold:["收起 / 展开唱片", "Collapse / expand player", "プレイヤー開閉", "플레이어 접기 / 펼치기"],
 target:["射靶", "Hit the target", "ターゲット", "표적"],

 legacyRecording:["旧版演出","Legacy animation","旧版演出","이전 버전 연출"],
 recordingPending:["待补完整录像","Awaiting full recording","全編録画待ち","전체 녹화본 대기 중"],
 actorZoom:["立绘缩放","Character zoom","立ち絵の拡大率","캐릭터 확대"],resetView:["还原全身居中","Reset framing","全身を中央に戻す","전신을 중앙에 맞추기"],
 checkUpdate:["检查更新","Check for updates","更新を確認","업데이트 확인"],checking:["正在检查…","Checking…","確認中…","확인 중…"],upToDate:["已是最新版本","Up to date","最新版です","최신 버전입니다"],noRepository:["尚未绑定发布仓库","Release repository not configured","配布元が未設定です","배포 저장소 미설정"],installUpdate:["下载并安装更新","Download and install update","更新をダウンロードして適用","업데이트 다운로드 및 설치"],installerOpen:["已打开更新窗口","Update window opened","更新画面を開きました","업데이트 창을 열었습니다"],updateError:["更新失败","Update failed","更新に失敗しました","업데이트 실패"],
 cnVoice:["此角色当前使用国服中文配音","Playing the Chinese server voice for this character","このキャラクターは中国版の中国語音声で再生します","이 캐릭터는 중국 서버의 중국어 음성으로 재생됩니다"],
 gallery:["大厅背景","Lobby backgrounds","ロビー背景","로비 배경"],extraScenes:["补充场景","Other scenery","追加シーン","추가 장면"],
 home:["装饰大厅","Lobby studio","ロビー装飾","로비 꾸미기"], slots:["大厅方案","Lobby presets","ロビーセット","로비 프리셋"], characters:["妮姬","Nikkes","ニケ","니케"], backgrounds:["背景","Backgrounds","背景","배경"], music:["点唱机","Jukebox","ジュークボックス","주크박스"], walls:["动态壁纸","Wallpapers","壁紙","배경 화면"], options:["设置","Settings","設定","설정"], events:["活动","Events","イベント","이벤트"], bursts:["技能动画","Burst skills","バースト演出","버스트 연출"], favorites:["珍藏品","Favorite items","宝もの","애장품"],
 add:["复制当前方案","Duplicate preset","セットを複製","프리셋 복제"], remove:["删除此方案","Delete preset","セットを削除","프리셋 삭제"], confirm:["确认删除","Confirm deletion","削除を確定","삭제 확인"], batch:["批量添加妮姬","Add Nikkes in bulk","ニケを一括追加","니케 일괄 추가"], apply:["添加所选方案","Add selected presets","選択したセットを追加","선택 프리셋 추가"], edit:["编辑当前方案","Edit this preset","セットを編集","현재 프리셋 편집"], all:["全部","All","すべて","전체"], search:["搜索名称、曲名或演出者","Search titles or artists","名前・曲・アーティストを検索","이름·곡·아티스트 검색"], filter:["制造商","Manufacturer","企業","제조사"], rarity:["稀有度","Rarity","レアリティ","희귀도"], empty:["没有匹配的素材","No matches","該当なし","검색 결과 없음"], noMusic:["无背景音乐","No music","BGMなし","음악 없음"], tracks:["首","tracks","曲","곡"], setName:["方案名称","Preset name","セット名","프리셋 이름"],
 pet:["桌宠","Pet mode","デスクトップペット","데스크톱 펫"], lobby:["返回大厅","Lobby","ロビーに戻る","로비로"], prev:["上一套方案","Previous preset","前のセット","이전 프리셋"],next:["下一套方案","Next preset","次のセット","다음 프리셋"], replay:["重播爆裂动画","Replay burst","バーストを再生","버스트 다시 재생"],close:["关闭","Close","閉じる","닫기"], back:["返回","Back","戻る","뒤로"], min:["最小化","Minimize","最小化","최소화"],max:["最大化","Maximize","最大化","최대화"],
 frame:["角色取景","Character framing","キャラクター構図","캐릭터 구도"], full:["全身","Full body","全身","전신"], portrait:["大厅特写","Lobby portrait","ロビー構図","로비 구도"], zoom:["特写缩放","Portrait zoom","拡大率","확대"], fill:["壁纸铺满窗口","Fill window","壁紙を画面に合わせる","배경 화면 채우기"], pin:["大厅置顶","Always on top","常に手前に表示","항상 위에 표시"], interval:["待机语音等待时长","Idle voice delay","放置ボイス間隔","방치 음성 간격"], off:["关闭","Off","オフ","끄기"],lang:["界面与字幕","Interface & subtitles","表示・字幕言語","화면 및 자막"], dub:["角色配音","Voice language","ボイス言語","음성 언어"],voiceVol:["语音音量","Voice volume","ボイス音量","음성 볼륨"],musicVol:["音乐音量","Music volume","BGM音量","음악 볼륨"],fxVol:["效果音量","Effects volume","効果音量","효과음 볼륨"],loading:["载入中","Loading","読み込み中","불러오는 중"],failed:["素材载入失败","Could not load asset","素材を読み込めません","리소스를 불러올 수 없습니다"], noDub:["此句暂无所选配音","Selected dub unavailable for this line","この台詞は選択中の音声がありません","이 대사의 선택 음성이 없습니다"],retry:["重新载入","Retry","再試行","다시 시도"], batchHint:["按点选顺序新增方案，沿用当前背景和 BGM。","Adds presets in selection order with the current background and BGM.","選択順に現在の背景・BGMでセットを追加します。","현재 배경과 BGM으로 선택 순서대로 프리셋을 추가합니다."], paused:["静音","Muted","ミュート","음소거"], tracksFound:["曲目","Tracks","曲目","곡 목록"], duplicate:["复制","Duplicate","複製","복제"], missingSub:["暂无此语言字幕","Subtitle unavailable","字幕なし","자막 없음"]
};
export const languages={zh:"中文",ja:"日本語",ko:"한국어",en:"English"};
export function translate(key,lang){return words[key]?.[["zh","en","ja","ko"].indexOf(lang)] || key;}


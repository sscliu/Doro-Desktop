[CmdletBinding()]
param(
    [ValidateSet('characters','music','walls','full')][string]$Edition,
    [string]$Repository, [string]$Tag, [string]$Offline,
    [string]$InstallRoot=(Join-Path $env:LOCALAPPDATA 'DoroDesktop'),
    [switch]$FromApp, [switch]$Launch, [switch]$NoLaunch, [switch]$NoDesktopShortcut
)
$ErrorActionPreference='Stop'
$InstallRoot=[IO.Path]::GetFullPath($InstallRoot)
$utf8=New-Object Text.UTF8Encoding($false)
$assets=Join-Path $InstallRoot 'packs'
$active=Join-Path $InstallRoot 'active.json'
function Comparable-Version([string]$number) {
    if ($number.Split('.').Count -eq 2) { return [version]($number+'.0') }
    return [version]$number
}
function Read-JsonFile($file) { [IO.File]::ReadAllText($file) | ConvertFrom-Json }
function Write-Atomic($file,[string]$value) {
    $tmp=$file+'.'+[guid]::NewGuid().ToString('N')+'.tmp'
    [IO.File]::WriteAllText($tmp,$value,$utf8)
    if([IO.File]::Exists($file)){
        $backup=$tmp+'.bak'
        [IO.File]::Replace($tmp,$file,$backup)
        [IO.File]::Delete($backup)
    }
    else{[IO.File]::Move($tmp,$file)}
}
function Start-Doro {
    $item=Read-JsonFile $active
    $exe=Join-Path $assets ($item.runtime+'/runtime/electron.exe')
    $appPath=Join-Path $assets ($item.core+'/app')
    $statePath=Join-Path $InstallRoot ('states/'+$item.snapshot+'.json')
    Start-Process -FilePath $exe -ArgumentList ('"'+$appPath+'" "--doro-state='+$statePath+'"')
}
if($Launch){Start-Doro;return}
if(!$Repository -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'repository.txt'))){
    $Repository=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'repository.txt')).Trim()
}
if(!$Offline -and !$FromApp){
    foreach($candidate in @($PSScriptRoot,[IO.Path]::GetDirectoryName($PSScriptRoot))){
        if(Test-Path -LiteralPath (Join-Path $candidate 'doro-release.json')){$Offline=$candidate;break}
    }
}
if(!$Repository -and !$Offline){$Repository=Read-Host 'GitHub release repository (owner/repo)'}
if(($Repository -or !$Offline) -and ($Repository -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' -or ($Repository.Split('/') -match '^\.\.?$'))){throw 'Invalid GitHub repository'}
if($Tag -and $Tag -notmatch '^v[0-9]+\.[0-9]+(?:\.[0-9]+)?$'){throw 'Invalid release tag'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Net.Http
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
$http=New-Object Net.Http.HttpClient
$http.Timeout=[TimeSpan]::FromMinutes(60)
$http.DefaultRequestHeaders.UserAgent.ParseAdd('DoroDesktop-Setup/1.0')
function Fetch-File([string]$url,[string]$file,[long]$expected) {
    $response=$http.GetAsync($url,[Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
    try{
        $null=$response.EnsureSuccessStatusCode()
        if($response.Content.Headers.ContentLength -and $response.Content.Headers.ContentLength -ne $expected){throw 'Download length mismatch'}
        $out=[IO.File]::Create($file)
        try{$response.Content.CopyToAsync($out).GetAwaiter().GetResult() | Out-Null}finally{$out.Dispose()}
    }finally{$response.Dispose()}
}
function Get-Pack($pack){
    $final=Join-Path $assets $pack.sha256
    $index=Join-Path $final '.files.json'
    if(Test-Path -LiteralPath $index){return}
    $temp=Join-Path $InstallRoot ('.unpack-'+[guid]::NewGuid().ToString('N'))
    $zip=$temp+'.zip'
    $null=[IO.Directory]::CreateDirectory($temp)
    try{
        if($Offline){$source=Join-Path $Offline $pack.name}
        else{
            $source=$zip
            if(!$published.ContainsKey($pack.name)){throw ('Missing release asset: '+$pack.name)}
            Fetch-File ("https://github.com/$Repository/releases/download/$Tag/"+$pack.name) $source $pack.bytes
        }
        if((Get-Item -LiteralPath $source).Length -ne $pack.bytes -or (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $pack.sha256){throw ('Checksum failed: '+$pack.name)}
        $archive=[IO.Compression.ZipFile]::OpenRead($source)
        try{
            $files=@(foreach($entry in $archive.Entries){
                $rel=$entry.FullName
                if($rel.Contains('\') -or $rel.StartsWith('/') -or ($rel.Split('/') -match '^(\.|\.\.|)$|[:*?"<>|]|[ .]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)') -or $rel -eq '.files.json'){throw 'Invalid archive path'}
                $dest=[IO.Path]::GetFullPath((Join-Path $temp $rel))
                if(!$dest.StartsWith($temp+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid archive path'}
                $null=[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest))
                [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$dest,$false)
                $rel
            })
        }finally{$archive.Dispose()}
        [IO.File]::WriteAllText((Join-Path $temp '.files.json'),(ConvertTo-Json -InputObject $files -Compress),$utf8)
        [IO.Directory]::Move($temp,$final)
    }finally{
        if([IO.File]::Exists($zip)){[IO.File]::Delete($zip)}
        if([IO.Directory]::Exists($temp) -and [IO.Path]::GetDirectoryName($temp) -eq $InstallRoot -and [IO.Path]::GetFileName($temp) -match '^\.unpack-[a-f0-9]{32}$'){[IO.Directory]::Delete($temp,$true)}
    }
}
$null=[IO.Directory]::CreateDirectory($assets)
$lock=[IO.File]::Open((Join-Path $InstallRoot '.install.lock'),'OpenOrCreate','Write','None')
try{
    if($Offline){$manifest=Read-JsonFile (Join-Path $Offline 'doro-release.json')}
    else{
        $endpoint=if($Tag){"tags/$Tag"}else{'latest'}
        $release=$http.GetStringAsync("https://api.github.com/repos/$Repository/releases/$endpoint").GetAwaiter().GetResult() | ConvertFrom-Json
        $Tag=$release.tag_name
        if($Tag -notmatch '^v[0-9]+\.[0-9]+(?:\.[0-9]+)?$' -or $release.draft -or $release.prerelease){throw 'Expected a stable vX.Y or vX.Y.Z release'}
        $published=@{};foreach($asset in $release.assets){$published[$asset.name]=$asset}
        $meta=$published['doro-release.json']
        if(!$meta -or $meta.size -gt 4MB){throw 'Missing or invalid Doro release manifest'}
        $raw=$http.GetByteArrayAsync("https://github.com/$Repository/releases/download/$Tag/doro-release.json").GetAwaiter().GetResult()
        $sha=[Security.Cryptography.SHA256]::Create()
        try{$digest='sha256:'+([BitConverter]::ToString($sha.ComputeHash($raw))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
        if($meta.digest -and $digest -ne $meta.digest){throw 'Release manifest checksum mismatch'}
        $manifest=[Text.Encoding]::UTF8.GetString($raw) | ConvertFrom-Json
    }
    if($manifest.format -ne 1 -or $manifest.version -notmatch '^[0-9]+\.[0-9]+(?:\.[0-9]+)?$' -or ($Tag -and $Tag -ne ('v'+$manifest.version))){throw 'Incompatible manifest or version'}
    $old=if(Test-Path -LiteralPath $active){Read-JsonFile $active}
    if($Offline -and !$Repository -and $old.repository){$Repository=$old.repository}
    if(!$Edition){
        Add-Type -AssemblyName System.Windows.Forms
        $form=New-Object Windows.Forms.Form
        $form.Text='Doro Desktop';$form.AutoScaleMode='Dpi';$form.ClientSize=New-Object Drawing.Size(420,156)
        $form.StartPosition='CenterScreen';$form.FormBorderStyle='FixedDialog';$form.MaximizeBox=$false
        $base=New-Object Windows.Forms.Label;$base.AutoSize=$true;$base.Location=New-Object Drawing.Point(16,16)
        $base.Text='基础大厅 · 立绘、战斗模型、背景、配音与完整音乐库'
        $form.Controls.Add($base)
        $wallBytes=($manifest.packs | Where-Object component -eq 'walls' | Measure-Object bytes -Sum).Sum
        $wallBox=New-Object Windows.Forms.CheckBox
        $wallBox.AutoSize=$true;$wallBox.Location=New-Object Drawing.Point(18,56)
        $wallBox.Text='动态壁纸  (+'+[Math]::Round($wallBytes/1GB,2)+' GiB)'
        $wallBox.Checked=$old -and $old.edition -in @('walls','full')
        $form.Controls.Add($wallBox)
        $ok=New-Object Windows.Forms.Button;$ok.Text='安装';$ok.DialogResult='OK';$ok.Location=New-Object Drawing.Point(322,110)
        $form.Controls.Add($ok);$form.AcceptButton=$ok
        try{
            if($form.ShowDialog() -ne 'OK'){return}
            if($wallBox.Checked){$Edition=if($old.edition -eq 'walls'){'walls'}else{'full'}}
            else{$Edition=if($old.edition -eq 'music'){'music'}else{'characters'}}

        }finally{$form.Dispose()}
    }
    $selected=@($manifest.packs | Where-Object {($_.group -ne 'extra' -or $Edition -eq 'full' -or $_.component -eq $Edition) -and ($_.group -ne 'catalog' -or $_.name -eq ('catalog-'+$Edition+'.zip'))})
    if($old -and $old.repository -and $Repository -and $old.repository -ne $Repository){throw 'This installation belongs to another repository. Select another InstallRoot.'}
    if($old -and (Comparable-Version $old.version) -gt (Comparable-Version $manifest.version)){throw 'A newer version is already active'}
    foreach($group in @('runtime','core','catalog')){if(@($selected | Where-Object group -eq $group).Count -ne 1){throw ('Missing or duplicate '+$group)}}
    $hashes=@();$size=($selected | Measure-Object -Property bytes -Sum).Sum
    Write-Host ('Doro Desktop '+$manifest.version+' / '+$Edition+' / '+[Math]::Round($size/1GB,2)+' GiB')
    foreach($pack in $selected){
        if($pack.name -notmatch '^[a-z0-9-]+\.zip$' -or $pack.sha256 -notmatch '^[a-f0-9]{64}$' -or $pack.bytes -le 0 -or $pack.bytes -ge 2GB){throw 'Invalid package'}
        $hashes+=$pack.sha256
        Write-Host ('['+$hashes.Count+'/'+$selected.Count+'] '+$pack.name)
        Get-Pack $pack
    }
    $core=($selected | Where-Object group -eq 'core').sha256
    $runtime=($selected | Where-Object group -eq 'runtime').sha256
    $snapshot=[guid]::NewGuid().ToString('N')
    $state=@{format=1;repository=$Repository;edition=$Edition;version=$manifest.version;core=$core;runtime=$runtime;packs=$hashes;snapshot=$snapshot}
    $null=[IO.Directory]::CreateDirectory((Join-Path $InstallRoot 'states'))
    $json=ConvertTo-Json $state -Compress
    Write-Atomic (Join-Path $InstallRoot ('states/'+$snapshot+'.json')) $json
    $setup=[IO.File]::ReadAllText((Join-Path $assets ($core+'/release/Doro-Setup.ps1')))
    Write-Atomic (Join-Path $InstallRoot 'Doro-Setup.ps1') ([char]0xfeff+$setup)
    Write-Atomic (Join-Path $InstallRoot 'Doro Desktop.cmd') ('@echo off'+[Environment]::NewLine+'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0Doro-Setup.ps1" -Launch -InstallRoot "%~dp0."')
    Write-Atomic $active $json
    if(!$NoDesktopShortcut){
        try {
            $desktop=[Environment]::GetFolderPath('DesktopDirectory')
            $shortcut=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desktop 'Doro Desktop.lnk'))
            $shortcut.TargetPath=Join-Path $InstallRoot 'Doro Desktop.cmd'
            $shortcut.WorkingDirectory=$InstallRoot
            $shortcut.IconLocation=(Join-Path $assets ($core+'/app/doro-transparent.ico'))+',0'
            $shortcut.WindowStyle=7
            $shortcut.Save()
        } catch { Write-Warning ('Desktop shortcut: '+$_.Exception.Message) }
    }
    Write-Host ('Ready: '+(Join-Path $InstallRoot 'Doro Desktop.cmd'))
}finally{$lock.Dispose();$http.Dispose()}
if(!$FromApp -and !$NoLaunch){Start-Doro}


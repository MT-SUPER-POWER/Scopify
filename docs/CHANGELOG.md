# Changelog

> 根据 commit 自动生成，请勿手动编辑；推送版本 tag 后由 CI 更新。v2.0.3 及更早版本见[历史更新记录](archive/CHANGELOG-legacy.md)。

## v5.2.0 — 2026-12-21

### 新增

- 新增「调谐」像素字符画歌词舞台 ([f555a674](https://github.com/MT-SUPER-POWER/Scopify/commit/f555a674f6d991ee0a1fe5dd001f2dd5a90d3f26))

## v5.1.1 — 2026-12-20

### 修复

- 修复进入歌词界面后顶部部分区域无法拖动窗口的问题 ([b901d57d](https://github.com/MT-SUPER-POWER/Scopify/commit/b901d57d8f6090ce197560c8c1365e9dc38f780a))
- 话语歌词按中日英文自然停顿拆分，难以对齐时共享译文 ([fad3cd92](https://github.com/MT-SUPER-POWER/Scopify/commit/fad3cd92bcd46fe666bd40014173ea105e429454))

## v5.1.0 — 2026-12-19

### 新增

- 新增实验性磨砂新版界面、氛围光引擎与暖白亮色层级 ([62b97a8d](https://github.com/MT-SUPER-POWER/Scopify/commit/62b97a8d76cee6c1e8f2283681af832dada2ba89))
- 重构关于我页面配色、技术栈分组与常玩游戏展柜 ([545f22b5](https://github.com/MT-SUPER-POWER/Scopify/commit/545f22b56189b1f161fe33286d01b4f054e210b0))
- 业务与社交功能弹窗统一升级为 AcrylicDialog 磨砂材质 ([74d2fd75](https://github.com/MT-SUPER-POWER/Scopify/commit/74d2fd751135d4e2729c07328fbcaee7f80d77cd))
- 全站确认弹窗统一收口至 AcrylicAlertDialog 磨砂材质 ([f2d7ce66](https://github.com/MT-SUPER-POWER/Scopify/commit/f2d7ce66a73b200ee34bfa2791dc664593bee7f5))
- 播放栏与全局浮层升级为 Acrylic 磨砂玻璃与弧形指针 ([867d2f28](https://github.com/MT-SUPER-POWER/Scopify/commit/867d2f28309d50b3d8083e5127e741feeb183dad))
- 全局下拉菜单、右键菜单与选择框升级为 Acrylic 磨砂材质 ([eb5bd324](https://github.com/MT-SUPER-POWER/Scopify/commit/eb5bd324e1aa98c38a0964b4517445c74121d0d7))
- 新增 AcrylicButton 基础原语并补齐磨砂浮层与弹窗复合组件 ([dd8e103b](https://github.com/MT-SUPER-POWER/Scopify/commit/dd8e103b76e044b4df1e65c2a0abb3ef4fda0287))
- 命令工作区 Folia 设置补齐弹窗直达与全局设置分页入口 ([30454ab8](https://github.com/MT-SUPER-POWER/Scopify/commit/30454ab8266d19f1a4da61c22fb096d03cba663e))
- 命令工作区与全局搜索面板升级为 Acrylic 磨砂玻璃材质 ([b9f72c51](https://github.com/MT-SUPER-POWER/Scopify/commit/b9f72c51088153cfe46ac1d14909f1639752c8ef))
- Folia 剩余弹窗与浮层升级为 Acrylic 磨砂玻璃材质 ([00e233b9](https://github.com/MT-SUPER-POWER/Scopify/commit/00e233b91cc28b94340105c13672a9fb7d7cb1c8))
- Folia 主题库与工作室窗口升级为 Acrylic 磨砂玻璃材质 ([c4b597b6](https://github.com/MT-SUPER-POWER/Scopify/commit/c4b597b6c02976e50e5afd53c9a6214695245cb2))
- 提取主题驱动的 Acrylic 磨砂玻璃根材质原语 ([9a09c2ff](https://github.com/MT-SUPER-POWER/Scopify/commit/9a09c2ff4ccadfd4eb2fef354b5ac40edc93f603))
- 支持多级树形缓存管理与条目级明细清理 ([b29f84cd](https://github.com/MT-SUPER-POWER/Scopify/commit/b29f84cde2ad1875b7dc267bfd77bba128fcdc0d))
- 新增毛玻璃智能过渡控制面板并优化模型管理与音效弹窗 ([5c254947](https://github.com/MT-SUPER-POWER/Scopify/commit/5c2549470442b5a780ccef74d689b9a314720ef5))
- 增强锁定态解锁按钮的视觉质感与悬停解锁反馈 ([1e88526f](https://github.com/MT-SUPER-POWER/Scopify/commit/1e88526f2b87ac6bedbf99ea66861a891e218968))
- 拆分智能过渡与本地 AI 模型二级页，优化清理缓存与确认弹窗体验 ([a4acf9ad](https://github.com/MT-SUPER-POWER/Scopify/commit/a4acf9adb177a7b3b0596cd9cef666b03786b873))
- 接入私人 FM 喜欢反馈并完善反作弊文档 ([47946a7f](https://github.com/MT-SUPER-POWER/Scopify/commit/47946a7fc792e1eaffb22091a8d58991a258d626))
- 实验性设置新增智能过渡、分轨调音台与本地 AI 模型管理 ([97a42390](https://github.com/MT-SUPER-POWER/Scopify/commit/97a42390d60693a83db1f9a21f57b746bdf580db))
- 智能过渡接入播放运行时，双音频槽位与按需分轨调音台 ([c2e71746](https://github.com/MT-SUPER-POWER/Scopify/commit/c2e7174682b868d9a6b1208da8698634b6377618))
- 新增 Automix 与本地 AI 模型状态仓库 ([619e6b19](https://github.com/MT-SUPER-POWER/Scopify/commit/619e6b190af5ce4c344c6afec9ff8969be208255))
- 移植 Automix 智能过渡核心（拍点分析、音轨分离与过渡规划） ([f921dd46](https://github.com/MT-SUPER-POWER/Scopify/commit/f921dd46c8d3251cf16fe70e70e248da598128c2))
- 本地 AI 模型改为按需下载并由主进程托管 ([479ca669](https://github.com/MT-SUPER-POWER/Scopify/commit/479ca6694efd37061bec4c4c8c4a5c48ea7aa850))
- 在实验性设置中按需开启影厅 ([1b2c4f16](https://github.com/MT-SUPER-POWER/Scopify/commit/1b2c4f162932e0822c101d219d9d8a83bcacc66b))

### 修复

- 微调暖奶白色阶、还原柔和顶栏并修复命令面板打钩对齐 ([59a3995a](https://github.com/MT-SUPER-POWER/Scopify/commit/59a3995a9d0cb007688c2f2433f631380515e82a))
- 优化浅色主题明度层级与顶栏卡片视觉表现 ([09c9b0fc](https://github.com/MT-SUPER-POWER/Scopify/commit/09c9b0fc1e2607258b16b07420942e7b8da134c8))
- 窄窗口下自动隐藏点赞与评论胶囊避免与播控区重叠 ([b70c8de7](https://github.com/MT-SUPER-POWER/Scopify/commit/b70c8de753648bfb7e15d41ab1a513e7aef7067b))
- 修正锁定图标方向并优化悬停扩散动效与单色图标对称性 ([d574f04f](https://github.com/MT-SUPER-POWER/Scopify/commit/d574f04fe914a62c5d4fff00aadad13fc43ffe7d))
- 统一本地 AI 模型保存路径的展示样式 ([45e09b37](https://github.com/MT-SUPER-POWER/Scopify/commit/45e09b373eba5e80f154bd6ecbc96df7d8b72ce2))
- 修复 macOS 切换桌面空间或全屏时桌面小歌词不跟随的问题 ([7f0b750e](https://github.com/MT-SUPER-POWER/Scopify/commit/7f0b750e9d18b719c44e8f873f69c8619f522d0b))
- 模型文件校验不再跟随符号链接 ([8273ba59](https://github.com/MT-SUPER-POWER/Scopify/commit/8273ba59c17fa4dfb99966768d1adcbb483cb795))
- 无歌词时按当前歌词样式显示歌名 ([a6183d24](https://github.com/MT-SUPER-POWER/Scopify/commit/a6183d24393779560196feb68d7d673560bebc68))
- 在 macOS 禁用灵动岛并隐藏不支持的桌面功能 ([6808ef60](https://github.com/MT-SUPER-POWER/Scopify/commit/6808ef608b1310a20ee13efc3cbcb00ffb6e5345))
- 缩小 macOS 菜单栏短歌词和歌名与图标的间距 ([d2fcf4cb](https://github.com/MT-SUPER-POWER/Scopify/commit/d2fcf4cb99483746344be8b302ba593aea8dc6a5))

### 优化

- 将默认播放进度刷新率调整为推荐的 60 帧 ([b146dd60](https://github.com/MT-SUPER-POWER/Scopify/commit/b146dd60a035e67344c42e5ca0e818fd3f4aad1c))

## v5.0.1 — 2026-12-18

### 新增

- Windows 和 macOS 提供双架构通用包与 ZIP 下载 ([7800b92a](https://github.com/MT-SUPER-POWER/Scopify/commit/7800b92aa659dc15e7f9419cdff230e3e66a8db0))

### 修复

- 修复 macOS 菜单栏歌词换句时左右晃动的问题 ([3f20a7ed](https://github.com/MT-SUPER-POWER/Scopify/commit/3f20a7ed006a1e0c23b55b7d9bfc5ae46aa5f056))

## v5.0.0 — 2026-12-18

### 新增

- 新增「文闪」歌词舞台 ([b806a4a3](https://github.com/MT-SUPER-POWER/Scopify/commit/b806a4a3bc7ca8f1598604b049c1f038d3d7ea5d))
- 新增话语歌词模式并替换原群唱模式 ([3f3a8328](https://github.com/MT-SUPER-POWER/Scopify/commit/3f3a832821f3ee787382a44aeb1e2fe6c38b5b57))
- 为听歌足迹报告补全多语言支持 ([c5af345c](https://github.com/MT-SUPER-POWER/Scopify/commit/c5af345cdb6b1787fd265b459f9322bf3d29e605))
- 新增长镜流诗歌词舞台效果 ([496b6a8a](https://github.com/MT-SUPER-POWER/Scopify/commit/496b6a8a97af93fa0a253a5ffc621546912203ce))
- 新增黑胶唱片歌词舞台效果 ([203ef366](https://github.com/MT-SUPER-POWER/Scopify/commit/203ef366bf33a90cefe7f05c99b2863e7548e887))
- 新增房间歌词舞台效果 ([d013d972](https://github.com/MT-SUPER-POWER/Scopify/commit/d013d97280b0dd6173e1134f3e7de690cb16031f))

### 修复

- 修复 Zilux2 舞台字幕切换、暂停重绘过渡与唱片时长问题 ([6acd52e0](https://github.com/MT-SUPER-POWER/Scopify/commit/6acd52e0180606d0b651827c8f409e72c68e79fc))
- 修复房间与唱片快捷开关组件属性类型 ([02c96491](https://github.com/MT-SUPER-POWER/Scopify/commit/02c96491fca3885c293a840d4f8191a321eed84a))

## v5.0.0-beta.7 — 2026-12-17

### 新增

- 歌单与专辑标题单行显示，支持在命令面板切换头图布局 ([8a55e859](https://github.com/MT-SUPER-POWER/Scopify/commit/8a55e859ec6ab15ac8702eeb46c429861c546b9b))
- 放大首页卡片、移除首页背景渐变并新增实验性设置页 ([6cd2c5c6](https://github.com/MT-SUPER-POWER/Scopify/commit/6cd2c5c63df1020da878738dd4f9861ec91a4064))
- 歌单和专辑支持切换经典分栏与一体式头图，补齐专辑曲目列 ([a1e09699](https://github.com/MT-SUPER-POWER/Scopify/commit/a1e09699ca5baf30402cd0762ef4ba0d74eab115))

### 修复

- 缩减密码登录表单上下留白，对齐区号和手机号输入框 ([d8bc7ecf](https://github.com/MT-SUPER-POWER/Scopify/commit/d8bc7ecfad6dcf3c8a34573ac5475abd0083a1c9))
- 放大登录窗口，修复切换登录方式时的布局挤压 ([ffdd80d0](https://github.com/MT-SUPER-POWER/Scopify/commit/ffdd80d020966f036b2b603404e8757c1231a645))

## v5.0.0-beta.6 — 2026-12-17

### 新增

- 升级缓存分桶管理、安全切换目录与动态封面设置 ([cd8df287](https://github.com/MT-SUPER-POWER/Scopify/commit/cd8df2870d29788423ce1cc4d5254087e2c24ed5))
- 支持全平台 Apple Music 与网易云双源动态封面播放 ([2c3fbc0e](https://github.com/MT-SUPER-POWER/Scopify/commit/2c3fbc0e09fc3ee5000c88d7f1a13b298c66c736))

### 修复

- 修复卡片墙和电台墙的亮色配色、重复播放栏及歌单标题裁切 ([c75c2e88](https://github.com/MT-SUPER-POWER/Scopify/commit/c75c2e8808fe9d7229e907b33ebae0b51b4e1dea))
- 修复 Windows 启动时主窗口一直隐藏在后台的问题 ([f585d1ba](https://github.com/MT-SUPER-POWER/Scopify/commit/f585d1ba4db26735877e6e3ca0ff899fae08fc9f))

## v5.0.0-beta.5 — 2026-12-16

### 修复

- 修复封面取色和内置音乐服务相关依赖的安全漏洞 ([4d99536b](https://github.com/MT-SUPER-POWER/Scopify/commit/4d99536b9d2f38950690c855021b3e920fde239a))

## v5.0.0-beta.4 — 2026-12-16

### 修复

- 修复 Windows 客户端更新时找不到安装包的问题 ([b2e6b30e](https://github.com/MT-SUPER-POWER/Scopify/commit/b2e6b30e73d15c4cbbf7aa326f872391cf7f3f19))
- 让开发服务器使用设置中保存的主机和端口 ([5ce36ca4](https://github.com/MT-SUPER-POWER/Scopify/commit/5ce36ca43a60575ed1f7d1d0e09a077c068a41c1))
- 修复个人菜单的通知入口误跳到客户端更新 ([644e1797](https://github.com/MT-SUPER-POWER/Scopify/commit/644e1797e2f6d7e36df73e82794450cb27f39a4b))
- 复制可在浏览器打开的歌手和 MV 链接 ([7b4a6319](https://github.com/MT-SUPER-POWER/Scopify/commit/7b4a63190a2e2913311b41aa57850975bf342acd))
- 修复多级页面重新加载后白屏 ([342ad78a](https://github.com/MT-SUPER-POWER/Scopify/commit/342ad78a32c62d7751c0c180813919c83842fb5f))
- 校验打包后端依赖解析不得逃逸出本地 node_modules ([3c768421](https://github.com/MT-SUPER-POWER/Scopify/commit/3c7684215298cc77e4e5cc04b6679ffd6b5efcdf))
- 打包并加载内置音乐后端及其运行时依赖 ([4d3d79ca](https://github.com/MT-SUPER-POWER/Scopify/commit/4d3d79ca2b4599694fa443123d4083c606404a40))
- 再次双击打开时将播放器恢复到前台 ([ae7c13dc](https://github.com/MT-SUPER-POWER/Scopify/commit/ae7c13dcb14ccb4d44af4258ece24cc71c2b9933))

### 优化

- 共享播放时钟并减少歌词行之间的重复计算 ([2a2fff7e](https://github.com/MT-SUPER-POWER/Scopify/commit/2a2fff7edf892ff4ffd0daf9f0e6024944f80db7))
- 无壁纸频谱订阅时停止额外采样和传输 ([acd8df31](https://github.com/MT-SUPER-POWER/Scopify/commit/acd8df315ebe944628901da2c70b894555c86d4c))
- 降低关闭均衡器和音效时的播放开销 ([48bea776](https://github.com/MT-SUPER-POWER/Scopify/commit/48bea77685ea9f0d4af76d55f97c407f273100e6))
- 减少滚动浏览卡片时叠加的悬停动画 ([c149acd7](https://github.com/MT-SUPER-POWER/Scopify/commit/c149acd7e5cc8d897150170cddf5e2506b1d5143))
- 播放时只更新当前节目的收听进度 ([d13a33fd](https://github.com/MT-SUPER-POWER/Scopify/commit/d13a33fdf0579f4baa5a2d2a0eb78bc085852137))
- 降低首页和歌单等待加载时的动画开销 ([6f67c501](https://github.com/MT-SUPER-POWER/Scopify/commit/6f67c501d39ee14d65d179c03cd5fee40e533cfc))
- 降低持续播放时进度条的绘制和布局开销 ([d4583d99](https://github.com/MT-SUPER-POWER/Scopify/commit/d4583d99adad00e39a4b42ec32d673f04a16c318))
- 减少播放指示动画在高刷新率屏幕上的开销 ([05d7813d](https://github.com/MT-SUPER-POWER/Scopify/commit/05d7813d3cabe9407ec35078da241a8f285fc10d))
- 降低歌单滚动和鼠标划过时的绘制开销 ([97858ed3](https://github.com/MT-SUPER-POWER/Scopify/commit/97858ed3981d8caba178b352034a42c6e76ad339))

## v5.0.0-beta.1 — 2026-12-13

### 新增

- 新增「文闪」歌词舞台，支持动态分镜和双行字幕 ([fb84ba54](https://github.com/MT-SUPER-POWER/Scopify/commit/fb84ba540b268ef28f70bea1e44705fbf8602e20))
- 用「话语」替换「群唱」，保留当前模式和随机池选择 ([ad5f809d](https://github.com/MT-SUPER-POWER/Scopify/commit/ad5f809d8d667d21d33236fbeb71161948ce8f6f))
- 新增「长镜流诗」歌词舞台，镜头沿诗行连续移动 ([241d0b32](https://github.com/MT-SUPER-POWER/Scopify/commit/241d0b32595fba876145d5745f049d15617c76b9))
- 新增「房间」歌词舞台，歌词随镜头在空间中展开 ([f34521f1](https://github.com/MT-SUPER-POWER/Scopify/commit/f34521f1b3e82b64fd1a8ed4798e2d380e20584f))
- 听歌足迹和分享小票支持简中、繁中和英文 ([d6cf67d2](https://github.com/MT-SUPER-POWER/Scopify/commit/d6cf67d211a1e381995791ec47e8ef698de4085d))
- 启动时在主窗口播放点阵动画，从中心溶解过渡到首页 ([a7154f40](https://github.com/MT-SUPER-POWER/Scopify/commit/a7154f408fb558350ac0b98d755fc49f5df75307))
- 灵动岛超长歌词支持内部动态走马灯滚动 ([933f29e9](https://github.com/MT-SUPER-POWER/Scopify/commit/933f29e98a86737692810895ea59695acbdd0fac))

### 修复

- 切换账号时避免恢复过期的登录状态 ([762791ff](https://github.com/MT-SUPER-POWER/Scopify/commit/762791ff52971ce91a9f66cee38b931e21fdd915))
- 从隐藏终端启动时主动显示主窗口，避免错过启动动画 ([3c75e087](https://github.com/MT-SUPER-POWER/Scopify/commit/3c75e0876a1c878d49debc99eab48d74d34d3be8))
- 改进听歌小票关闭和桌面端关闭按钮冲突的问题 ([5cb94e2a](https://github.com/MT-SUPER-POWER/Scopify/commit/5cb94e2aac64197e7fd34c23c42656c7c8e1bb3e))

## v4.10.0 — 2026-11-25

### 新增

- 在正在播放面板用 Folia 速记簿记录听歌时刻 ([993d798c](https://github.com/MT-SUPER-POWER/Scopify/commit/993d798c7d83b57510acc36df60f0e0348a8a115))
- 移植 Folia 四轨调音台 ([a648e6c9](https://github.com/MT-SUPER-POWER/Scopify/commit/a648e6c9c318e3c60739656f308b74b782a15675))
- 音频效果器改用 Folia 模态窗口 ([77836e0e](https://github.com/MT-SUPER-POWER/Scopify/commit/77836e0e677fbb2dc897f00331d59942cf028fa8))
- 为网格、拼贴墙、电台墙与云盘菜单接入完整右键操作 ([175e1019](https://github.com/MT-SUPER-POWER/Scopify/commit/175e1019d51c9d658d83039e0c3e5e5dcec1bb81))
- 接入速记簿至正在播放面板并新增全屏展开工作区 ([f0d13f18](https://github.com/MT-SUPER-POWER/Scopify/commit/f0d13f183e410c77b926fbd7af928c55e3067c42))
- 进度条标出歌词来源给出的副歌起点并支持开关 ([12680481](https://github.com/MT-SUPER-POWER/Scopify/commit/126804818ca5b425d4908fb765e667744ad3a17e))
- 电台墙卡片新增揭晓显字、封面淡入与翻面对焦动画 ([810daf33](https://github.com/MT-SUPER-POWER/Scopify/commit/810daf33f8c5674a02b1dd0973fcb8cb421b8c3a))
- update the submodule of qq-music-api ([121aba0f](https://github.com/MT-SUPER-POWER/Scopify/commit/121aba0f8f7fdeb5eb988b462ea17e03fecff5e5))

### 修复

- 给播放栏浮层添加指向按钮的箭头 ([63b4fb76](https://github.com/MT-SUPER-POWER/Scopify/commit/63b4fb76e87e0366e5bd43a4543349e924512014))
- 恢复播放栏音质选择浮层 ([06029469](https://github.com/MT-SUPER-POWER/Scopify/commit/06029469eaac896fa0a3ac1480828e2c3126f64b))
- 修复播放时「时刻」侧栏横向滚动的问题 ([7e435860](https://github.com/MT-SUPER-POWER/Scopify/commit/7e435860659411eceed5ecf85a3461dcc4d39aa8))
- 浅色主题下熄灯时同步压暗墙面背景 ([24a77904](https://github.com/MT-SUPER-POWER/Scopify/commit/24a77904e660a65e894ed5420ef65dbd96ffd6c3))
- 修复莫奈歌名阴影在裁切框边缘被切方的问题 ([932487e7](https://github.com/MT-SUPER-POWER/Scopify/commit/932487e79d815f729820306e532b3e85a19bc884))
- 通知查看互动跳转对应评论定位，点击头像进入个人主页 ([824fe7d3](https://github.com/MT-SUPER-POWER/Scopify/commit/824fe7d391d2b59f77a4c1e587c17b1f7ffc911e))

## v4.0.3 — 2026-11-23

### 新增

- 歌手热门歌曲页面滚动到底部自动加载更多 ([50195678](https://github.com/MT-SUPER-POWER/Scopify/commit/50195678791a26e99577a16581f603dea344b57a))

### 修复

- 修复播放栏封面偶发缺失的问题 ([e4e567e7](https://github.com/MT-SUPER-POWER/Scopify/commit/e4e567e7b79ac8578a8001482ba0e9108af9b286))
- 歌单搜索过滤后仅播放过滤结果 ([89c2324c](https://github.com/MT-SUPER-POWER/Scopify/commit/89c2324c3fd9fb298a0ff2581a2b0b5954308e25))

## v4.0.2 — 2026-11-19

### 新增

- 为 desktop 接入 oxlint 并统一 vscode 与编排配置 ([64be6326](https://github.com/MT-SUPER-POWER/Scopify/commit/64be632609b4cd858bc36f609b74472ac0abcd72))
- 切换工作区代码检查至 oxlint ([de380c88](https://github.com/MT-SUPER-POWER/Scopify/commit/de380c882cf4648b77cde68bf8b2be5c4d10992e))

### 修复

- 修复安装版 QQ 音乐后端启动失败 ([92c87aa3](https://github.com/MT-SUPER-POWER/Scopify/commit/92c87aa37673db463537c6b2c8db8a02acc09b83))
- mcp 界面浅色主题适配 ([32699cce](https://github.com/MT-SUPER-POWER/Scopify/commit/32699cced966d3f484f3b2233a3e58d579041115))

## v4.0.1 — 2026-11-18

### 新增

- Lattice 加入电台墙 ([f17f29e1](https://github.com/MT-SUPER-POWER/Scopify/commit/f17f29e17b11d65647e2f1fa2a226fd9f9ec9746))
- 歌曲墙可搜索和双击播放 ([f3f4c0d1](https://github.com/MT-SUPER-POWER/Scopify/commit/f3f4c0d176525d669954eba4d6654098bf60287e))
- 歌词舞台可自定义播放快捷操作 ([1587e40a](https://github.com/MT-SUPER-POWER/Scopify/commit/1587e40a805d49e96611d8e3740975e4f3be56be))
- 回环支持位置和沿环翻译 ([dcd40de8](https://github.com/MT-SUPER-POWER/Scopify/commit/dcd40de80065639cc1cfcb30b54a254d2e64f023))
- 莫奈支持镜像和自定义肖像描述 ([dd44b862](https://github.com/MT-SUPER-POWER/Scopify/commit/dd44b8626f8a0fa00d68c6335698f0470a507b9e))
- 时计支持表盘倾斜和轮心视角 ([0619301a](https://github.com/MT-SUPER-POWER/Scopify/commit/0619301ab8fe2b15833f357614c7d9a4338f69df))
- 支持多行字幕和后续歌词预览 ([106b6ffd](https://github.com/MT-SUPER-POWER/Scopify/commit/106b6ffdb282b5faabe942af67af85bf4a675f11))
- 雾笺加入水族箱和多种玻璃 ([0eec714d](https://github.com/MT-SUPER-POWER/Scopify/commit/0eec714df64efb10f767dacdb3efdbc2a32ad662))
- 可实测歌词动画的画质性能 ([d4c6322c](https://github.com/MT-SUPER-POWER/Scopify/commit/d4c6322cf9551a3a1cce1dbcdeefca4451104604))
- 支持全局和单样式画布画质 ([add24d31](https://github.com/MT-SUPER-POWER/Scopify/commit/add24d313e67baf7ceee7ce7fd339de6396dde95))
- 花火支持本地分词和手动调整 ([c9629bc2](https://github.com/MT-SUPER-POWER/Scopify/commit/c9629bc28fa05dd7667925438b4b666ab77bd509))
- 新增影厅歌词场景 ([dc5cfb12](https://github.com/MT-SUPER-POWER/Scopify/commit/dc5cfb122d6b7c7e6654a644b266b20b83b957d8))
- 支持手动同步账号资料与歌单 ([e0edf18f](https://github.com/MT-SUPER-POWER/Scopify/commit/e0edf18f2290f47755e83595616d24b1db3a8a7b))
- 展示歌手的完整歌曲目录 ([3dcdb51f](https://github.com/MT-SUPER-POWER/Scopify/commit/3dcdb51f0d5be19fc6fd6d4a15603bb878e2e66f))
- 支持打开专辑的全部署名歌手 ([55687648](https://github.com/MT-SUPER-POWER/Scopify/commit/55687648bdea9793e4008066599d780a0d9c65c3))
- 町景灯光可跟随模拟节拍 ([8d15ea9a](https://github.com/MT-SUPER-POWER/Scopify/commit/8d15ea9a0e5db0746c4c7d74f746e7d5e6b263ce))
- 显示增量与完整安装包下载状态 ([ab3da91c](https://github.com/MT-SUPER-POWER/Scopify/commit/ab3da91c4381e4e6a0e5af1a058b3ccbaf59d5d3))
- 新增隐喻歌词样式 ([d7401b06](https://github.com/MT-SUPER-POWER/Scopify/commit/d7401b0607264ddb1a7ab005f292e98a0173d0ce))
- worktrees skills ([9a63723a](https://github.com/MT-SUPER-POWER/Scopify/commit/9a63723af314a8ef8402554fd506973f0a31e039))
- Lattice 加入电台墙 ([292ede96](https://github.com/MT-SUPER-POWER/Scopify/commit/292ede96302cd6c09e63572514581ed3dc6e5426))
- 歌曲墙可搜索和双击播放 ([15b9b35a](https://github.com/MT-SUPER-POWER/Scopify/commit/15b9b35a4690d441ffee0feba2ac4628c1c61a42))
- 歌词舞台可自定义播放快捷操作 ([5108dae7](https://github.com/MT-SUPER-POWER/Scopify/commit/5108dae7cf11af982a02f041ec7855edd1e94dd8))
- 回环支持位置和沿环翻译 ([6ea0d6bf](https://github.com/MT-SUPER-POWER/Scopify/commit/6ea0d6bf0447453043f4fbbc0138285d76eb3520))
- 莫奈支持镜像和自定义肖像描述 ([7ad733e0](https://github.com/MT-SUPER-POWER/Scopify/commit/7ad733e072ba59c209ff484762e066be0ea8f862))
- 时计支持表盘倾斜和轮心视角 ([7455b5de](https://github.com/MT-SUPER-POWER/Scopify/commit/7455b5dee91fc099bd083787206d33ce9af94cee))
- 支持多行字幕和后续歌词预览 ([8a1bdff7](https://github.com/MT-SUPER-POWER/Scopify/commit/8a1bdff741efd568b09ea855efa5c729a735b56e))
- 雾笺加入水族箱和多种玻璃 ([c353112c](https://github.com/MT-SUPER-POWER/Scopify/commit/c353112c1c2548594cc663256be24d71fcfa4cb2))
- 可实测歌词动画的画质性能 ([824a9213](https://github.com/MT-SUPER-POWER/Scopify/commit/824a921375a963a653ebd20170b7c57e448353f5))
- 支持全局和单样式画布画质 ([1ae2440e](https://github.com/MT-SUPER-POWER/Scopify/commit/1ae2440ee24b3abc474e5e2f88cd607fdea10a12))
- 花火支持本地分词和手动调整 ([7ace0559](https://github.com/MT-SUPER-POWER/Scopify/commit/7ace05594ce42ad98772acdce7d254a2b2c890bc))
- 新增影厅歌词场景 ([d12a3db2](https://github.com/MT-SUPER-POWER/Scopify/commit/d12a3db285c9ff71a06bc302586011bf9bdbc116))
- 支持手动同步账号资料与歌单 ([fd0916f1](https://github.com/MT-SUPER-POWER/Scopify/commit/fd0916f1a20e932677b859eefc4c5f948f1c7cce))
- 展示歌手的完整歌曲目录 ([f2ca120b](https://github.com/MT-SUPER-POWER/Scopify/commit/f2ca120b525d08774bf89b77b9c0651d5d1c9e40))
- 支持打开专辑的全部署名歌手 ([c4635a73](https://github.com/MT-SUPER-POWER/Scopify/commit/c4635a732b18d914186e2f4935614c022ed9afe1))
- 町景灯光可跟随模拟节拍 ([e86634a9](https://github.com/MT-SUPER-POWER/Scopify/commit/e86634a9063b01c3b8fe525795851c9464660357))
- 显示增量与完整安装包下载状态 ([1fb4cf29](https://github.com/MT-SUPER-POWER/Scopify/commit/1fb4cf29e8a894800afcdd48bd6bcf207c67db9d))
- 新增隐喻歌词样式 ([f8c5cf2b](https://github.com/MT-SUPER-POWER/Scopify/commit/f8c5cf2b7cbc5f5dd4890d8ce2a9afe6fd9f8e62))

### 修复

- 让断线时的首页骨架贴合实际布局 ([b70e86da](https://github.com/MT-SUPER-POWER/Scopify/commit/b70e86da6469b7ced67796aab86460b5933b1cf9))
- 将红色歌曲操作归为一组 ([9f2202a5](https://github.com/MT-SUPER-POWER/Scopify/commit/9f2202a598c1df09a1a80907201d5a734b74e583))
- 用斜线爱心表示取消喜欢 ([7361e068](https://github.com/MT-SUPER-POWER/Scopify/commit/7361e06815b2f265413c06501d0b2546d77e3f24))
- 补齐雾笺构图的翻译 ([a4bd04de](https://github.com/MT-SUPER-POWER/Scopify/commit/a4bd04dee720e20dcee362fcf17e08d25a8f3473))
- 完善舞台设置与分词类型边界 ([124b4d07](https://github.com/MT-SUPER-POWER/Scopify/commit/124b4d077e80276c92b15ff7c040a160c31781ff))
- 保留分页错误的边界类型 ([9e0548d6](https://github.com/MT-SUPER-POWER/Scopify/commit/9e0548d6d938fc7d09564b7ae36dd01cda557ff3))
- 时计使用当前视角的齿轮投影 ([b05d4dc5](https://github.com/MT-SUPER-POWER/Scopify/commit/b05d4dc5b6a59ae78d5edb181bb64fdf0a87f8ea))
- 修正花火与凝彩画质设置类型 ([6ace87c1](https://github.com/MT-SUPER-POWER/Scopify/commit/6ace87c1e438f918f1f20d760437f89fc7b240ff))
- 为流光字距滑块补上可读标签 ([41b36718](https://github.com/MT-SUPER-POWER/Scopify/commit/41b3671862b8e0ee1ebfa03600a4577b4a669533))
- 避免莫奈首曲封面效果卡在原图 ([626d3308](https://github.com/MT-SUPER-POWER/Scopify/commit/626d3308a31000426c0398c795ec328158ae8ea1))
- 优化从右向左歌词及文字间距 ([fa57099c](https://github.com/MT-SUPER-POWER/Scopify/commit/fa57099c6680cf9c2d435e63cad29222c400ed1c))
- 用歌曲和歌手别名补充歌词匹配 ([6cf6d53d](https://github.com/MT-SUPER-POWER/Scopify/commit/6cf6d53d778a43f90880a086de9c7d10493e8f31))
- 避免旧曲目数截断歌单分页 ([e1258860](https://github.com/MT-SUPER-POWER/Scopify/commit/e1258860cd06e74397f1c9933d0658bbfdbac881))
- 恢复任务栏缩略图播放按钮 ([835a4d31](https://github.com/MT-SUPER-POWER/Scopify/commit/835a4d314eb968a13dabbc4180181d08350eb997))
- 按封面颜色面积选取主色 ([1c45f0ff](https://github.com/MT-SUPER-POWER/Scopify/commit/1c45f0ff8b5237284f5c8df12a036e949655b7db))
- 保留含空格歌词的语义分词 ([c259a258](https://github.com/MT-SUPER-POWER/Scopify/commit/c259a25815b82f44f02a57d26e5a2666e601c893))
- 修复逐行歌词折行同时扫亮 ([7ec2ebb8](https://github.com/MT-SUPER-POWER/Scopify/commit/7ec2ebb8590f28d0a9db2292b82f22cc88b2aeb0))
- 补齐雾笺构图的翻译 ([8c136164](https://github.com/MT-SUPER-POWER/Scopify/commit/8c136164774e66b38f4e7460427d20c4a8369cf0))
- 完善舞台设置与分词类型边界 ([0bb3fef6](https://github.com/MT-SUPER-POWER/Scopify/commit/0bb3fef65913be5c15c048137ee57ada2884a978))
- 保留分页错误的边界类型 ([6161bfc5](https://github.com/MT-SUPER-POWER/Scopify/commit/6161bfc57108eddf167ba0a51fa36d5de03585d5))
- 时计使用当前视角的齿轮投影 ([71938880](https://github.com/MT-SUPER-POWER/Scopify/commit/71938880d447b8074653cbe9fd30be6bc2dcd5ec))
- 修正花火与凝彩画质设置类型 ([3a5147ae](https://github.com/MT-SUPER-POWER/Scopify/commit/3a5147aeb06226b1bcc47dd2b39065316cab98ba))
- 为流光字距滑块补上可读标签 ([d1355ad0](https://github.com/MT-SUPER-POWER/Scopify/commit/d1355ad015330c493a0789fa63a61bb29d5a45bd))
- 避免莫奈首曲封面效果卡在原图 ([900e7a73](https://github.com/MT-SUPER-POWER/Scopify/commit/900e7a73a98a7b139645aca5664017075eb31aaa))
- 优化从右向左歌词及文字间距 ([2a02c535](https://github.com/MT-SUPER-POWER/Scopify/commit/2a02c53536ab19e162459a8a76b86d7aca00f478))
- 用歌曲和歌手别名补充歌词匹配 ([923a39e5](https://github.com/MT-SUPER-POWER/Scopify/commit/923a39e531f58f017ebf8007950d2f7d4685cc0f))
- 避免旧曲目数截断歌单分页 ([0be55333](https://github.com/MT-SUPER-POWER/Scopify/commit/0be5533325e306e35afc6d5c5d9c42fd635c25b0))
- 恢复任务栏缩略图播放按钮 ([2d5f353a](https://github.com/MT-SUPER-POWER/Scopify/commit/2d5f353abf80315faf9d619b8363bca6ecf4963a))
- 按封面颜色面积选取主色 ([7ac56929](https://github.com/MT-SUPER-POWER/Scopify/commit/7ac56929ff01dd6ae798476f9a8fd0d838c8e7e5))
- 保留含空格歌词的语义分词 ([b684dcdd](https://github.com/MT-SUPER-POWER/Scopify/commit/b684dcddf6926227b0404ee0fbb1517367dc48d2))
- 修复逐行歌词折行同时扫亮 ([9f64c85c](https://github.com/MT-SUPER-POWER/Scopify/commit/9f64c85cdace90f1c8a2bfe7bc59afbdf88f7451))

### 优化

- 为 QQ 封面选择显示尺寸 ([8d492fd1](https://github.com/MT-SUPER-POWER/Scopify/commit/8d492fd144477e6e75b0a60f42c5c5b4cb66f7e0))
- 为 QQ 封面选择显示尺寸 ([3c85b28b](https://github.com/MT-SUPER-POWER/Scopify/commit/3c85b28be65bf7aeb5aba4c19319d180eec3a690))

## v3.4.5 — 2026-11-14

### 修复

- 支持配置桌面更新仓库 ([e2eae602](https://github.com/MT-SUPER-POWER/Scopify/commit/e2eae60297e124b3fd45a81ae82a2ae6a59cf0c8))
- 按版本号选择正式版和 Beta 更新 ([740ab5b4](https://github.com/MT-SUPER-POWER/Scopify/commit/740ab5b40645ea36ddc839f17a8cc053b3292647))
- 同步收藏货架和播客页面背景 ([fe587f73](https://github.com/MT-SUPER-POWER/Scopify/commit/fe587f7384aecdbbfb5fa43f26fa380167c0e048))
- 用划线爱心标示不感兴趣 ([9eedf6ab](https://github.com/MT-SUPER-POWER/Scopify/commit/9eedf6abe03d2efdfb415020966b09298c30d985))
- 整行置灰并禁用不可播放的声音 ([0ac02c51](https://github.com/MT-SUPER-POWER/Scopify/commit/0ac02c51e6f0818c51a858ab5900af76353bcb6e))
- 去掉播客标签的绿色焦点框 ([1d4b6c28](https://github.com/MT-SUPER-POWER/Scopify/commit/1d4b6c28f98356ecb2e9841fa3fa534cb65a3a82))
- 灰色标示不可播放的声音 ([7be3755b](https://github.com/MT-SUPER-POWER/Scopify/commit/7be3755b6a2b3d37eb3f2656557955ad354c9247))
- 禁止播放已删除的收藏声音 ([3484a696](https://github.com/MT-SUPER-POWER/Scopify/commit/3484a696e63fbf16795fa297a989f4eec917c99a))
- 输满短信验证码后才能验证登录 ([0e00025d](https://github.com/MT-SUPER-POWER/Scopify/commit/0e00025dbafbbe56daabb434c55acd6d213f8d8b))
- 放大 Windows 登录窗口 ([a6f5b739](https://github.com/MT-SUPER-POWER/Scopify/commit/a6f5b7398ad2dae60a84c9e4c41ab03ed8618a75))
- 优化喜欢的声音列表布局 ([68d19a91](https://github.com/MT-SUPER-POWER/Scopify/commit/68d19a9167624fc4ff264368372e66b10d0faf55))
- 修复喜欢的声音被误判为下架 ([3a66532f](https://github.com/MT-SUPER-POWER/Scopify/commit/3a66532ffb37a45f0ffe1fdfce007f7839bdda06))
- Grid 和 Lattice 支持标记不感兴趣 ([3aa880d6](https://github.com/MT-SUPER-POWER/Scopify/commit/3aa880d664020e2ebd49d44d2460a32ca983591f))
- 不感兴趣的歌曲从电台队列移除 ([03b1a7f5](https://github.com/MT-SUPER-POWER/Scopify/commit/03b1a7f58f69d9636cce62da07fd2780304cb9ce))

## v4.0.1-beta.1 — 2026-11-14

### 修复

- 支持配置桌面更新仓库 ([5114dd65](https://github.com/MT-SUPER-POWER/Scopify/commit/5114dd65e418e0cec6d0834e914c2760339caeaf))
- 按版本号选择正式版和 Beta 更新 ([eea5366c](https://github.com/MT-SUPER-POWER/Scopify/commit/eea5366cdd0f24b255fe73b081f3771c5abce148))
- 用划线爱心标示不感兴趣 ([1093c022](https://github.com/MT-SUPER-POWER/Scopify/commit/1093c022f9a2acf0436a35bc8e5c459e5ecdd8f3))
- 移除灰色声音行的重复状态标签 ([0f88d25e](https://github.com/MT-SUPER-POWER/Scopify/commit/0f88d25e84a3e4980c682c3d4664efb21a6c9e11))
- 整行置灰并禁用不可播放的声音 ([10cd0496](https://github.com/MT-SUPER-POWER/Scopify/commit/10cd049633a64b0fe2ac7ebd515d179e27f5eae3))
- 去掉播客标签的绿色焦点框 ([fddbec4e](https://github.com/MT-SUPER-POWER/Scopify/commit/fddbec4ece6b11e72de48aeffcb0c3e95713b6d3))
- 灰色标示不可播放的声音 ([b226d129](https://github.com/MT-SUPER-POWER/Scopify/commit/b226d129f6593d3ee11bfb4e437349e9da30a5fa))
- 禁止播放已删除的收藏声音 ([4211e11a](https://github.com/MT-SUPER-POWER/Scopify/commit/4211e11a92fbf95eb0269fe8f1db610c5570faf8))
- 输满短信验证码后才能验证登录 ([d350bdfd](https://github.com/MT-SUPER-POWER/Scopify/commit/d350bdfdb197c25fa3d6cc970316b13b65964538))
- 放大 Windows 登录窗口 ([7d5a7f92](https://github.com/MT-SUPER-POWER/Scopify/commit/7d5a7f9273b64707e78b8ac3be244955fa52eb20))
- 平台菜单只保留整行高亮 ([21e0cede](https://github.com/MT-SUPER-POWER/Scopify/commit/21e0cedeed9cfe060dea278619eaea5d95f72fa4))
- 未登录也能切换音乐平台 ([750217f7](https://github.com/MT-SUPER-POWER/Scopify/commit/750217f7dbfe9fb992c8bcb320dee47cc4f6ff1b))
- 优化喜欢的声音列表布局 ([af0f6ea1](https://github.com/MT-SUPER-POWER/Scopify/commit/af0f6ea1df7a147447bb4e6179a8243d533f6cfc))
- 修复喜欢的声音被误判为下架 ([8d99aa72](https://github.com/MT-SUPER-POWER/Scopify/commit/8d99aa72b0cc53df564f7165f05f2c72ee808e5d))
- Grid 和 Lattice 支持标记不感兴趣 ([1c38660e](https://github.com/MT-SUPER-POWER/Scopify/commit/1c38660e48dca6beb4fbc622de7ff6eb7b353339))
- 不感兴趣的歌曲从电台队列移除 ([02b527e4](https://github.com/MT-SUPER-POWER/Scopify/commit/02b527e45ccf9cf5a4bcf3ac3ec7f6686d0eba8b))

## v3.4.4 — 2026-11-10

### 新增

- 优化 Mermaid 流程图尺寸渲染与全屏自适应交互 ([65be5150](https://github.com/MT-SUPER-POWER/Scopify/commit/65be515031a5ac66c4c023c073017803190b028b))

### 修复

- Beta 更新开关改用设置页统一的开关样式 ([6012b980](https://github.com/MT-SUPER-POWER/Scopify/commit/6012b980278dd973a62da316605dbac32e55174f))
- 修复命令工作区滚动列表右侧边距缺失与内容溢出 ([2b832a48](https://github.com/MT-SUPER-POWER/Scopify/commit/2b832a4886dd9b34280f94087f9b6c63332cecc3))

## v4.0.0-beta.2 — 2026-11-10

### 修复

- 修复命令工作区滚动列表右侧边距缺失与内容溢出 ([773aab61](https://github.com/MT-SUPER-POWER/Scopify/commit/773aab61391badf3adacb11af610659d0c906152))
- Beta 更新开关改用设置页统一的开关样式 ([5922fb1c](https://github.com/MT-SUPER-POWER/Scopify/commit/5922fb1ca6aa31fd370aae70f62e772f09254ac0))

## v4.0.0-beta.1 — 2026-11-09

### 新增

- QQ 的正在播放面板与 MV 预览补齐 ([31524e52](https://github.com/MT-SUPER-POWER/Scopify/commit/31524e525b747410346bf1fa4fe61aee180ef562))
- 补齐 QQ 的右键菜单、歌单收藏、播放页和歌单视图等能力 ([ca761810](https://github.com/MT-SUPER-POWER/Scopify/commit/ca761810ba2d10d271394bc1690d2c394e6e7a19))
- 播放栏与歌曲行支持喜欢、评论和 MV ([fd82f41f](https://github.com/MT-SUPER-POWER/Scopify/commit/fd82f41fe097f5ea189134c796bb1c351c8866f2))
- 重做我的收藏页，改为喜欢的音乐加分类货架 ([918493c5](https://github.com/MT-SUPER-POWER/Scopify/commit/918493c53b92d96674f46d7cfa185f7fe0534698))
- 我的收藏改为按类别分页签 ([bc0f1e7c](https://github.com/MT-SUPER-POWER/Scopify/commit/bc0f1e7c05c7d5b9f0f10e4ae7ad10e212fc9689))
- QQ 歌单页支持重命名、删除、收藏和复制链接 ([185e6380](https://github.com/MT-SUPER-POWER/Scopify/commit/185e63808e693e8b500897f8102d4bd19aca1d1d))
- 歌曲显示 VIP 与音质标记，听歌排行可按日历切换时间 ([6bfcfdd1](https://github.com/MT-SUPER-POWER/Scopify/commit/6bfcfdd14a6971bafa23efec77ead1f1ac8fb66c))
- QQ 音乐侧栏新增云盘与听歌排行 ([23d0111a](https://github.com/MT-SUPER-POWER/Scopify/commit/23d0111acd0bea48d38ba924c89dbbb32c4d3f2f))
- QQ 首页保留原布局并接入每日30首等独有栏目 ([99b44292](https://github.com/MT-SUPER-POWER/Scopify/commit/99b44292df914819d60dd827732057c1871728fa))
- QQ 音乐首页使用官方推荐 feed ([58ba898e](https://github.com/MT-SUPER-POWER/Scopify/commit/58ba898e5ee54122b2ff7a7a58a587cde5661cd2))
- 账号菜单按平台展示登录状态，未登录头像使用平台图标 ([25c77f53](https://github.com/MT-SUPER-POWER/Scopify/commit/25c77f53bf257c0534cf3f67527b2fb0df589f7a))
- QQ 音乐可查看歌曲评论页和 MV 播放页 ([e350cbfc](https://github.com/MT-SUPER-POWER/Scopify/commit/e350cbfc8f6ad31fa6a0d061e45279dc82ea5b66))
- QQ 音乐支持歌曲评论和 MV 播放 ([a0533a6e](https://github.com/MT-SUPER-POWER/Scopify/commit/a0533a6e6dd060040b3871cb57fadf958b7dde60))
- QQ 音乐歌曲在歌词页、桌面歌词和任务栏歌词中显示歌词 ([3cfccf9e](https://github.com/MT-SUPER-POWER/Scopify/commit/3cfccf9ee385ad9d5ca3517c3f0d182b2703697e))
- QQ 音乐歌曲支持歌词和翻译 ([8664363d](https://github.com/MT-SUPER-POWER/Scopify/commit/8664363d56ac0e9e38f49edfe47e8dabc9bb6e70))
- QQ 音乐支持歌手页、专辑页和首页新碟上架 ([f35d4ea1](https://github.com/MT-SUPER-POWER/Scopify/commit/f35d4ea18738baa31c15881b876c1481ac1da4c1))
- 侧边栏、我喜欢与收藏页支持 QQ 音乐账号的歌单库 ([12d852a4](https://github.com/MT-SUPER-POWER/Scopify/commit/12d852a46db0b5dcf875a03a50e3880c8a14d880))
- 喜欢状态按平台与账号隔离，QQ 音乐歌曲可以喜欢与取消喜欢 ([0ec06320](https://github.com/MT-SUPER-POWER/Scopify/commit/0ec06320b0f592d7f47ebedf424a0d3cba70a986))
- 支持 QQ 音乐的我的歌单、喜欢的歌曲与歌单管理 ([a5c6bd6c](https://github.com/MT-SUPER-POWER/Scopify/commit/a5c6bd6c90400f86b50c083e25fcb79124298b35))
- QQ 音乐有了自己的首页，日推页面同样支持 QQ ([b6c8f3bc](https://github.com/MT-SUPER-POWER/Scopify/commit/b6c8f3bc8915efa90ffebd838b27c03eee473297))
- 私人漫游改走当前平台，QQ 音乐也能使用 ([ff64bf79](https://github.com/MT-SUPER-POWER/Scopify/commit/ff64bf790ab34472489b5eab9f798e881cd42132))
- QQ 音乐支持搜索歌曲、歌手、专辑和歌单 ([286bc4db](https://github.com/MT-SUPER-POWER/Scopify/commit/286bc4dbef27a166a0cccac4d11ef9bc18450ef8))
- 优化 Mermaid 流程图尺寸渲染与全屏自适应交互 ([3eda8df8](https://github.com/MT-SUPER-POWER/Scopify/commit/3eda8df88cf6d318c585f883d5996b399ced4cc0))
- 切换到 QQ 音乐后可以打开歌单，查看曲目并播放 ([5a9dc716](https://github.com/MT-SUPER-POWER/Scopify/commit/5a9dc7162c2d72b2fd27c73ea3031751211b34db))
- 按当前平台隐藏不支持的入口，直接打开时提示当前平台不支持 ([58773420](https://github.com/MT-SUPER-POWER/Scopify/commit/587734205208bee79d59520003983ac968559703))
- 账号菜单可同时查看网易云与 QQ 音乐的登录状态并一键切换平台 ([bb273dcf](https://github.com/MT-SUPER-POWER/Scopify/commit/bb273dcfd707ab83498bfe893d76e32961c032e6))
- 支持扫码登录 QQ 音乐，登录页可选择网易云或 QQ 音乐 ([9ce4a383](https://github.com/MT-SUPER-POWER/Scopify/commit/9ce4a3833d28726d8efed69bd4e0111449bbe249))
- 后端服务设置移至独立页面，按平台分别配置网易云音乐与 QQ 音乐 ([39cb0c21](https://github.com/MT-SUPER-POWER/Scopify/commit/39cb0c2118bea86cdd1c0b61e7ef05484ba77023))
- 支持停止本地后端并优化端口输入与未保存放弃体验 ([b99e8033](https://github.com/MT-SUPER-POWER/Scopify/commit/b99e803333130dfbd4befeb7e12129f769d5fb83))
- 网络设置中可为每个平台选择内置后端或自定义地址 ([1b32e8a4](https://github.com/MT-SUPER-POWER/Scopify/commit/1b32e8a4cd054c397242ab9b9e19257c983640fd))

### 修复

- 歌单没有封面时用第一首歌，并让 QQ 封面能取主题色 ([47bd881e](https://github.com/MT-SUPER-POWER/Scopify/commit/47bd881e1d0c8189879702da3f3fc4254ed40d6c))
- 首页官方歌曲货架补上封面 ([31788e4c](https://github.com/MT-SUPER-POWER/Scopify/commit/31788e4c6ac74f9b0cbaa54d7bf4f5abdff1127d))
- 首页去掉刷歌栏目 ([abce64aa](https://github.com/MT-SUPER-POWER/Scopify/commit/abce64aaccb176fc269470e173fd63dd8d8d7654))
- 首页不再重复展示每日推荐与推荐歌单 ([6ce15849](https://github.com/MT-SUPER-POWER/Scopify/commit/6ce15849b2f2445ec0d0b3193e7ea98c1013f4e7))
- QQ 音乐侧栏补上私人电台，收藏页不再混入网易云歌手 ([88d774e7](https://github.com/MT-SUPER-POWER/Scopify/commit/88d774e7b2949d0efce5cb5fdf2149dc18a5b86f))
- QQ 首页歌手栏目改用 QQ 数据 ([6fc04a2e](https://github.com/MT-SUPER-POWER/Scopify/commit/6fc04a2e5f51c1d4e11ab6dc92a577b4320ecc75))
- 修复能力名被误判为翻译键的检查报错 ([6321f856](https://github.com/MT-SUPER-POWER/Scopify/commit/6321f85677e7724198e4abf973721530660ea099))
- 修复命令工作区滚动列表右侧边距缺失与内容溢出 ([df4ab815](https://github.com/MT-SUPER-POWER/Scopify/commit/df4ab8152f99a710b005f0ec533584d356891d6d))

## v3.4.3 — 2026-11-09

### 新增

- 支持 Beta 版本发布与更新并完善设置提示 ([384de4d8](https://github.com/MT-SUPER-POWER/Scopify/commit/384de4d8cebb9f7a258533c5d1c4f18f66a023e8))
- 引入 qq-music-api 子模块 ([cba1d814](https://github.com/MT-SUPER-POWER/Scopify/commit/cba1d814a258a5fd71f5a283984277f6ff440c0c))

### 修复

- Grid 视图正在播放的卡片不再被播放按钮挡住封面 ([fb675fee](https://github.com/MT-SUPER-POWER/Scopify/commit/fb675fee520fdc10e6b2dee124ba5b6fddf2284d))
- 修复日推减少推荐误切歌并在正在播放中补齐入口 ([23bb1aba](https://github.com/MT-SUPER-POWER/Scopify/commit/23bb1aba8807977020434b4b032284c217c5ab83))

## v3.4.1 — 2026-11-07

### 新增

- 停在卡片墙时刷新不再闪出列表骨架，刷新后卡片同样翻面 ([fbb14211](https://github.com/MT-SUPER-POWER/Scopify/commit/fbb142114d79a418b6e5bf9b58eb5cc267e6cca1))
- 歌单卡片墙加载完或切换布局时，卡片翻面亮出内容 ([0397f7fa](https://github.com/MT-SUPER-POWER/Scopify/commit/0397f7fac9be509df0b4c56419683c12cb3b6ddf))
- 莱茵背景律动改为六选一，频谱铺满看得见的区域 ([670873b1](https://github.com/MT-SUPER-POWER/Scopify/commit/670873b1a898030b03382961c3c4da88f1940c5f))
- 棱面背景跟着歌词走，唱一个字亮一片切面 ([b72a60e2](https://github.com/MT-SUPER-POWER/Scopify/commit/b72a60e2fc703c5326c0d3fcd45421bd72115989))
- 新增棱面背景：六边形随每句歌词翻面，涟漪跟着音量和鼓点流动 ([c2c675ab](https://github.com/MT-SUPER-POWER/Scopify/commit/c2c675ab0174e0db4a1523a838c219f5dc931a36))
- 聚散支持平静、标准、混乱三档动画强度 ([e15d91f0](https://github.com/MT-SUPER-POWER/Scopify/commit/e15d91f0c3b17cb9b7cb0ea99d3ce52f3ed0940a))
- 聚散的字唱到时会弹动，长音逐渐填色，唱完也轻轻起伏 ([81e0176d](https://github.com/MT-SUPER-POWER/Scopify/commit/81e0176d0a5226d2ec6d0a4f812bc4bb444eac16))
- 移除歌单的 Bravais 裂缝墙视图，上次停在它的会改用 Lattice ([945f716c](https://github.com/MT-SUPER-POWER/Scopify/commit/945f716cbf797e645b2ef6a054415ff511fd58f3))
- 新增聚散歌词样式：每句碎成粒子飞散，唱到时聚成下一句，副歌进入时还会像烟花一样炸开 ([006c445c](https://github.com/MT-SUPER-POWER/Scopify/commit/006c445cc611ac864f5f6a424c25d33a702ddd72))
- Bravais 改成左右两半反向滚动的裂缝墙，中间固定歌曲列表，封面不再裁切 ([b829ca1b](https://github.com/MT-SUPER-POWER/Scopify/commit/b829ca1bc60be2fb1cd7c906d6b22f8d8537346f))
- Bravais 中间面板改成悬浮毛玻璃，歌曲带封面，选中海报时列表跟着定位 ([6c2a6793](https://github.com/MT-SUPER-POWER/Scopify/commit/6c2a67939ce6e095ac925c4af871912358e27641))
- 进入新歌单时自动停在上次用的视图，加载时有对应的骨架屏 ([17be689c](https://github.com/MT-SUPER-POWER/Scopify/commit/17be689ca52e403c44e1746070b91b9b9c388569))

### 修复

- 补充棱面背景缺失的歌词行类型导入 ([4b288dbe](https://github.com/MT-SUPER-POWER/Scopify/commit/4b288dbed7693382c16001358e7aa39e8e5a3603))
- 棱面背景不再强烈闪烁，故障效果只在混乱动画强度下出现 ([63b095d8](https://github.com/MT-SUPER-POWER/Scopify/commit/63b095d82aef964a3229eeabaadb456d99811a0b))
- Bravais 中间的歌曲列表固定在屏幕中央，不会再被拖出视野 ([4a06958c](https://github.com/MT-SUPER-POWER/Scopify/commit/4a06958c51101d704769c061cbb3c55d88a2b70a))
- 町景转动镜头时，天气和车流不再定住 ([cf2ffa20](https://github.com/MT-SUPER-POWER/Scopify/commit/cf2ffa2038f61615e8860a1ab96ee4300073e643))
- Windows 双显卡电脑改用独显渲染，莱茵背景不再严重卡顿 ([8efed505](https://github.com/MT-SUPER-POWER/Scopify/commit/8efed505eb2ecd260f1e5181f915182189c520c6))

### 优化

- 莱茵背景律动更丝滑，不再一顿一顿地往上顶 ([96f252aa](https://github.com/MT-SUPER-POWER/Scopify/commit/96f252aaa5d2146e3b7f70c507a4e80715e5e1b0))
- 歌词舞台的控制条收起后不再占用绘制 ([49424f3a](https://github.com/MT-SUPER-POWER/Scopify/commit/49424f3ab06d91b2b28202e98ca7a18b268591b9))
- 打开歌词舞台时不再绘制被盖住的页面，播放更顺滑 ([c4bf4588](https://github.com/MT-SUPER-POWER/Scopify/commit/c4bf4588b354d4aa465c3f9edc869b3a9f11057e))

## v3.4.0 — 2026-11-06

### 新增

- Bravais 的缝与海报改成 Folia 的样子 ([0f37e7f9](https://github.com/MT-SUPER-POWER/Scopify/commit/0f37e7f95c4acbf6412648b8c158b235fc6acae9))
- 沉浸视图的切换与选项收进右下角的浮动球 ([de8bac49](https://github.com/MT-SUPER-POWER/Scopify/commit/de8bac4900658e7eefbffc627fe877a54afda743))
- Bravais 的缝重新设计成嵌进墙里的凹槽 ([492a1ed5](https://github.com/MT-SUPER-POWER/Scopify/commit/492a1ed5ea2d84831ea9aec05fc2e01326b93152))
- Grid 卡片墙有了曲面屏的凹陷感 ([b6a92294](https://github.com/MT-SUPER-POWER/Scopify/commit/b6a92294cd5f68dd73dfb2c1073c55094425b2f6))
- Bravais 改为无限铺满并支持缩放 ([3591accc](https://github.com/MT-SUPER-POWER/Scopify/commit/3591accc29fb5773738452a3296ef7fc7bd26027))
- Lattice 与 Grid 支持缩放，Grid 改为无限铺满的卡片墙 ([1f09710b](https://github.com/MT-SUPER-POWER/Scopify/commit/1f09710ba8c7ce9f1627e18316ba16535b11efd3))
- 沉浸视图下顶栏常驻视图切换，不用再找右下角的菜单 ([ca07a3c0](https://github.com/MT-SUPER-POWER/Scopify/commit/ca07a3c00132df1a453e1bbeff5dc8a2734ca45d))
- 歌单新增 Bravais 裂缝墙视图 ([92c35bbd](https://github.com/MT-SUPER-POWER/Scopify/commit/92c35bbd5373d9c7f8c953abb871ffeff65dc848))
- 歌单新增 Grid 卡片墙视图，可与 Lattice 互相切换 ([e4beb85d](https://github.com/MT-SUPER-POWER/Scopify/commit/e4beb85dc91fbb295a966f1f8386732dfdea3a9b))

### 修复

- Grid 曲面改为真正的圆柱凹面，卡片按弧线排开并做对应的 Y 轴偏转 ([3427e753](https://github.com/MT-SUPER-POWER/Scopify/commit/3427e75396429e62b3b2d0d38040a275b743bb4e))
- 沉浸视图放大后画面不再发糊 ([2d43d3d0](https://github.com/MT-SUPER-POWER/Scopify/commit/2d43d3d07b563fb36dc790261ccdd6d94a07ea54))

### 优化

- 莱茵的环境光遮蔽改用半分辨率，再省下一大块显存 ([ef9f88e6](https://github.com/MT-SUPER-POWER/Scopify/commit/ef9f88e6af34bb5d9a89feec01f031e17bc30156))
- 莱茵默认画质在高分屏上的显存和算力占用约减半 ([cd143e3d](https://github.com/MT-SUPER-POWER/Scopify/commit/cd143e3d3772fb4241dd2433b50236bbc53ca5e7))
- 莱茵背景占用的显存明显减少，离开后及时释放 ([192acca1](https://github.com/MT-SUPER-POWER/Scopify/commit/192acca1b710161908122f976188af7f83c1962e))
- 莱茵背景加载时不再长时间卡住界面 ([18962ff8](https://github.com/MT-SUPER-POWER/Scopify/commit/18962ff8d3d898b577620f7ca5596b17aaea0726))
- 町景切换时不再长时间卡住界面，高分屏更流畅 ([da049e08](https://github.com/MT-SUPER-POWER/Scopify/commit/da049e08e14c51f1a1d5df1f1d7445cb0979540f))
- 雾笺首次切换时不再长时间卡住界面 ([ee127bb5](https://github.com/MT-SUPER-POWER/Scopify/commit/ee127bb5179810e922f15c0f1c3c76a8737db3a4))

## v3.3.3 — 2026-11-05

### 新增

- 新增“隐藏到托盘”和“最小化到任务栏”命令 ([bc2d78c3](https://github.com/MT-SUPER-POWER/Scopify/commit/bc2d78c39b0f0a90d25feaa7ff4a1d718bde93da))

## v3.3.2 — 2026-11-03

### 新增

- 记住上次使用的登录方式 ([70f46909](https://github.com/MT-SUPER-POWER/Scopify/commit/70f46909e3667b2622eab33da0aa3dd4c4bdba1b))
- 支持国际区号选择与登录输入校验 ([a705913e](https://github.com/MT-SUPER-POWER/Scopify/commit/a705913e56fc837b3de031bcb3978fe44a85b317))
- 恢复密码与短信登录并切换维护中的后端 ([1ffdf8ff](https://github.com/MT-SUPER-POWER/Scopify/commit/1ffdf8ff4ce6df9dad2fd7a376e33ca54a2d0acb))
- 听歌报告海报改为可缩放、可导出图片的 3D 小票 ([24ec2262](https://github.com/MT-SUPER-POWER/Scopify/commit/24ec226258f711b63228176e46d6b971308e0732))
- 优化听歌周报浅色模式视觉与动态叙事寄语 ([36115cbc](https://github.com/MT-SUPER-POWER/Scopify/commit/36115cbcc39ef02467eb6745e10864db52c6bf7a))
- 歌词舞台新增雾笺与町景，动画由静到闹排列 ([4eb0b7d5](https://github.com/MT-SUPER-POWER/Scopify/commit/4eb0b7d5c6c9cc408abe23117154b77120f09750))

### 修复

- 修复后端路由机制的问题 ([0a2a0c21](https://github.com/MT-SUPER-POWER/Scopify/commit/0a2a0c2117ff28415edddb3681ab03fb492870f9))
- 在同一弹窗内完成滑块与短信二次验证 ([9c3bdef4](https://github.com/MT-SUPER-POWER/Scopify/commit/9c3bdef4de0eca4f1998a9a62eaa89fb9cd9ad29))
- 隔离登录请求参数并保留风控响应 ([18e02f25](https://github.com/MT-SUPER-POWER/Scopify/commit/18e02f25871bdd719b801d00a66e1681f23ced6c))
- 同步窗口顶栏明暗模式以保持 macOS 红绿灯失焦可见 ([2b0d5026](https://github.com/MT-SUPER-POWER/Scopify/commit/2b0d502658f4ce719551529b169145680db22489))
- 优化落地页在手机上的显示 ([0589d7b2](https://github.com/MT-SUPER-POWER/Scopify/commit/0589d7b2afe9d253b2da145052a60b16898dd8c9))

## v3.3.1 — 2026-10-31

### 新增

- 网络或服务断开时自动重连并统一提示 ([7c52266d](https://github.com/MT-SUPER-POWER/Scopify/commit/7c52266d1626db36e1f40af1bf0c0cb984cd1a0a))
- 完善歌单区域的登录与加载状态 ([d95aa17d](https://github.com/MT-SUPER-POWER/Scopify/commit/d95aa17d1d91e3a15dc58332091f1018045e03d6))
- 支持搜索并直接修改常用设置 ([13ed0971](https://github.com/MT-SUPER-POWER/Scopify/commit/13ed0971e2f528be3e6beb7d84ee27023a73f7f4))

### 修复

- 确保退出应用时结束后台进程 ([f7b25320](https://github.com/MT-SUPER-POWER/Scopify/commit/f7b253207960d6c9de6cc7d1500354d375a373ba))
- 区分桌面本地后端与网页远端配置 ([497d12e6](https://github.com/MT-SUPER-POWER/Scopify/commit/497d12e60c23d2b2547901a9a36aecae12b2cd8f))
- 无歌曲时保留正在播放面板并显示空状态 ([1ae04624](https://github.com/MT-SUPER-POWER/Scopify/commit/1ae0462428544a532c2b4642a69a33aa3f43e5cc))
- 修复浅色主题退出弹窗的深色外框 ([ae81d40d](https://github.com/MT-SUPER-POWER/Scopify/commit/ae81d40d84f61b0d9a60c275a7cee3e2a0ba8003))

### 优化

- 命令面板支持拼音、容错搜索与常用排序 ([481fcdde](https://github.com/MT-SUPER-POWER/Scopify/commit/481fcddefbf19a89c95f720a8284fdf188cb1a8d))

## v3.3.0 — 2026-10-31

### 新增

- 从播放栏直接观看当前歌曲的 MV ([0773a28a](https://github.com/MT-SUPER-POWER/Scopify/commit/0773a28ae096fd7c202c21af6599babd6161ce6f))
- 支持轻量中心歌词并优化歌词层级跳转 ([b9b55ebb](https://github.com/MT-SUPER-POWER/Scopify/commit/b9b55ebbdd2ba60f661c869b6966c8f9afb20d59))

### 修复

- 修复右键与下拉二级菜单显示系统原生滚动条 ([c270a6b8](https://github.com/MT-SUPER-POWER/Scopify/commit/c270a6b8dfff41e9b4bf28b2b5260bae2465acea))

## v3.2.0 — 2026-10-30

### 新增

- 新增「町景」「雾笺」两个歌词样式 ([259736b1](https://github.com/MT-SUPER-POWER/Scopify/commit/259736b1091bc7404b78b17219c8553b252cf98e))
- 桌面音乐壁纸开关旁显示快捷键 ([d00e0f7c](https://github.com/MT-SUPER-POWER/Scopify/commit/d00e0f7cfb38b85ff9d21b50a51724655eabccd4))

### 修复

- 首次打开或更新后桌面音乐壁纸不再因加载慢而启动失败 ([4833a12b](https://github.com/MT-SUPER-POWER/Scopify/commit/4833a12b194b63de56631648f22b6e7a348cef3a))

## v3.1.4 — 2026-10-30

### 新增

- 空背景新增暗角，范围可在 Folia 设置中调节 ([11cbb167](https://github.com/MT-SUPER-POWER/Scopify/commit/11cbb1675ea2ffb86c8fb187f657f6c5be1337c1))
- 支持背景陈列架切换与补齐心象参数面板 ([1b082536](https://github.com/MT-SUPER-POWER/Scopify/commit/1b082536ab75a442bac776f434089d05668a2b8d))
- 命令工作区支持二级界面切换外观与主题配色 ([495c34ee](https://github.com/MT-SUPER-POWER/Scopify/commit/495c34eed578f24db321962fe8c27a1b546c951e))
- 支持主题亮暗双配色并修复桌面音乐留边 ([f98d2c0e](https://github.com/MT-SUPER-POWER/Scopify/commit/f98d2c0ea33b36f00b8eda6fa28fb2fcddff0482))
- 支持从命令面板重新加载窗口 ([5fecc203](https://github.com/MT-SUPER-POWER/Scopify/commit/5fecc20329476e60f0672d8cc8223286db92ba38))

### 修复

- 修复壁纸驱动中窗口最小尺寸元组类型报错 ([8a91976d](https://github.com/MT-SUPER-POWER/Scopify/commit/8a91976d2fee28113db832831790c80a20294c0e))
- 补齐原生构建与产物同步脚本 ([1b88ba6a](https://github.com/MT-SUPER-POWER/Scopify/commit/1b88ba6a39aaa1142da64136d0232f90fa9500ad))
- 修复 win 端无法进入桌面歌词的问题 ([4f6070b6](https://github.com/MT-SUPER-POWER/Scopify/commit/4f6070b65b8ac7dc135ed523c53a36fd875b054f))
- 补齐亮色界面适配并柔化整体底色 ([fbe885a9](https://github.com/MT-SUPER-POWER/Scopify/commit/fbe885a9c03d5727bc663bf4e20030220e833d8a))
- 歌词面板与「匹配歌词」的歌词来源保持同步 ([d7c72d6c](https://github.com/MT-SUPER-POWER/Scopify/commit/d7c72d6cc9b5940c827559d6cabc94d50c3d0977))
- 匹配歌词搜索或预览失败时显示重试，不再显示「未找到」 ([f517dff4](https://github.com/MT-SUPER-POWER/Scopify/commit/f517dff480100e3a21c7b7e440d1075b8a50551e))
- 云盘匹配搜索失败时显示重试，不再显示「没有找到」 ([2b7cad60](https://github.com/MT-SUPER-POWER/Scopify/commit/2b7cad60abe82ed5ec1d94bd0806a3f1b15e30e5))

## v3.1.3 — 2026-10-29

### 新增

- 评论支持「N 条回复」展开，输入框加入表情 ([6232e326](https://github.com/MT-SUPER-POWER/Scopify/commit/6232e326e08daeac31eee690981a5ddcbe8a179d))
- 评论页改用 MV 页的 YouTube 式评论布局 ([101709b0](https://github.com/MT-SUPER-POWER/Scopify/commit/101709b06ac97c5d795ccd9511b2d0bd9f91ac1f))
- 动态标签改用瀑布流，发布框收成一行 ([563ffd5a](https://github.com/MT-SUPER-POWER/Scopify/commit/563ffd5a919d09bdf28236d31534d71ee5dbee33))
- 头部资料改为一行小字，加载时不再带光 ([35a4eb2f](https://github.com/MT-SUPER-POWER/Scopify/commit/35a4eb2f84803e3635b83cf31cebb75a2c8fd332))
- 重做分享音乐的选择弹窗 ([d4d0f0cb](https://github.com/MT-SUPER-POWER/Scopify/commit/d4d0f0cb6bf4d6451e97bd173f59894fcf28cf45))
- 每日推荐支持自选音乐风格 ([680a608b](https://github.com/MT-SUPER-POWER/Scopify/commit/680a608b147113bade00ce88f689ec9ba1d2109d))
- 重新设计个人主页，新增数据带与概览标签 ([db7052e6](https://github.com/MT-SUPER-POWER/Scopify/commit/db7052e6939fca9149a17e1f815c13b83b435261))
- 个人主页新增听歌排行 ([8185ef38](https://github.com/MT-SUPER-POWER/Scopify/commit/8185ef38e3b36a819f6fdd240e1c68a18f1c4fd5))
- 背景默认随时间切换 ([81b498fb](https://github.com/MT-SUPER-POWER/Scopify/commit/81b498fbf7f559e18b47411f09ab446679856ca7))
- 桌面小歌词与桌面音乐合并为同一个浮层 ([cc4db3c7](https://github.com/MT-SUPER-POWER/Scopify/commit/cc4db3c7c9cce54439787854051d1f91a1a695ae))
- 支持调试时刷新窗口 ([032ca48e](https://github.com/MT-SUPER-POWER/Scopify/commit/032ca48eecc296e0945f79c9c9c0a55b2107ad75))
- 支持从命令面板退出应用 ([2d014692](https://github.com/MT-SUPER-POWER/Scopify/commit/2d0146924f2061746eaa6450817028de5dd22262))
- 支持调整视频播放设置 ([bcb90b98](https://github.com/MT-SUPER-POWER/Scopify/commit/bcb90b98a40db995190d48de9cd1f103623c81a3))
- 优化剧场模式观看体验 ([36a7b567](https://github.com/MT-SUPER-POWER/Scopify/commit/36a7b567ae1c17ef4f95eb428cc3dd7befed1ce2))

### 修复

- 修复骨架屏硬编码样式与评论回复状态的类型错误 ([d3af7995](https://github.com/MT-SUPER-POWER/Scopify/commit/d3af79952c24902570dca9044bcce34c9a55ff2b))
- 别人没公开的听歌排行不再占位显示 ([1c27bed7](https://github.com/MT-SUPER-POWER/Scopify/commit/1c27bed7204798be9b4282b5f81c5b588788bd51))
- 评论页加载时显示骨架屏 ([a849369b](https://github.com/MT-SUPER-POWER/Scopify/commit/a849369b25e72d0093e33d6ad230694f80594adb))
- 动态评论加载时显示与评论行一致的骨架屏 ([e8cf89f6](https://github.com/MT-SUPER-POWER/Scopify/commit/e8cf89f62ec0325d9e339563c2e76d797493dbf9))
- 分享音乐的搜索结果恢复封面 ([013f8936](https://github.com/MT-SUPER-POWER/Scopify/commit/013f893635009f577324521a8f669929d602571a))
- 显示动态发布失败的具体原因 ([d1367fbd](https://github.com/MT-SUPER-POWER/Scopify/commit/d1367fbd96065eae76880f5800098b15e5017459))
- 个人主页加载时显示与页面一致的骨架屏 ([e411e356](https://github.com/MT-SUPER-POWER/Scopify/commit/e411e356d1b85b50891b24da348418bedadea991))
- 列表读完后不再显示“已经到底了” ([76bf50a9](https://github.com/MT-SUPER-POWER/Scopify/commit/76bf50a9613b1d961168990522420af2b36b8fc0))
- 恢复正在播放的动画提示 ([43678abf](https://github.com/MT-SUPER-POWER/Scopify/commit/43678abf1218b8ea67bd300e2d44cd993d5894a1))
- 改善右侧面板加载体验 ([780d2bb3](https://github.com/MT-SUPER-POWER/Scopify/commit/780d2bb375024fff954d2afaaf2719bea0dd0406))
- 保留已加载的歌单内容 ([a7d35d17](https://github.com/MT-SUPER-POWER/Scopify/commit/a7d35d175a7a7a53cd507bc2f30cff43a23c38e8))
- 避免取消请求时误报网络错误 ([88654d8e](https://github.com/MT-SUPER-POWER/Scopify/commit/88654d8e15acf0bd98b17f8d547c0b5a50f6c112))
- 播放栏左右边距对称，中间控制区位置更舒适 ([3d16cc51](https://github.com/MT-SUPER-POWER/Scopify/commit/3d16cc515533b171b1636a9edf4b1eec27da5cec))
- 桌面音乐控制器快捷键改为 Ctrl+Alt+W，不再与桌面小歌词冲突 ([22e50d72](https://github.com/MT-SUPER-POWER/Scopify/commit/22e50d721dfb5943e39e208dcae9f43a49fed6ff))
- 修复首页加载占位布局 ([dbf1e7e8](https://github.com/MT-SUPER-POWER/Scopify/commit/dbf1e7e81ad85b12b0985fd4743e2b985d597a06))
- 修复播放页布局和加载占位 ([d9afbd9c](https://github.com/MT-SUPER-POWER/Scopify/commit/d9afbd9c3777ac141e76edf0a45e5a952f30389d))

## v3.1.0 — 2026-10-28

### 新增

- 菜单栏长歌词支持自动滚动 ([351c5ec7](https://github.com/MT-SUPER-POWER/Scopify/commit/351c5ec7f11410b419ea6f9b2215f58c3dd68911))
- 支持舞台控制面板快捷键与分层退出 ([b46df6dd](https://github.com/MT-SUPER-POWER/Scopify/commit/b46df6dd624e1d5585ce424855d08795cc3ad782))

### 修复

- 修正 Windows 快捷键显示 ([eab55859](https://github.com/MT-SUPER-POWER/Scopify/commit/eab55859c030b52f035d0871ab75d8747c8a45b4))
- 精简落地页章节与尾部展示 ([67ede9d0](https://github.com/MT-SUPER-POWER/Scopify/commit/67ede9d0068839452e8ae1398744e8e028cb28aa))
- 跨平台统一按键符号并区分控制键 ([78c95111](https://github.com/MT-SUPER-POWER/Scopify/commit/78c95111b9978f4e08c011d6d610510b9494ea35))
- 使用平台按键符号显示快捷键 ([deed66c6](https://github.com/MT-SUPER-POWER/Scopify/commit/deed66c63c260da5ea61531c8d0a40d42f2f8f18))
- macOS 快捷键正确显示 Option 键 ([27e72445](https://github.com/MT-SUPER-POWER/Scopify/commit/27e7244512d3571602b10680537ed6e92f59b64a))
- 修复播放与暂停图标不随状态切换 ([c76adbe9](https://github.com/MT-SUPER-POWER/Scopify/commit/c76adbe9fdc3d68af6841ec7a9d7f5253015e3bc))
- 修复菜单栏播放按钮无法独立交互 ([9c15bd6b](https://github.com/MT-SUPER-POWER/Scopify/commit/9c15bd6be4fe19991f574d077a7a57944615cb14))

### 优化

- 让菜单栏长歌词滚动更流畅 ([9496ba29](https://github.com/MT-SUPER-POWER/Scopify/commit/9496ba2942d95f0c2e64c88136a5fabd84fa95a0))

## v3.0.1 — 2026-10-27

### 新增

- 乐谱搜索直接展示谱面并支持滚动自动加载 ([b33db0b0](https://github.com/MT-SUPER-POWER/Scopify/commit/b33db0b0e49bac5500bb9f87a0a267e74fa4b919))
- 支持音乐百科与乐谱搜索和预览 ([18b155f9](https://github.com/MT-SUPER-POWER/Scopify/commit/18b155f904e61b18e20e80169a322c56f9b33e2d))
- 优化歌词搜索卡片并支持完整歌词弹窗与导出 ([8e50951b](https://github.com/MT-SUPER-POWER/Scopify/commit/8e50951b73a2ba917aac6a77fa6f8ff21c922782))
- 前端搜索接入歌词搜索能力 ([061c39d5](https://github.com/MT-SUPER-POWER/Scopify/commit/061c39d51386874d6946426fab0d15ccf0487d11))

### 修复

- 修复乐谱结果卡片的主题色彩兼容 ([1b97e635](https://github.com/MT-SUPER-POWER/Scopify/commit/1b97e6352a36c6b0a586699c8c9734b849eea7ab))
- 没有乐谱的歌曲不再提示加载失败 ([bd0b0ce6](https://github.com/MT-SUPER-POWER/Scopify/commit/bd0b0ce6e3662b67ba06e0ec674bf9defedb54bc))
- 补齐命令搜索分类并对齐搜索页约束 ([31b088f3](https://github.com/MT-SUPER-POWER/Scopify/commit/31b088f373e029aa914ee9e73f9d7d3b08359fe5))
- 使用歌曲搜索结果展示相似视频 ([8b7b016f](https://github.com/MT-SUPER-POWER/Scopify/commit/8b7b016fc1a9d2be89f82be112e47f673dba5d5b))

## v3.0.0 — 2026-10-26

### 新增

- 点开动态改为小红书式浮层 ([f5f94696](https://github.com/MT-SUPER-POWER/Scopify/commit/f5f94696721d98ed3ae7673a9cbf0d12cd21af3e))
- 动态页改为瀑布流卡片，去掉热门话题 ([e203a769](https://github.com/MT-SUPER-POWER/Scopify/commit/e203a76995a0e85975ee5b25f7b849f61ae63864))
- 动态标题中的 #话题# 也会高亮 ([2d09977d](https://github.com/MT-SUPER-POWER/Scopify/commit/2d09977dba3081988ef4a1ca4f9438e449befc1a))
- 乐迷团筛选改为胶囊样式，名字不再被截断 ([281342eb](https://github.com/MT-SUPER-POWER/Scopify/commit/281342eb17497c36ef30392ed35a146a5ef50801))
- 动态页头部合并为一行，去掉多余的说明文字 ([2ea690e8](https://github.com/MT-SUPER-POWER/Scopify/commit/2ea690e83bba1b968e3c829c510cf54fb5fd214a))
- 动态页改为单列居中，热门话题移到页签 ([ba21a834](https://github.com/MT-SUPER-POWER/Scopify/commit/ba21a8340fc6e019aa3053d4a54eddb80f204132))
- 乐迷团聚合动态显示每条内容来自哪个乐迷团 ([74210e3a](https://github.com/MT-SUPER-POWER/Scopify/commit/74210e3a0a680e82a0bfff565625309248c18e95))
- 动态改为卡片样式，单张图片不再撑满版面 ([94df46d6](https://github.com/MT-SUPER-POWER/Scopify/commit/94df46d67f3c86f21136b62e78c4b70af4044a78))
- 优化 MV 卡片排布、悬停预览与骨架屏体验 ([d1184295](https://github.com/MT-SUPER-POWER/Scopify/commit/d1184295ff1c507beb904e8d9b277db4af374d89))
- 支持剧场模式和 T 键切换 ([b9d434af](https://github.com/MT-SUPER-POWER/Scopify/commit/b9d434afbc8e768dff35163415810c430b941d51))
- 播放器显示清晰度并支持保留进度切换 ([b32a46b0](https://github.com/MT-SUPER-POWER/Scopify/commit/b32a46b08b337cb268954fd77df1772aa70643a3))
- MV 页改为完整 YouTube 观看布局，评论区按 YouTube 复刻 ([9523f71e](https://github.com/MT-SUPER-POWER/Scopify/commit/9523f71ea99587bc8cb1589ce3a08f010d664ee3))
- MV 播放器改为 YouTube 式自定义控件，新增网页全屏 ([e6706c8f](https://github.com/MT-SUPER-POWER/Scopify/commit/e6706c8f89045619e0944e6a41aa64e8b1385232))
- 歌单与专辑新增 MV 预览，像刷视频一样逐首试听 ([c748867f](https://github.com/MT-SUPER-POWER/Scopify/commit/c748867f0fc7153eed0234636623c206bd990e6c))
- MV 卡片按 YouTube 视频卡复刻，悬停自动静音预览 ([74783099](https://github.com/MT-SUPER-POWER/Scopify/commit/747830997adc5fb849b7cc1e2c6be422687cb89f))
- MV 搜索结果改为 YouTube 式卡片 ([91e84a37](https://github.com/MT-SUPER-POWER/Scopify/commit/91e84a37cbe3dd83d5c7ce7db581239d909e45e4))
- MV 页改为 YouTube 式观看布局，并接入完整评论区 ([5497c5f2](https://github.com/MT-SUPER-POWER/Scopify/commit/5497c5f2041782fbb8b805ed425fc9e3d5ad740f))
- 评论页支持 MV，可查看、点赞、回复和发表 MV 评论 ([4ab0c312](https://github.com/MT-SUPER-POWER/Scopify/commit/4ab0c3125a4b915329f0876965f327e04162027d))
- 搜索结果接入 MV，新增「MV」分类与综合结果中的 MV 区块 ([47b421b5](https://github.com/MT-SUPER-POWER/Scopify/commit/47b421b526ceb89604ddf5a11aa06675342c813d))
- 新增 MV 播放页，可切换画质并浏览相似 MV 与精彩评论 ([75a33c12](https://github.com/MT-SUPER-POWER/Scopify/commit/75a33c1274da97bd4b6908e0e8ce91a509b7577c))
- 正在播放面板支持观看 MV，并新增「MV」卡片 ([6c0b9117](https://github.com/MT-SUPER-POWER/Scopify/commit/6c0b9117a6c2c7a88ed813c918191116a4450d82))
- 支持按 Home 键返回首页 ([cc014998](https://github.com/MT-SUPER-POWER/Scopify/commit/cc014998febcc14ece2958451080e6309853130a))
- 正在播放面板新增「相似歌曲」卡片 ([8e464bab](https://github.com/MT-SUPER-POWER/Scopify/commit/8e464bab0ffcbdaad61fb01a522a8617e90d8b1b))
- 正在播放面板新增「精彩评论」卡片 ([60972107](https://github.com/MT-SUPER-POWER/Scopify/commit/60972107306894dc5da9e5ed8b40acabb13bdc1a))
- 「关于艺人」改为大图标题样式，并新增可逐个关注的「演职人员」卡片 ([40fef86b](https://github.com/MT-SUPER-POWER/Scopify/commit/40fef86b8bcb6bf256f0702d20d2ec7aae3ea26b))
- 正在播放面板顶部改为通栏沉浸式封面，有动态封面时播放视频 ([56fea26e](https://github.com/MT-SUPER-POWER/Scopify/commit/56fea26ebdcabc493282448de9de6df610a668ac))
- 右侧面板新增「歌词」视图与歌词预览卡片，可点击任意一句跳转 ([4a7c7991](https://github.com/MT-SUPER-POWER/Scopify/commit/4a7c7991b467d912cae92bfdde8e21653bc9dc24))
- 右侧面板新增「队列」视图，宽窗口下播放队列直接停靠在面板里 ([d1881f87](https://github.com/MT-SUPER-POWER/Scopify/commit/d1881f877b838269b628bb436c7785f565057ecc))
- 前进/后退仅在桌面端显示，无法跳转时置灰，并支持 Alt+Shift+H/L ([74d43975](https://github.com/MT-SUPER-POWER/Scopify/commit/74d43975a3252fb6706924b0e43692d68fec150e))
- 去掉系统标题栏，窗口按钮并入顶栏 ([b5074abc](https://github.com/MT-SUPER-POWER/Scopify/commit/b5074abc552d6bb72c2ec183483ed7ed165b96f2))
- 正在播放面板开关时与左侧边栏一样平滑滑动 ([b9f7c438](https://github.com/MT-SUPER-POWER/Scopify/commit/b9f7c438fb3a772a2509791e43f3ff41187b82eb))
- 正在播放面板显示下一首与歌曲信息 ([56b7f73c](https://github.com/MT-SUPER-POWER/Scopify/commit/56b7f73c59bee1d0192a0be095f3e72efbef5f6b))
- 关闭正在播放面板后保留窄条，按 Ctrl+Alt+B 快速开关 ([61a49afb](https://github.com/MT-SUPER-POWER/Scopify/commit/61a49afbb942c0420c79f65908e52d403130b85f))
- 正在播放面板显示「关于艺人」卡片 ([31d81f55](https://github.com/MT-SUPER-POWER/Scopify/commit/31d81f55582b89ad2a19c31e9ec7991b5028c4fa))
- 新增右侧「正在播放」面板，显示大封面与歌曲信息 ([7772a5fe](https://github.com/MT-SUPER-POWER/Scopify/commit/7772a5fe7b8e75f8df4af0dba15d2746cbb35db6))
- 顶栏横跨整个窗口，首页按钮与搜索框居中 ([197e191c](https://github.com/MT-SUPER-POWER/Scopify/commit/197e191c6381230472811db9e1ee792413aa21f3))
- 客户端更新状态改为与其他设置项一致的样式 ([7929e96d](https://github.com/MT-SUPER-POWER/Scopify/commit/7929e96de7375f881ae73946a933669156e02090))

### 修复

- 修复托盘音量条布局并增加托盘窗口默认高度 ([26818380](https://github.com/MT-SUPER-POWER/Scopify/commit/26818380407de0543d034e11f78049b2d8f49b1c))
- 统一侧边栏歌单间距并优化歌单页头高度 ([9f0da924](https://github.com/MT-SUPER-POWER/Scopify/commit/9f0da924ffe7e3c59c080ac258274b850018ee31))
- 修复歌单内容区过渡渐变截断导致的底色断层 ([74c8db5d](https://github.com/MT-SUPER-POWER/Scopify/commit/74c8db5d89ec8df44fcdf4d63caaa4c063ff3ef5))
- 移除页头重复预留的顶部空白 ([f7cdc84e](https://github.com/MT-SUPER-POWER/Scopify/commit/f7cdc84ebbc0c8f3695dd6e9092f41d89ba5a930))
- 动态页去掉渐变背景，卡片改为不透明底色 ([44f495f4](https://github.com/MT-SUPER-POWER/Scopify/commit/44f495f4f83a7b2d2f77e5d0b27321a523e9e3a3))
- 修复错误边界策略导致的查询类型推断失败 ([9a4f1d6e](https://github.com/MT-SUPER-POWER/Scopify/commit/9a4f1d6ed2b5e98e5ab2df16c7fe7169f7178b46))
- 按栏目区分加载失败并保留可用内容 ([01c874bb](https://github.com/MT-SUPER-POWER/Scopify/commit/01c874bb24682e2b36c3d5fe438d9aacbce992b6))
- 拖动进度条松手后不再短暂回弹 ([9a074043](https://github.com/MT-SUPER-POWER/Scopify/commit/9a074043182756cbcda811a9253bee27898e3901))
- 保留搜索词并恢复默认提示词搜索 ([2dfbc850](https://github.com/MT-SUPER-POWER/Scopify/commit/2dfbc850df2bab04b1966ae33c4a62537e67e8c3))
- 收紧清晰度选择器的留白 ([c1e614a2](https://github.com/MT-SUPER-POWER/Scopify/commit/c1e614a2101dbcb7d39b0faa77d6858c96e6a195))
- 面板顶栏浮在封面上，不再在封面上方空出一条 ([1f6afdee](https://github.com/MT-SUPER-POWER/Scopify/commit/1f6afdee78e3d1ac84fd491323bbf5b3edee799e))
- 移除分类标签下重复的结果标题 ([b870f54e](https://github.com/MT-SUPER-POWER/Scopify/commit/b870f54edbe72160259710128f3359d763dd3105))
- 窗口由窄变宽、右侧面板重新出现时不再导致主布局崩溃 ([b0b0f540](https://github.com/MT-SUPER-POWER/Scopify/commit/b0b0f54061513f64f5098201b8498ff62075ba44))
- 播放栏封面垂直中线与侧边栏对齐 ([fe5daec8](https://github.com/MT-SUPER-POWER/Scopify/commit/fe5daec8d51599b7511968bc8f5ba25acc671866))
- 去除新布局下设置页为旧顶栏预留的顶部留白 ([6133f425](https://github.com/MT-SUPER-POWER/Scopify/commit/6133f425f8ad86b06387f7609dbc36e0f5bc8492))
- 启动骨架按左右栏的折叠状态还原，不再总显示默认布局 ([709b36bf](https://github.com/MT-SUPER-POWER/Scopify/commit/709b36bfe4761ccb8823b83981d42c4ebc49e9ce))
- 桌面端搜索框与首页按钮回到窗口正中 ([e787c929](https://github.com/MT-SUPER-POWER/Scopify/commit/e787c929d4d698ca7516e7288da34e31c7a56a3d))
- 切换页面时窗口标题不再闪烁 ([ea9558af](https://github.com/MT-SUPER-POWER/Scopify/commit/ea9558af7c40874fa90e8c011cf4e0c6cf9df4bf))
- 未登录时侧边栏菜单底部不再多出一条空分隔线 ([9240f677](https://github.com/MT-SUPER-POWER/Scopify/commit/9240f6777cdad4646613b88509099a3bc77a96bd))

### 优化

- 头像改为更大气的深色圆盘样式，顶栏整体比例向 Spotify 看齐 ([65d1275f](https://github.com/MT-SUPER-POWER/Scopify/commit/65d1275f784c0e20fba5836e71ed0c267bbf0cb6))
- 启动加载时预留正在播放面板位置，避免布局跳动 ([59f5ec9a](https://github.com/MT-SUPER-POWER/Scopify/commit/59f5ec9ab196dcf09a538d06ad41f85f09502de3))
- 默认窗口尺寸调整为 1600×900 ([ac222ae8](https://github.com/MT-SUPER-POWER/Scopify/commit/ac222ae84a202a9e342f7143e7e9ac07fc961a65))
- 底部播放栏高度降低，界面更紧凑 ([db22f24f](https://github.com/MT-SUPER-POWER/Scopify/commit/db22f24f6e6d997a53e3831410419c89a4240b33))

## v2.2.3 — 2026-10-25

### 新增

- 节拍跃动模式下，莱茵档案跟着鼓点起伏 ([ddebdd6f](https://github.com/MT-SUPER-POWER/Scopify/commit/ddebdd6f24e17afe96de8307dad260873fcbdb35))
- 莱茵律动方式新增「节拍跃动」选项 ([ec38dd46](https://github.com/MT-SUPER-POWER/Scopify/commit/ec38dd46979283f4ffcccd415ad2a67c4a0ce0fb))
- 新增莱茵背景的鼓点检测 ([1b54adba](https://github.com/MT-SUPER-POWER/Scopify/commit/1b54adbae71461498c1ef814ccb47341b8310083))
- 通知铃铛显示更新下载的环形进度 ([184a82fc](https://github.com/MT-SUPER-POWER/Scopify/commit/184a82fc0584f731401ab1778555508a8a8167b6))
- 更新下载完成后退出应用即自动安装 ([a6ed235c](https://github.com/MT-SUPER-POWER/Scopify/commit/a6ed235c7e15ff9206d911bf362ac0ec1b3f6aba))

### 修复

- 莱茵原有三种律动重新跟随音乐强弱起伏 ([c1dca55a](https://github.com/MT-SUPER-POWER/Scopify/commit/c1dca55ab40aec4be641d1a7cced0638494a09da))
- 更新版本后不再丢失关闭行为等桌面设置 ([1e36cce8](https://github.com/MT-SUPER-POWER/Scopify/commit/1e36cce8b8d5bef6e27b72535538defbcf3aca63))
- 鼓点检测不再漏掉重拍之间的轻拍 ([e26d67a2](https://github.com/MT-SUPER-POWER/Scopify/commit/e26d67a246e4459a30d52de84f432c9a83ae9dfc))

## v2.2.2 — 2026-10-25

### 新增

- 取出的档案发出琥珀暖光照亮同列 ([982581e8](https://github.com/MT-SUPER-POWER/Scopify/commit/982581e8d78be1fe3cd0e13333f60a1b5df70f91))
- 莱茵背景明暗切换从当前档案向外扩散 ([4d1f8523](https://github.com/MT-SUPER-POWER/Scopify/commit/4d1f85232bb4dff9d4642e0a48a2234f9747b186))
- 切歌时档案带起同列山脊与涟漪 ([2e7265a5](https://github.com/MT-SUPER-POWER/Scopify/commit/2e7265a57df440e0bb117e61223d2f0b02e0717e))
- 莱茵背景换用暖色光照与纸面晕染 ([b82a5680](https://github.com/MT-SUPER-POWER/Scopify/commit/b82a5680ad7f35161dfa08685e85ba09319f9d84))

### 修复

- 取出档案的螺钉与内衬不再跟着玻璃变透明 ([8d5c1e34](https://github.com/MT-SUPER-POWER/Scopify/commit/8d5c1e341f911556865a7e429be53c3a796f4e3f))

### 优化

- 莱茵背景切歌时不再卡顿 ([db55d653](https://github.com/MT-SUPER-POWER/Scopify/commit/db55d65337bdea3d394a416391e3a8370ba52198))

## v2.2.1 — 2026-10-25

### 新增

- 在命令面板内完整调整灵动岛设置 ([19907494](https://github.com/MT-SUPER-POWER/Scopify/commit/199074944549ef1e8afe60b596aecf50ef599f39))
- 新增播放进度刷新率设置 ([45ee62ef](https://github.com/MT-SUPER-POWER/Scopify/commit/45ee62ef9664d40977e227995e74bf152d8ca6c3))

### 修复

- 背景跟随电台封面取色 ([bf5b5e67](https://github.com/MT-SUPER-POWER/Scopify/commit/bf5b5e67f321c78a05f855891b011bd129cee257))
- 再按搜索快捷键可收起歌单搜索 ([2075c953](https://github.com/MT-SUPER-POWER/Scopify/commit/2075c953d7fb8a4106052103808cf861ec5d49ff))
- 返回私人电台时保留原歌单 ([5eaf283d](https://github.com/MT-SUPER-POWER/Scopify/commit/5eaf283dc4e6bd024e978437c7bb1977d1c89cf6))
- 灵动岛间奏保持空白并避免省略号混入歌词 ([dacb73f7](https://github.com/MT-SUPER-POWER/Scopify/commit/dacb73f7fb5546026af9dfe6291849c828387cfd))
- 灵动岛换行动画默认使用平滑效果 ([8456d8b7](https://github.com/MT-SUPER-POWER/Scopify/commit/8456d8b7cf84bb9356a59ec0a1bcf5c5eb77a65f))
- 下拉菜单跟随应用主题显示 ([ab9e6204](https://github.com/MT-SUPER-POWER/Scopify/commit/ab9e620493a19088b05ca6979c1825edf4bc5cc1))
- 支持快捷切换灵动岛与任务栏歌词 ([95e0902b](https://github.com/MT-SUPER-POWER/Scopify/commit/95e0902b07ea5a374c6c1083ddf74641964fb69d))
- 热门歌曲页随歌手封面显示取色背景 ([3b78858b](https://github.com/MT-SUPER-POWER/Scopify/commit/3b78858bf0a90e8e43f5bd20163fdda917b57cbe))
- 显示下载进度并整合更新状态与操作 ([3b760f68](https://github.com/MT-SUPER-POWER/Scopify/commit/3b760f6807508e925b1fb738df4eb02c486c0866))

### 优化

- 减少伴随歌词逐帧重复渲染 ([dd2deb80](https://github.com/MT-SUPER-POWER/Scopify/commit/dd2deb8007915aa95d07bad205004edf34150a68))
- 打开歌单、歌手等页面时内存不再大幅飙升 ([0a7b4a16](https://github.com/MT-SUPER-POWER/Scopify/commit/0a7b4a165f7bfabee1dd91aaf693778c88cbf40d))
- 降低灵动岛与任务栏歌词的逐帧计算开销 ([7f523b7c](https://github.com/MT-SUPER-POWER/Scopify/commit/7f523b7c1708ffd46fff7c6c2567222b2cff074d))
- 播放时快捷键监听不再让界面每帧重绘 ([f5204167](https://github.com/MT-SUPER-POWER/Scopify/commit/f5204167315a69a6ddd9445db241f968b5278826))
- 主窗口隐藏到托盘后停止后台渲染 ([3b4674af](https://github.com/MT-SUPER-POWER/Scopify/commit/3b4674afe0c880f253620f88199953c9aa0da869))

## v2.2.0 — 2026-10-25

### 新增

- 云盘歌曲在网易云没有歌词时，显示上传文件里自带的歌词 ([b06fdcbf](https://github.com/MT-SUPER-POWER/Scopify/commit/b06fdcbff9932527a7f57645dd2325aa4be97916))
- 资料库新增「我的云盘」，可播放、上传、匹配、下载和删除云盘歌曲 ([45ebb97f](https://github.com/MT-SUPER-POWER/Scopify/commit/45ebb97fcc276315d161fc2127c4b39113eab1b3))
- 歌单操作栏右侧的搜索与视图按钮大小统一 ([8fd10df2](https://github.com/MT-SUPER-POWER/Scopify/commit/8fd10df2b4c029fccf6362461b8ffd9962ebb777))
- 窗口标题显示正在播放的歌曲 ([f0cf7ca0](https://github.com/MT-SUPER-POWER/Scopify/commit/f0cf7ca0ac5053acd3a695386e310833f176a377))
- 歌单标题旁新增创建歌单按钮 ([94140839](https://github.com/MT-SUPER-POWER/Scopify/commit/941408390bbd28d11c6fa8837074e5f83915ebc7))
- 未登录打开动态只显示标题和一行淡提示，去掉渐变背景和登录按钮 ([5a266ffd](https://github.com/MT-SUPER-POWER/Scopify/commit/5a266ffd2c57c0e14f52dd6a6dd7a605ec3d28f7))
- 歌单无歌曲或搜索无结果时改为淡图标提示，重新加载按钮不再是醒目绿色 ([f4cd5412](https://github.com/MT-SUPER-POWER/Scopify/commit/f4cd5412c59c05f804857b997925e01cf3d3ae18))
- 未登录打开我的播客只显示一行淡提示，不再弹出登录卡片 ([70c23859](https://github.com/MT-SUPER-POWER/Scopify/commit/70c238591023212c46f03ba53b595f14db1dc823))
- 任务栏图标显示当前歌曲播放进度 ([34149d4b](https://github.com/MT-SUPER-POWER/Scopify/commit/34149d4b150232755a23109b94f932feb52f2617))
- 未登录打开我的收藏只显示一行淡提示，不再弹出登录卡片 ([df6558ea](https://github.com/MT-SUPER-POWER/Scopify/commit/df6558ea4faa1623c8cc5b22da97d4d3b46a24db))
- 未登录打开私人电台只显示一行淡提示，不再弹出登录卡片 ([af513759](https://github.com/MT-SUPER-POWER/Scopify/commit/af513759fe506bf6888f1c9bb75f8e3e47366977))
- 未登录打开最近播放只显示一行淡提示，不再弹出登录卡片 ([acaff410](https://github.com/MT-SUPER-POWER/Scopify/commit/acaff410f9f94e98acaf8f7745ea891d5c9ac7cd))
- 未登录打开喜欢的音乐只显示一行淡提示，不再弹出登录卡片 ([31f6afad](https://github.com/MT-SUPER-POWER/Scopify/commit/31f6afad616590931a04bfdefd03fe2e9509ccbe))
- 喜欢、收藏和播客的空列表改为淡图标提示 ([3a6d60cb](https://github.com/MT-SUPER-POWER/Scopify/commit/3a6d60cbeca9e74e04079d8ab16250abfeb606b0))
- 加载失败提示改为淡图标加轻量重试按钮，不再满屏醒目 ([675d5e23](https://github.com/MT-SUPER-POWER/Scopify/commit/675d5e23a2455978706655f853ba30152b37f49f))

### 修复

- 没有封面的歌曲显示默认云朵图，无专辑的歌曲不再跳到空专辑页 ([c20f4369](https://github.com/MT-SUPER-POWER/Scopify/commit/c20f436968f5505be17c82add3c6e4ebacd86d40))
- 歌单状态卡片按钮恢复正常高度与悬停放大 ([4fb23c32](https://github.com/MT-SUPER-POWER/Scopify/commit/4fb23c328386478ec106cc73781880e35856d0b1))
- 歌单状态卡片按钮悬停时不再缩成一点 ([25a1c920](https://github.com/MT-SUPER-POWER/Scopify/commit/25a1c9207b2103f2780a4743667c283892b3cd9e))
- 未登录时右上角头像不再是醒目的绿色圆标 ([83e076ff](https://github.com/MT-SUPER-POWER/Scopify/commit/83e076ffd7b0a22ee6ddf7bb2fe5e6dab2e1431c))
- 侧边栏加载骨架与实际布局对齐，加载完成不再跳动 ([45a9d464](https://github.com/MT-SUPER-POWER/Scopify/commit/45a9d464f02e576bbdd627c37ae84c86236162e3))
- 未登录时侧边栏不再显示登录提示卡片 ([3ca36fe3](https://github.com/MT-SUPER-POWER/Scopify/commit/3ca36fe36ef1f64501b366c9864efac22b6b47e2))
- 未登录时我的收藏和我的播客不再渲染顶部渐变背景 ([d53a126f](https://github.com/MT-SUPER-POWER/Scopify/commit/d53a126f16721688fb70b4bd725342b8d16bb73e))
- 专辑加载失败时不再显示半透明骨架，只留居中的重试提示 ([96f3da40](https://github.com/MT-SUPER-POWER/Scopify/commit/96f3da40cac13c508e340dcda733e443b3cd8137))
- 歌单加载骨架与实际歌曲列表对齐，加载完成不再跳动 ([730ab68c](https://github.com/MT-SUPER-POWER/Scopify/commit/730ab68c0fcbc6d198d55524a8ca7b04eccc6157))
- 打开设置时定位到对应设置区域 ([6f93aba9](https://github.com/MT-SUPER-POWER/Scopify/commit/6f93aba997bc26630d8171d2ce31fe5c85343595))

## v2.1.1 — 2026-10-24

### 修复

- macOS 更新改为引导下载并手动安装 ([1cf30d06](https://github.com/MT-SUPER-POWER/Scopify/commit/1cf30d0621d70b6e21a866b0fada11d7701ffdad))
- 更新设置中持续显示当前客户端版本 ([d4b539cf](https://github.com/MT-SUPER-POWER/Scopify/commit/d4b539cfedb0ae1a3974b20f035d0e38d1b2a793))

## v2.1.0 — 2026-10-24

### 新增

- macOS 菜单栏歌词与播放控制可分别开关 ([2216d003](https://github.com/MT-SUPER-POWER/Scopify/commit/2216d00396485def46f4c68554227241e2bb840e))
- macOS 菜单栏显示实时歌词，播放按钮更紧凑醒目 ([bb8b8af7](https://github.com/MT-SUPER-POWER/Scopify/commit/bb8b8af7e0f232539e8060c2e2ff89d2db92668d))
- 桌面歌词操作栏添加单色品牌标识 ([d670547e](https://github.com/MT-SUPER-POWER/Scopify/commit/d670547e41691c06f4eebc3821184c975f6701d2))
- macOS 菜单栏新增歌名与播放控制，点 Dock 不再退出桌面壁纸 ([7ca2301e](https://github.com/MT-SUPER-POWER/Scopify/commit/7ca2301eda150deadd9c1e6763694b33b818acdc))
- 新增 macOS 菜单栏图标与 Dock 右键菜单 ([70cc78e2](https://github.com/MT-SUPER-POWER/Scopify/commit/70cc78e2c13d6a160158cfb007baaafe3822c2dc))
- 使用统一 Rust 模块支持双端桌面壁纸 ([a2d36427](https://github.com/MT-SUPER-POWER/Scopify/commit/a2d36427ae0cf762ef28b91086a0efd3999a2a01))

### 修复

- 修复桌面端 renderer 模块被 gitignore 导致 CI 缺失的问题 ([6346e949](https://github.com/MT-SUPER-POWER/Scopify/commit/6346e94912f4a4c5029ffbb81cecc321939c1d8b))
- 调整 macOS 菜单栏播放按钮的间距与粗细 ([3568e286](https://github.com/MT-SUPER-POWER/Scopify/commit/3568e28615546273b73bc886d51cdba55a684de4))
- 修复 macOS 壁纸类型与托盘防抖 ([d5bb9573](https://github.com/MT-SUPER-POWER/Scopify/commit/d5bb9573dc861a5c341e7888efc7ea57fa9b0ae0))
- 修复隐藏 Dock 时桌面壁纸意外退出 ([0e48e192](https://github.com/MT-SUPER-POWER/Scopify/commit/0e48e1925ea48b7352bce28385c6ab78898cfe7e))
- 修复更新说明文字穿透底部按钮栏 ([b1fcc70e](https://github.com/MT-SUPER-POWER/Scopify/commit/b1fcc70e4f66530b38a2638351c6e7497790837d))
- 修复 macOS 安装包缺少完整临时签名 ([a3cfcdcc](https://github.com/MT-SUPER-POWER/Scopify/commit/a3cfcdccd430badb9ed8b70bbc8024227104472a))

## v2.0.4 — 2026-10-24

### 新增

- 补充更新说明自动生成与发版前预览指南 ([233a3f60](https://github.com/MT-SUPER-POWER/Scopify/commit/233a3f605adecf3b5c53d6ff597a1bdce16ac9ba))
- 点击大标题查看完整更新记录 ([c21ab624](https://github.com/MT-SUPER-POWER/Scopify/commit/c21ab6241dabead927aa968b447eab4d82c87aac))
- 新增「花火」烟花歌词样式 ([a09a41e7](https://github.com/MT-SUPER-POWER/Scopify/commit/a09a41e74eeb68405073eb0c5795a3c218798257))
- 均衡器界面焕新，效果分组并支持一键复位 ([712f28ba](https://github.com/MT-SUPER-POWER/Scopify/commit/712f28ba5d8ba983d09849bc0f9da968a55dee08))
- 均衡器改为可拖动的频响曲线，调节时曲线实时跟随 ([6845e547](https://github.com/MT-SUPER-POWER/Scopify/commit/6845e547a6587b4df69e6bbcb3676a446b6f96ed))
- 支持快速调节莱茵配色与律动 ([442a6b08](https://github.com/MT-SUPER-POWER/Scopify/commit/442a6b08af1d98f24c7ef624cd3dc9ac72d3fa4c))
- 完善播放面板与歌词背景快捷调节 ([9ef005fa](https://github.com/MT-SUPER-POWER/Scopify/commit/9ef005fabd336a89af7f61e0e7d1699663b02f6a))
- 统一歌词样式与主题库设置界面 ([ba419e82](https://github.com/MT-SUPER-POWER/Scopify/commit/ba419e82259e92f9dbfcc68b3513061945717f38))
- 统一 Folia 窗口与面板调节样式 ([3aa05f05](https://github.com/MT-SUPER-POWER/Scopify/commit/3aa05f054d7f8a0c95c7b4d5c622033fc8123110))
- 播放页面板换成 Folia 新版设计，歌词样式可横向切换并自选随机池 ([db270dc9](https://github.com/MT-SUPER-POWER/Scopify/commit/db270dc9fd946b6a6e7b06a9ec20c9b242c0bcfb))
- 歌词可以导出为 LRC 或逐字 YRC 文件 ([a7c9a107](https://github.com/MT-SUPER-POWER/Scopify/commit/a7c9a10751afea33b6bfe19a7fb549f9bcad78c5))
- What's New 改用更好读的文档排版，按新增、修复、优化列出每个版本的变化 ([cbe5fa1b](https://github.com/MT-SUPER-POWER/Scopify/commit/cbe5fa1b2e23d08924680c708440ed3dbd528cb5))

### 修复

- 修复 Sora 星空背景无法显示 ([ed5847c1](https://github.com/MT-SUPER-POWER/Scopify/commit/ed5847c14022d3115483a10821c558772c225001))
- make sure the icon for web tab ([f7b8638f](https://github.com/MT-SUPER-POWER/Scopify/commit/f7b8638fc504839e5191be6817b0ba2ad2889a07))
- 修复可视化设置面板中歌词预览的水合错误 ([f4bd8756](https://github.com/MT-SUPER-POWER/Scopify/commit/f4bd8756ec981e3243c675e49f3311fa75e75911))
- 外部链接改用系统默认浏览器打开，不再弹出应用内窗口 ([6e404cf2](https://github.com/MT-SUPER-POWER/Scopify/commit/6e404cf2b5fbc78b87af7550ca5615d4b6c942a7))

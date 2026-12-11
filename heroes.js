// 英雄名单与头像（2026 第 5 赛季，共 55 名）
// 数据来自群友 CAPABARA 的 RollW（https://github.com/Ayay6/RollW），其数据源为 OverFast API，同步于 2026-12-03。
// 头像直接引用暴雪官方 CDN，不做转存。2026 新英雄中文名由 Sean 按国服叫法校对。
// 新英雄上线：加一行 [英文名, 中文名, 职责, 头像文件名]；CDN 没有时可放本地 /img/xxx.webp。
export const ROLES = {
  tank: { cn: '重装', en: 'Tank' },
  damage: { cn: '输出', en: 'Damage' },
  support: { cn: '支援', en: 'Support' },
}

const CDN = 'https://d15f34w2p8l1cc.cloudfront.net/overwatch/'
const LIST = [
  ['D.Mon', 'D.Mon', 'tank', 'a46c60b8562fdbd0b8308396d0808f7606fba208bc67cccf3f82fe56d2c73b9d.png'],
  ['D.Va', 'D.Va', 'tank', 'df5a5532862d9292634fb3dc0e51a4705aa601de65e5e815513ccc663d84de56.png'],
  ['Domina', '金驭', 'tank', '1161c112292c56c052c0ae711792fcde06e3251b98bc9709e582dd7585b5dcd6.png'],
  ['Doomfist', '末日铁拳', 'tank', 'ff5c54f43ad253c7faeda9c4ed31d42582ea6b19205d197866f3dd0c0aa14c16.png'],
  ['Hazard', '骇灾', 'tank', 'ca48b96dbae6ea7f58ce8a5e73513c8c62b1685bdbf258020fb78bb21a008b5f.png'],
  ['Junker Queen', '渣客女王', 'tank', '06eeecb359f311f43a8f5121d4f9f3a93c565d70b30e94ef543c05596c9a39dc.png'],
  ['Mauga', '毛加', 'tank', '33d39bb439c08975197fc52eff4874716839711b5356c4fdc174f9c24bac1d0e.png'],
  ['Orisa', '奥丽莎', 'tank', 'a73958a28551f5254f3ab3f97c5f5f8d698a95c0b6a515d1a2b1caac169205a6.png'],
  ['Ramattra', '拉玛刹', 'tank', 'ddef7c9fb8ce4256e8508196b486f81950efe7aaa6cf27fec4668beb4cd15774.png'],
  ['Reinhardt', '莱因哈特', 'tank', '551fbe070c16fdfcc17f7f1de63af22c53e7d2f1340fc2f3172441504527bc4e.png'],
  ['Roadhog', '路霸', 'tank', '89ddf07e4b619ed96169042e296a1b8856d102746f35add88284b44a9a5a6a03.png'],
  ['Sigma', '西格玛', 'tank', 'a4c032fa466c9a6d9c6974747635d7ef910027f91cd58892af0c899db565f92d.png'],
  ['Winston', '温斯顿', 'tank', '46a10db3aa908c590ddc4e7606376a88143d1f1306ecfbea043263040f9529a5.png'],
  ['Wrecking Ball', '破坏球', 'tank', '9ef1d58867136e0b26f928d896000b9dab216118f6e2f59e53f2e975e1e27afa.png'],
  ['Zarya', '查莉娅', 'tank', '9b6f63cc66ddf9d5e0862173c733cc0d2e574c5c89357798d91b93b2f95a7080.png'],
  ['Anran', '安燃', 'damage', '2c38b41d79a1ce9a08b9ad8eb7edf3ff819bd448af16a5815be8c7fdb7203aa0.png'],
  ['Ashe', '艾什', 'damage', '4076bbaa2eb52a0bfe612434071e56e7702d5454473dbbea2f9e392a9d997a94.png'],
  ['Bastion', '堡垒', 'damage', '4ede795c2a681aaccfa72d0c901cba0cb8a2c292fd6a97b2ba9faed161c2d184.png'],
  ['Cassidy', '卡西迪', 'damage', '9240cd64cc8ef58df9acbf55204ab1b5d8578f743fda5931f0dbccbd75ab841b.png'],
  ['Echo', '回声', 'damage', 'd4f2d5b0c2b7e82d61353186c5f23152ccba9d3569b50839aa580dca3e9114ba.png'],
  ['Emre', '埃姆雷', 'damage', 'c51e2f698138861c0e3b6cfab3c3ca9d67fd709be175e7c397aa6f2649712a30.png'],
  ['Freja', '弗蕾娅', 'damage', '811963897c352d9f178bec882d94bd0281074feee7c429c5145b6b8ea8ebe862.png'],
  ['Genji', '源氏', 'damage', '156b12c20b1aea872c1eeb5bb37a7de1047b2ab30ecefd0663a8925badde1ea8.png'],
  ['Hanzo', '半藏', 'damage', '78b61c3e806fb26b02b8980fba62189155074fc15bd865b0883268e546030be5.png'],
  ['Junkrat', '狂鼠', 'damage', '7660b9fc6f25f30858fdd8797fe0d52b2306f1e78fef99843f58a274e69af046.png'],
  ['Mei', '美', 'damage', '4a55ced3bd597fb08e0fde9dc007f8543ac616ba98ca3db9b0e4d871a8ae17f8.png'],
  ['Pharah', '法老之鹰', 'damage', '60ac2d5de4a6d34644d8872233da402f1436c87f804bb11a21661bb30bf4a51f.png'],
  ['Reaper', '死神', 'damage', 'dc6ff07ac790c00dc95a40882449617bb6e0e38906b353a630cffe0c815270a9.png'],
  ['Shion', '死怨', 'damage', '070481cf871590a2b45a51d1335f9fe3d65eb4e4d361ecdd998b34fae2ed65d5.png'],
  ['Sierra', '西拉', 'damage', '4bfd3d8b95844231115cb5bf4db03344c71bc3e865189c52403b2dc51438e63a.png'],
  ['Sojourn', '索杰恩', 'damage', '82b8c1b8765dcb9a0ba16e343c3516bf324c771ac81e9878473280216e70a889.png'],
  ['Soldier: 76', '士兵：76', 'damage', 'c93b5f0a528c40473188f77cc2a267aee7d5b6cf5c9e104105d634b4388674e2.png'],
  ['Symmetra', '秩序之光', 'damage', 'ebec57e8bd68b3d4383edfeb34f8f52dd0b94a6467d594c2fee722e8a97c32aa.png'],
  ['Torbjörn', '托比昂', 'damage', 'ce17118cedc29b0d2ac1e059666bed36b9531c85079b0b894bb402d12c917ba9.png'],
  ['Tracer', '猎空', 'damage', '4504f6f15cb3feaa92ecd38e01dcf751cb5abdac2e0bb52d0555727e53277502.png'],
  ['Vendetta', '斩仇', 'damage', 'cf8ffb52b6f315546d5e94e9d6defad5a2c570798776956de23f47536f9529da.png'],
  ['Hudson', '哈德逊', 'damage', 'd264b22e6ddd205ff85afb6711ad1c1eeaeb812a9f2b0b9a0a54d3df0db9c10e.png'], // 2026-12-04 新英雄，大招台词待公布
  ['Venture', '探奇', 'damage', 'dcab9123f5f55df22e54d4e797de43c71b917e0149dd059a7fd6136f48464cd0.png'],
  ['Widowmaker', '黑百合', 'damage', '6e4702b45f196aaf51555cf57327322721f45458b17f5f0643ed008a88378259.png'],
  ['Ana', '安娜', 'support', '985b06beae46b7ba3ca87d1512d0fc62ca7f206ceca58ef16fc44d43a1cc84ed.png'],
  ['Baptiste', '巴蒂斯特', 'support', 'd4e6f1ca45d9f88fa89260787397f141a6f007b14e5b26698883b6a17bab9680.png'],
  ['Brigitte', '布丽吉塔', 'support', '795fba91376d87d441a7f359ae12a3175dfa95825ccc4414cc6b95b129fc4cb0.png'],
  ['Doctrine', '血律', 'support', '2492a15c575c12314907d0d77501ec337b4d56796bc7f03e5dfb50d415612bae.png'],
  ['Illari', '伊拉锐', 'support', 'ce42d1455e03e79f321345fea84b27a8918b5db8bd7ab9b2ca9e569606ede9e4.png'],
  ['Jetpack Cat', '飞天猫', 'support', '03a184cd0de27091e0099ac22635ad9615a8f6997881a5c25cc5f2444764f729.png'],
  ['Juno', '朱诺', 'support', 'c0167d251e57b0aa2b1e16c37d87f0e7c77263db9dd0503d77b5f2589bf3e4a0.png'],
  ['Kiriko', '雾子', 'support', '408603fe037e8576078eaac5eab2fb251489ced4003b11f5f522776d43d0b83d.png'],
  ['Lifeweaver', '生命之梭', 'support', '3376515cebed0904012e67e956f6d1b9c12e03da642845eeaf787b7e4c7b339d.png'],
  ['Lúcio', '卢西奥', 'support', '040bb13f5123ab93faad2f95627ba184608aef4b2469a4d3003859c7087df044.png'],
  ['Mercy', '天使', 'support', '3bfb8bd8ec827e53d870f1238ab73d8aa1f5dbfbcfaaf7f96ffcd35b5c6102ab.png'],
  ['Mizuki', '瑞稀', 'support', 'a9733c2367e0cbd70b9316fd2e1e17028653ec56d0051ea6ff098531dc4f99fc.png'],
  ['Moira', '莫伊拉', 'support', 'f48f8485056d5d00dad195859188d23e50f7126b8b08b5646f46ef1b42f5e1de.png'],
  ['Sombra', '黑影', 'support', '47727b02a16e3bd7b2447d86ae1edf11587bc320b2aecb4f2f16a7ca4ad4e8a0.png'],
  ['Wuyang', '无漾', 'support', '4959500b495b35c0908be2abda56b53f2601b2c5cc39a1cfde8df1bffd38d66d.png'],
  ['Zenyatta', '禅雅塔', 'support', '7d1546b1541a8afc39353f9337a408d6275a141b0432b7e560ef61579996b0fc.png'],
]

export const HEROES = LIST.map(([en, cn, role, img]) => ({ id: en, en, cn: cn || en, role, img: img ? (img.startsWith('/') ? img : CDN + img) : '' }))
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]))

// 大招台词（落定后气泡显示）。按 Sean 2026-12-04 给的表格取“友方听到”的版本，部分由 Sean 改写；括号里的说明不显示。
export const ULT = {
  // 重装
  'D.Va': '正在启动自毁程序！', Zarya: '随意开火！', Reinhardt: '为了十字军！', Roadhog: '(哇哈哈哈..狂笑中...)',
  Winston: 'RUA!', Orisa: '面对你的命运！', Doomfist: '毁天灭地!', 'Wrecking Ball': '地雷, 已部署.',
  Sigma: '这是, 什么旋律?!', 'Junker Queen': '清算时间到!', Ramattra: '把他们撕成碎片！', Mauga: 'SSVGG!',
  Hazard: '拆个粉碎!', Domina: '遵从我的设计！', 'D.Mon': '游戏结束！',
  // 输出
  Hanzo: '让巨龙吞噬你！', Bastion: '!#%##&$*!@', Pharah: '火箭弹幕来袭！', Widowmaker: '没人能逃出我的眼睛。',
  Cassidy: '都站好了！', Junkrat: '女士们，先生们，炸弹轮胎滚起来啦！', Tracer: '接着!', Mei: '雪球，冻住他们！',
  'Soldier: 76': '战术目镜启动！', Reaper: '正在肃清敌人！', 'Torbjörn': '熔火核心!!!', Genji: '人龙合一！',
  Symmetra: '现实由我掌控！', Ashe: '鲍勃! 别傻愣着!', Echo: '正在复制……', Sojourn: '到此为止了!',
  Venture: '轰轰钻机, 隆隆震地!', Freja: '努王嘎达!', Vendetta: '惩戒! 降临!!', Anran: '火羽焚天!',
  Emre: '搜索，歼灭。', Sierra: '部署R.O.T.H.无人机!', Shion: '看清我现在的模样！',
  // 支援
  'Lúcio': '哦，在这停顿！', Mercy: '英雄不朽！', Zenyatta: '感受宁静！', Ana: '纳米激素已注入！',
  Sombra: '电磁脉冲启动！', Moira: '屈服于我!', Brigitte: 'Alla till mig!', 'Jetpack Cat': '喵喵喵——!', Baptiste: '火力全开！',
  Kiriko: '灵狐, 为你引路!', Lifeweaver: '生命守护生命！', Illari: '直面旭日！', Juno: '欢迎进入轨道!',
  Wuyang: '力挽狂澜!', Mizuki: '结界庇护我们！', Doctrine: '拥抱你的救赎！',
}

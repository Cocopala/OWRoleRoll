# OW Role Roll

> 🎲 **致谢：灵感与英雄数据（含头像地址、中文名）来自群友 CAPABARA 的 [RollW](https://github.com/Ayay6/RollW)。**

和朋友一起实时认领位置、定职责、选英雄的小网页（最多 12 人）。

- 打开网页 → 输入游戏 ID 点“进入”（首页是盖在主界面上的遮罩）。右上角点自己的名字可原地改名。默认大家进同一个房间，`?r=房间号` 可开小房间
- 模式：少于5人组排 / 5人组排（职责锁定 1-2-2）/ 6人组排 / 5v5 内战 / 6v6 内战
- 核心：定职责后点“🎲 随机”从该职责池随机分配英雄，“🎲 全队随机”一次给所有人随机，同队永不重复
- 禁选投票：发起后每人点 1~2 个想禁的英雄，结束时票最多的被禁，随机自动跳过
- 今晚统计：每局开打前点“✅ 记录本局”，统计每人局数、职责、常用英雄和英雄出场排行
- 内战随机分队
- 实时同步：浏览器点对点（WebRTC，[Trystero](https://github.com/dmotz/trystero)，经公共 Nostr 中继握手），无需服务器和账号
- 英雄名单在 `heroes.js`，新英雄加一行即可
- 本地测试：`python3 -m http.server`，打开 `?local=1` 用同一浏览器多标签模拟多人

英雄头像直接引用暴雪官方 CDN（不转存），仅供朋友间非商业使用。Overwatch 是 Blizzard Entertainment 的商标，本项目与其无关。

## 开源协议

本项目代码采用 [MIT License](LICENSE)，可自由使用、修改、分发，保留版权声明即可。
不包含在内：守望先锋英雄名称与头像（© Blizzard Entertainment）、`vendor/trystero.js`（Trystero，MIT）、来自 [RollW](https://github.com/Ayay6/RollW) 的英雄数据（遵循原项目条款）。

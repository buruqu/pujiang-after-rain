# 沿街看上海 · 浦江入夜

**[去五楼试购](https://buruqu.github.io/pujiang-after-rain/?at=endcap)**　·　[挑一件商品去看](https://buruqu.github.io/pujiang-after-rain/shop/)　·　[从南京东路出发](https://buruqu.github.io/pujiang-after-rain/?front=wall)　·　[选择画质](https://buruqu.github.io/pujiang-after-rain/)

[![百联 ZX 五楼特展货架，点击进入三维场景](shop/shelf.webp)](https://buruqu.github.io/pujiang-after-rain/?at=endcap)

用电脑上的 Chrome 或 Edge 打开链接，允许硬件加速。每人独立漫游，免登录。选品册可以把你直接带到 166 款原创小物中任一件的柜前。试购全程在街景中完成，价格只供体验，无真实扣款。

### 把第一件小物带走

1. 准星对着垂耳兔时按 **X**，移动鼠标看背面，滚轮拉近。按 **E** 放入篮子，也可以用 **X** 放回。
2. **Q** 打开篮子，左右键选择，**X** 退回。一次最多选四件。按 **回车** 沿通道走向 02 号机，**Esc** 可以中途停下。
3. 扫码后按 **E** 确认，再按 **E** 提走纸袋。**I** 看最近一张小票，**P** 保存图片。存档随当前浏览器保留。

| 继续逛 | 在街景里操作 |
| --- | --- |
| [沿街与商场](https://buruqu.github.io/pujiang-after-rain/?front=wall) | 点击画面后移动鼠标环视，W A S D 走动，J 换位置，N 换画，O 调画质 |
| [地下抓机](https://buruqu.github.io/pujiang-after-rain/?machine=claw8) | E 就位，W A S D 移爪，空格下爪 |
| [节拍机](https://buruqu.github.io/pujiang-after-rain/?machine=beat4) | E 就位，空格开局，D、K 击打 |
| [浦东滨江](https://buruqu.github.io/pujiang-after-rain/?river=gold) | L 选江岸，R 选路线，C 取景 |

## 仓库怎么读

这里是 GitHub Pages 实际运行的静态游戏。想看交互，建议从下表的前三行开始。链接均指向本版在线运行的文件。

| 想了解什么 | 从哪里看 | 继续追踪 |
| --- | --- | --- |
| 一件商品怎么带你到货架前 | [选品册](shop/index.html) → [筛选与定位](shop/catalog-046a7bb6093a8b67.js) | `drawCard` 把货号变成 `?at=stock-…`，点进后由街景定位 |
| 商品怎样被拿走、扫码和装袋 | [试购程序](shop/checkout-604bbc053b8171b4.js) | [按键与步行](shop/checkout-604bbc053b8171b4.js#L1620) → [篮子与小票](shop/checkout-604bbc053b8171b4.js#L35) → [三维动作](shop/checkout-604bbc053b8171b4.js#L1313) |
| 为何只加载眼前的街区 | [分区加载](game/stream-5e4bc45ecc8d806d.js) | `anticipate` 预取，`compressed` 取用，`fetchAdaptive` 验证缓存并处理慢网 |
| 入口怎么连到街景 | [首页](index.html#L751) → [场景程序](game/walk-7eeaa7b1919f4f26.js) | `start` 按依赖启动。场景和 Three.js 合并、压缩为一个文件 |
| 模型和纹理放在哪 | [资源索引](game/districts-eb119c75df631cc4.js) → [p/](p/) | 索引将逻辑名称映射到摘要、字节数与格式。文件名采用摘要的前 32 位 |
| 取景、海报与材料出处 | [取景预览](views/) · [制作与署名](credits.txt) | 预览随取景操作加载，沿街大屏每 30 秒换画 |

文件名里的短串来自内容摘要。根目录里旧的 `walk-*` 和 `districts-*` 只为上一版首页缓存保留，当前版本以 [index.html](index.html) 引用为准。保留目录结构，用静态 HTTP 服务打开仓库根目录即可本地试玩，例如在仓库目录运行 `python -m http.server 8000 --bind 127.0.0.1`，访问 `http://127.0.0.1:8000/`。网页依赖 WebGL 2 和安全上下文。

街景采用艺术化复原，店铺位置、内部陈列和动线会继续校准。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 ODbL 1.0 提供。沿街灯箱包含上海主题图画和同人海报，相关角色与组合名称归原权利人所有。

# 底图与示范照片来源、许可

本页所有商品底图与示范狗照片均来自可商用的免费图库，仅用于营销网站与产品介绍。许可允许商业使用，但**不可把原图本身当作商品出售**，也不覆盖商标或可辨认人物的公开权。

8 种画风肖像由上述 Pexels #14730837 浅色柯基原照经 OpenAI 图像编辑接口生成，并经本地脚本贴合到 8 款可商用空白商品底图上。

## 示范狗（原照）

- 浅色柯基，Pexels #14730837，摄影师 Alina Skazka
- 本地文件：`images/source/corgi-original.jpg`（展示用）、`images/source/corgi-square.jpg`（方裁，供占位与贴图）
- 许可：[Pexels License](https://www.pexels.com/license/)
- 链接：https://www.pexels.com/photo/14730837/

## 空白商品底图

| 商品 | 文件 | 来源 | 作者 | 许可 | 备注 |
| --- | --- | --- | --- | --- | --- |
| 杯子 mug | `images/blanks/mug.jpg` | Unsplash `photo-1514228742587-6b1558fcca3d` | 本次抓取 Unsplash 原页被拒绝，**上线前须再从原页核对作者名** | [Unsplash License](https://unsplash.com/license) | 白瓷杯，手柄在右侧；贴合避开手柄 |
| T 恤 tee | `images/blanks/tee.jpg` | Pexels #8532616 | Hanna Pad | Pexels License | 深色短袖，浅色油墨/滤色贴合 |
| 抱枕 pillow | `images/blanks/pillow.jpg` | Pexels #6312013 | KATRIN BOLOVTSOVA | Pexels License | 浅紫方形抱枕 |
| 卫衣 hoodie | `images/blanks/hoodie.jpg` | Pexels #9594667 | Ron Lach（同系列拍摄） | Pexels License | 衣架上的浅绿色帽衫，无人像；印在右侧可见衣身，避开中间金属杆 |
| 帆布画 canvas | `images/blanks/canvas.jpg` | Pexels #6373686 | Monstera Production | Pexels License | 靠窗的空白画幅 |
| 手机壳 phone | `images/blanks/phone.jpg` | Pexels #9558938 | MART PRODUCTION | Pexels License | 手持白壳背面，镜头岛无可见品牌 Logo。页面标题写过 iPhone，**本页不暗示任何手机品牌授权**。有手、无脸。若需要完全无人出镜，上线前可再换图。 |
| 圣诞挂件 ornament | `images/blanks/ornament.jpg` | Pexels #35326164 | Natalia Sevruk | Pexels License | 树上的球形挂件，贴合避开顶部帽 |
| 毛毯 blanket | `images/blanks/blanket.jpg` | Pexels #821649 | Alex Andrews | Pexels License | 折叠灰毯，印在顶层可见折面上 |

Pexels License：https://www.pexels.com/license/
Unsplash License：https://unsplash.com/license/

## 页上其它图像

- `images/placeholders/{style}.jpg`：用柯基原照加上「PLACEHOLDER / Art pending」文字标注，**不是** AI 生成的画风样图，也不得当成最终风格图。
- `images/mockups/photo--{product}.jpg`：用原照在本机 OpenCV 脚本里贴到商品上的验证图。
- `images/prints/{product}-print-preview.jpg`：印刷文件示意（棋盘底、尺寸、DPI），同样只是示意。
- 字体：Plus Jakarta Sans，SIL Open Font License，见 Google Fonts / 字体文件本身。

样图（8 种画风肖像）到位后，放入 `images/styles/{style}.png`，再运行 `scripts/build_mockups.py --styles-dir images/styles --cutout`，输出会按 `images/mockups/{style}--{product}.jpg` 的规则覆盖对应文件。介绍页会自动改用新图并收起「art pending」标记。

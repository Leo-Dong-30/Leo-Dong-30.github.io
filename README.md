# 穿行

个人博客 [leo-dong-30.github.io](https://leo-dong-30.github.io/)。阅读页沿用 `Reading.html?file=文件名.md`，文章文件名也是永久链接的一部分。

阅读页顶部只保留「← 穿行」和日夜切换。点击文末标签可进入按该标签筛选的文集。

文末「在星空中查看这篇文章」会定位到当前文章。星空使用已有语义连线，按文件名保留初始构图，新文章自动分配空位。点星查看摘录，按 Esc 返回全图，再按一次离开。

## 日常写作

在 Writing 仓库中起草文章，配图放在 `附件` 目录。确认发表后，插件将正文和文中引用的本地图片同步到 Blog 仓库的 `Article/` 目录。

在 Obsidian 的 Writing 仓库中按 Ctrl + N 写新稿，直接粘贴图片，用标题命名。按 Ctrl + Alt + P 核对全文和图片清单，点击「确认公开」后才会提交和推送。已发表文章可原地修改，保留文件名和六位日期前缀。

穿行 1.4 的首页设置均为可选项。在编辑模式按 Ctrl + P，选择「穿行：置顶当前文章」或「穿行：取消当前文章置顶」。首页仅保留一篇置顶，最近五篇仍按日期展示。选择正文中的 1 至 240 字可执行「穿行：设为文章摘录」，也可执行「穿行：恢复自动摘录」。两类操作都只暂存在当前笔记路径下，确认发表或更新该文时才同步，改名后请重新选择。自动摘录优先取有内容的段落，跳过代码块、单独的图片、标题和公式。

推送成功后保持 Writing 打开。插件每 10 秒检查线上正文、文章索引和首页设置，匹配后用默认浏览器打开文章一次。5 分钟未确认会停止检测并提示，无需重复发表。关闭仓库或卸载插件会停止检测，不影响已经发出的推送。

推送失败时，原稿可能已经归档。联网后按 Ctrl + P 执行「穿行：重试推送」。在处理待推送任务前请勿手动创建其他提交。遇到分支分叉、其他已暂存的改动或公开文章目录中的手工改动，先检查 Git 状态。

## 项目结构

| 路径                                                        | 用途                                                                                                                      |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `Article/`                                                  | 公开 Markdown 和 image 图片。此处只能存放允许公开的内容                                                                   |
| `assets/base.css`                                           | 首页与阅读页共享的排版、导航和日夜配色                                                                                    |
| `assets/style.css`、`assets/graph.css`、`assets/reader.css` | 首页、星空和阅读页各自的样式                                                                                              |
| `assets/js/`                                                | home 负责视图与搜索，graph 和 timeline 负责首页展示，reader 负责正文，recommendations 负责推荐，shared 负责主题和公共方法 |
| `data/articles.json`                                        | 目录、图谱连线和推荐引用                                                                                                  |
| `data/home.json`                                            | 唯一置顶的文件名与手选原文摘录                                                                                            |
| `data/search.json`                                          | 搜索与星空按需共用的全文，内容与公开文章一致                                                                              |
| `tools/writing/`                                            | Obsidian 插件、发布、目录构建与推荐的唯一维护源                                                                           |
| `tools/transfer.py`                                         | 独立的局域网文件快传工具，使用 Flask 和 qrcode，不参与博客发布                                                            |
| `tests/`                                                    | 临时 Git 仓库测试和浏览器测试                                                                                             |

浏览器先取正文，随后加载推荐。首页首次搜索才下载全文。发布时 `catalog.py` 扫描公开目录，`semantic.py` 在独立进程中离线运行 MiniLM。超过模型输入上限的文本块按窗口分次编码，块内按有效词元数加权合并，再对各块取平均。每篇文章缓存一个归一化向量。阅读页按余弦相似度推荐文章，星空连接相似度大于 0.6 的文章。超过 60 秒或模型不可用时沿用已有推荐，下一次成功构建会补齐。模型缓存、上传目录、临时构建和虚拟环境都不进入版本库。

## 维护

环境为 Windows、Python 3.10 和 Git。安装路径由 main.js 和 publish.py 指定，迁移电脑时一并检查。发布使用 Python 标准库。语义推荐使用 sentence-transformers 5.3.0 和本机缓存的 paraphrase-multilingual-MiniLM-L12-v2。插件只在明确执行更新时复制运行文件，不自动执行拉取的新代码。

在仓库根目录执行以下命令。更新插件后重新打开 Writing 以加载新版插件。仅初次安装空仓库时省略 --update。

```powershell
.\.venv\Scripts\python.exe -X utf8 tools/writing/install.py --update
```

手动重建会收录 Article 下的全部 Markdown。先确认公开目录没有私人文件。重建后如有变更，将两份索引与相关站点改动一同提交、推送，保持 main 与 origin/main 同步。

```powershell
.\.venv\Scripts\python.exe -X utf8 tools/writing/catalog.py
```

## 验证

发布测试使用本机临时仓库。网页测试使用 Edge 和 Node.js，默认从工作区读取各页面并加载外部 CDN 依赖。加 --live 检查公开站点。网页测试不会执行真实发表。

```powershell
.\.venv\Scripts\python.exe -X utf8 tests/test_publish.py
.\.venv\Scripts\python.exe -X utf8 tests/test_semantic.py
npm.cmd install --prefix .cache --no-save --ignore-scripts playwright-core
node tests/deployment.cjs
node tests/site.cjs
node tests/site.cjs --live
```

## 更新记录

### 2026-12-13　调整 Obsidian 写作界面

- 统一编辑和阅读视图的正文字体，调整行宽、标题间距与明暗配色。
- 专注写作时淡化侧栏，保持光标和正文位置稳定。样式只作用于 Obsidian，博客页面保持原样。

### 2026-12-13　修复离线推荐遗漏正文的问题

- 超出 MiniLM 单次输入上限的内容会继续分批处理，只有一两个字的随笔也会保留正文。
- 向量缓存加入编码版本。首次重建时重新计算旧向量，之后复用未改动文章的向量。
- 写作和发布操作保持不变。下次成功重建并发布索引后，阅读页推荐和星空连线会随之更新。

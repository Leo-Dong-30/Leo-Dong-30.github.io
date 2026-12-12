# 穿行

个人博客。阅读页沿用 `Reading.html?file=文件名.md`，文章文件名也是永久链接的一部分。

## 日常写作

在 Obsidian 的 Writing 仓库中按 Ctrl + N 写新稿，直接粘贴图片，用标题命名。按 Ctrl + Alt + P 核对全文和图片清单，点击「确认公开」后才会提交和推送。已发表文章可原地修改，保留文件名和六位日期前缀。

推送失败时，原稿可能已经归档。联网后按 Ctrl + P 执行「穿行：重试推送」。在处理待推送任务前请勿手动创建其他提交。遇到分支分叉、其他已暂存的改动或公开文章目录中的手工改动，先检查 Git 状态。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| `Article/` | 公开 Markdown 和 image 图片。此处只能存放允许公开的内容 |
| `assets/style.css` | 网站样式 |
| `assets/js/` | home 负责视图与搜索，graph 和 timeline 负责首页展示，reader 负责正文，recommendations 负责推荐，shared 负责主题和公共方法 |
| `data/articles.json` | 目录、图谱连线和推荐引用 |
| `data/search.json` | 搜索时按需加载的全文，内容与公开文章一致 |
| `tools/writing/` | Obsidian 插件、发布、备份、目录构建与推荐的唯一维护源 |
| `tools/transfer.py` | 独立的局域网文件快传工具，使用 Flask 和 qrcode，不参与博客发布 |
| `tests/` | 临时 Git 仓库测试和浏览器测试 |

浏览器先取正文，随后加载推荐。首页首次搜索才下载全文。发布时 catalog.py 扫描公开目录，semantic.py 在独立进程中离线使用 MiniLM，按分段内容缓存向量。超过 60 秒或模型不可用时沿用已有推荐，下一次成功构建会补齐。模型缓存、上传目录、临时构建和虚拟环境都不进入版本库。

## 本地备份

新版插件加载后、运行期间每 15 分钟及发布预览时检查一次。文件有变化才生成快照。备份包含写作、已发表和附件，不包含插件配置。位置为用户主目录下的 Writing-Backups，与 Writing 平级。相邻版本未变化的图片可共用硬链接。不要直接编辑备份，恢复时将所需文件复制回 Writing，先保留现有版本。快照不会自动删除，定期检查占用空间。同机备份不能防整盘故障。

## 维护

环境为 Windows、Python 3.10 和 Git。安装路径由 main.js 和 publish.py 指定，迁移电脑时一并检查。发布和备份使用 Python 标准库。语义推荐使用 sentence-transformers 5.3.0 和本机缓存的 paraphrase-multilingual-MiniLM-L12-v2。插件只在明确执行更新时复制运行文件，不自动执行拉取的新代码。

在仓库根目录执行以下命令。更新插件后重新打开 Writing 以加载新版定时备份。仅初次安装空仓库时省略 --update。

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
npm.cmd install --prefix .cache --no-save --ignore-scripts playwright-core
node tests/site.cjs
node tests/site.cjs --live
```

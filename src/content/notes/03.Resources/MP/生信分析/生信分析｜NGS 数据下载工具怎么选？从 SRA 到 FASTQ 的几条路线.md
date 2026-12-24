---
mp_status: published
mp_publish_date: 2026-07-04
site_publish: true
---

如果你做过 NGS 数据分析，大概经历过这样的时刻：拿到一个 BioProject 号，或者一堆 SRR/ERR accession，下一步需要把这些数据下载成本地可用的 FASTQ.GZ——然后你会发现这件事不是只有一个工具能干，选错了会浪费不少时间。

这篇文章整理了我实际用过的下载 NGS 数据的工具和方法，按场景分组，帮你快速判断什么时候该用哪个。

![image.png](https://picbed.guoyingwei.top/2026/07/20260704215459975.png)

## 快速选型：你的情况适合哪个方案？

| 你的起点 | 推荐方案 | 一句话理由 |
|---|---|---|
| 手里有 SRR/ERR 列表，网络稳定 | prefetch → fasterq-dump → pigz | 最稳妥，官方工具链 |
| 手里有 SRR/ERR 列表，想要快 | 先去 ENA 查 FASTQ 直链，再 aria2c 下载 | 跳过 SRA 转格式，省时间 |
| 手里是 BioSample / BioProject | ENA Portal API 查 run → 拿直链 → 下载 | ENA 对 SAMEA 支持尤其好 |
| 不想纠结用哪个来源 | kingfisher | 自动尝试 ENA/AWS/NCBI，一个命令搞定 |
| 只是想看看有哪些 run | SRA Run Selector（网页）或 ffq（命令行） | 不需要下载，先查 metadata |

下面按工具类别展开，每一种都包含最小可用命令和踩过的坑。

## 一、先搞清楚你有什么：查 accession 关系

如果是 BioProject 或 BioSample 号，第一步不是下载，而是查出对应的 run accession（SRR/ERR/DRR）。几种工具分别适合不同场景。

### SRA Run Selector（网页）

最直观的方式。在 NCBI SRA 页面输入 BioProject 号，网页上可以筛选样本，导出 `SraAccList.txt` 和 `SraRunTable.txt`。适合人工交互、第一次整理下载清单。全自动流程里不建议依赖它，用 EDirect 或 ENA API 更合适。

### ffq（命令行快速查）

`ffq` 语法极简，适合快速看一眼 accession 之间的关系：

```bash
ffq SAMEA7000009
ffq --ftp SAMEA7000009 SAMEA7000010
```

从 JSON 里提取 run accession：

```bash
ffq SAMEA7000009 | python3 -c 'import json,sys; data=json.load(sys.stdin); [print(r["accession"]) for s in data for r in s.get("runs", [])]'
```

优点是快，缺点是第三方工具，复杂样本或 API 变动时偶尔失败。关键批量任务建议再用 ENA Portal API 或 EDirect 交叉验证。

### ENA Portal API（命令行查询，尤其是 SAMEA）

ENA Portal API 是查 BioSample/BioProject 对应 run 和下载链接的官方渠道。对 SAMEA 这类 ENA BioSample 尤其好用，因为 ENA 通常是数据的一手提交库。

```bash
# 单个 BioSample 查 run 和 FASTQ FTP
curl -s "https://www.ebi.ac.uk/ena/portal/api/filereport?accession=SAMEA7000009&result=read_run&fields=run_accession,fastq_ftp,submitted_ftp&format=tsv"
```

输出直接是 TSV，字段包括 `run_accession`、`fastq_ftp`、`submitted_ftp`。`fastq_ftp` 通常就是 ENA 处理好的 FASTQ.GZ 直链，`submitted_ftp` 是提交者原始文件，可能是 FASTQ、BAM 或 CRAM，下载前要确认。

批量查询时，养成先把结果存成 TSV 再下载的习惯，比每次都实时查询更可控：

```bash
cat biosample_ids.txt | xargs -I{} sh -c 'curl -s "https://www.ebi.ac.uk/ena/portal/api/filereport?accession={}&result=read_run&fields=run_accession,fastq_ftp,submitted_ftp&format=tsv" | tail -n +2 | sed "s/^/{}\t/"' > biosample_run_links.tsv
```

### NCBI EDirect（NCBI 端的命令行查询）

EDirect 是 NCBI 官方命令行工具，擅长在 NCBI 的 SRA、BioSample、BioProject 数据库之间串联查询。BioSample 查 SRA run：

```bash
esearch -db biosample -query "SAMN00000000" | elink -target sra | efetch -format runinfo | cut -d',' -f1
```

批量：

```bash
while read id; do esearch -db biosample -query "$id" | elink -target sra | efetch -format runinfo | tail -n +2; done < biosample_ids.txt > sra_runinfo.csv
```

命令链较长，但胜在官方可脚本化。对 ENA 的 SAMEA 数据，ENA Portal API 通常更直接；对 NCBI 的 SAMN 数据，EDirect 更合适。不管用哪种，查完 metadata 之后真正下载 FASTQ 仍然需要后面的工具。

## 二、NCBI SRA 生态：从 .sra 到 FASTQ

如果你选择走 NCBI 官方路线，核心链条是 prefetch（下载 .sra）→ fasterq-dump（转 FASTQ）→ pigz（压缩）。

### prefetch + fasterq-dump：推荐的主流程

**prefetch** 把 SRA run 下载成本地 .sra 文件，适合网络不稳定时先把数据完整拿下来再处理。`--max-size` 参数很重要，默认可能拒绝超过阈值的大文件：

```bash
# 单个 run
prefetch SRR34312188 --max-size 100G -O ./sra

# 批量
prefetch --option-file srr_list.txt --max-size 100G -O ./sra
```

**fasterq-dump** 是新推荐的 SRA 转 FASTQ 工具，速度和并发能力远好于旧的 fastq-dump。它不直接输出 .gz，需要再接 pigz：

```bash
fasterq-dump ./sra/SRR34312188 --split-files --threads 8 --outdir ./fastq
pigz -p 8 ./fastq/SRR34312188_*.fastq
```

这里有一个实际踩过的坑：转换阶段的临时文件可能非常大。一个 ~100GB 的 WGS 全基因组样本，临时文件轻松占几十 GB。在共享服务器或 HPC 上，一定不要让临时目录写爆 `/tmp`，手动指定 `--temp` 到自己的工作目录：

```bash
mkdir -p ./tmp ./fastq
fasterq-dump SRR34312188 --split-files --threads 8 --outdir ./fastq --temp ./tmp
```

### 什么时候用其他 SRA 转 FASTQ 方案？

**fastq-dump** 是旧的 SRA 转格式工具，目前仍可用。唯一的优势是支持 `--gzip` 一步输出压缩 FASTQ。但它慢、老版本可能解析不了新格式 SRA。除非手头有遗留流程依赖它，否则都建议用 fasterq-dump + pigz。

**parallel-fastq-dump** 是第三方 Python 包装器，把 SRA run 按 spot range 拆成多块并行调用 fastq-dump，再合并结果。命令简单：

```bash
parallel-fastq-dump --sra-id SRR34312188 --threads 8 --split-files --gzip --outdir ./SRR34312188 --tmpdir ./SRR34312188
```

问题是网络错误处理较差，中途失败后可能卡在合并阶段，底层仍依赖老旧的 fastq-dump。批量任务更推荐 prefetch + fasterq-dump + pigz 或 ENA 直链。

## 三、直链下载：有 URL 就用这些

如果已经从 ENA 拿到了 FASTQ 直链（`fastq_ftp` 字段），直接用通用下载工具比走 SRA Toolkit 更快——因为 ENA 上很多数据已经有处理好的 FASTQ.GZ，不需要从 SRA 转。

### wget / curl：最通用

从链接列表下载，注意 ENA 的 `fastq_ftp` 字段通常不带 `ftp://` 前缀，需要手动补上：

```bash
sed 's|^|ftp://|' download_links.txt | wget -i - -P ./fastq
```

`wget -c` 支持断点续传。实际按 BioSample 分目录下载的完整命令：

```bash
while IFS=$'\t' read -r biosample run ftp submitted; do mkdir -p "./fastq/${biosample}" && echo "$ftp" | tr ';' '\n' | sed 's|^|ftp://|' | wget -i - -P "./fastq/${biosample}"; done < biosample_run_links.tsv
```

### aria2c：批量下载更快

`aria2c` 支持多文件并发，适合几十上百个 FASTQ.GZ 一起拉。关键参数：`-j 4` 同时下载 4 个文件，`-x 1` 每个文件只用 1 个连接。

```bash
aria2c -i download_links.txt -j 4 -x 1 -d ./fastq
```

对 EBI/ENA FTP，不要盲目把 `-x` 开很大。高并发单文件多连接可能触发服务器限流或出现 size mismatch。稳定优先建议 `-x 1 -j 4`：单文件单连接、跨文件并发。

### Aspera ascp：大文件高速

ENA 支持 Aspera 高速传输，适合大批量大文件：

```bash
ascp -QT -l 300m -P 33001 era-fasp@fasp.sra.ebi.ac.uk:/vol1/fastq/ERR428/009/ERR4280259/ERR4280259_1.fastq.gz ./fastq/
```

Aspera 速度优势明显，但安装和网络配置有一定门槛。如果嫌配置麻烦，可以间接通过 kingfisher 的 `ena-ascp` 方法调用。

## 四、kingfisher：不想纠结来源就用它

`kingfisher` 是一个多来源自动化下载器，给它一个 run accession，它会自动尝试 ENA FTP、AWS、NCBI prefetch 等渠道，取最快或可用的那个。

```bash
mkdir -p ./fastq/ERR4280259
(cd ./fastq/ERR4280259 && kingfisher get -r ERR4280259 -m ena-ftp aws-http prefetch -f fastq.gz)
```

批量时关键技巧是 `(cd 目录 && kingfisher ...)`，因为 kingfisher 默认输出到当前目录。走 `aws-http` 或 `prefetch` 时底层仍可能调用 fasterq-dump，所以同样要注意临时目录空间。

kingfisher 接受的是 run accession，不是 BioSample 号——你得先用 ENA API 或 ffq 把 BioSample 转成 run。

## 工具速查表

| 工具 | 主要用途 | 适用场景 | 关键局限 |
|---|---|---|---|
| SRA Run Selector | 网页筛选 run | 人工交互、第一次整理清单 | 不适合自动化 |
| ffq | 命令行查 metadata | 快速查 accession 关系 | 第三方，复杂样本偶尔失败 |
| ENA Portal API | 查询 run 和下载链接 | 特别适合 SAMEA | 只查不下载 |
| NCBI EDirect | NCBI 端 metadata 查询 | NCBI 自动化脚本 | 命令链较长 |
| prefetch | 下载 .sra | NCBI 网络稳定 | 不是 FASTQ，需再转换 |
| fasterq-dump | .sra 转 FASTQ | 已有 .sra 后本地转换 | 不直接输出 .gz |
| wget / curl | 直链下载 | 已有 ENA fastq_ftp 链接 | 需先拿到 URL |
| aria2c | 批量高速下载 | ENA 链接批量拉取 | 多连接可能限流 |
| ascp | Aspera 高速 | 大批量大文件 | 安装和网络要求高 |
| kingfisher | 多来源自动下载 | 不想手工判断来源 | 只用 run accession |

## 三条推荐工作流

### 工作流 A：NCBI 路线（最稳妥）

已知 run accession 列表，NCBI 网络稳定。先下 .sra 再转 FASTQ，步骤可控。

```bash
prefetch --option-file srr_list.txt --max-size 100G -O ./sra
while read srr; do
  fasterq-dump "./sra/${srr}/${srr}.sra" --split-files --threads 8 --outdir ./fastq && pigz -p 8 ./fastq/${srr}_*.fastq
done < srr_list.txt
```

### 工作流 B：ENA 直链路线（更快）

适合 BioSample 数据，尤其是 SAMEA。先查 ENA API 拿到 fastq_ftp 直链，再用 aria2c 批量下载。

```bash
# Step 1: BioSample → run + FTP 链接
cat biosample_ids.txt | xargs -I{} sh -c 'curl -s "https://www.ebi.ac.uk/ena/portal/api/filereport?accession={}&result=read_run&fields=run_accession,fastq_ftp,submitted_ftp&format=tsv" | tail -n +2 | sed "s/^/{}\t/"' > biosample_run_links.tsv

# Step 2: 下载
while IFS=$'\t' read -r biosample run ftp submitted; do
  mkdir -p "./fastq/${biosample}"
  echo "$ftp" | tr ';' '\n' | sed 's|^|ftp://|' | aria2c -i - -x 1 -j 2 -d "./fastq/${biosample}"
done < biosample_run_links.tsv
```

### 工作流 C：自动多来源（最省心）

适合网络条件不确定、不想手动判断来源的情况。

```bash
while read run; do
  mkdir -p "./fastq/${run}" && (cd "./fastq/${run}" && TMPDIR="$PWD" kingfisher get -r "$run" -m ena-ftp aws-http prefetch -f fastq.gz)
done < run_ids.txt
```

## 几个容易踩的坑

- **fasterq-dump 默认输出的是未压缩 FASTQ，不是 FASTQ.GZ。** 忘了压缩的话，一个 WGS 样本能多占几十 GB。
- **临时目录空间。** fasterq-dump 和 parallel-fastq-dump 都可能产生大量临时文件。在 HPC 上一定要手动指定 `--temp` 或设置 `TMPDIR=$PWD`，别让 `/tmp` 被写爆。
- **ENA fastq_ftp 可能是分号分隔的多个文件**（双端数据一正一反），需要用 `tr ';' '\n'` 拆开。
- **submitted_ftp 不一定是 FASTQ。** 它可能是 BAM、CRAM 或别的格式，要先确认。
- **aria2c 不要开太高并发。** EBI FTP 对多连接敏感，`-x 1 -j 4` 是比较稳妥的配置。
- **kingfisher 用 run accession，不用 BioSample。** BioSample 需要先查 run，再交给 kingfisher。此外，用 kingfisher 下载的几次一直网络有问题下载失败，可以小批量测试网络稳定性。

---

如果你的网络环境好、数据量不大，prefetch + fasterq-dump + pigz 最省心，一条官方路线走到底。但如果你经常下载几十上百个样本，花半小时搞清楚 ENA API + aria2c 会省下大量等待时间——很多 SRR/ERR 在 ENA 已经有了处理好的 FASTQ.GZ 直链，比重新从 SRA 转快得多。kingfisher 适合你想偷懒的时候，但偶尔会有网络问题。

## 参考资料

- NCBI SRA 下载说明：https://www.ncbi.nlm.nih.gov/sra/docs/sradownload/
- NCBI SRA Toolkit GitHub：https://github.com/ncbi/sra-tools
- NCBI SRA Toolkit wiki：https://github.com/ncbi/sra-tools/wiki
- NCBI EDirect 手册：https://www.ncbi.nlm.nih.gov/books/NBK179288/
- ENA programmatic access：https://ena-docs.readthedocs.io/en/latest/retrieval/programmatic-access.html
- ENA file download：https://ena-docs.readthedocs.io/en/latest/retrieval/file-download.html
- Kingfisher get 文档：https://wwood.github.io/kingfisher-download/usage/get/
- ffq GitHub：https://github.com/pachterlab/ffq
- parallel-fastq-dump GitHub：https://github.com/rvalieris/parallel-fastq-dump
- aria2 manual：https://aria2.github.io/manual/en/html/aria2c.html

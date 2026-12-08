#!/usr/bin/env bash
# scripts/check-compose-persistence.sh — 校验 compose 的持久化挂载，防「容器重建即丢数据」回归。
#
# 背景（2026-12 实测事故）：docker-compose.yml 的 seaweedfs 服务没有挂载顶层声明过的
# seaweedfs_data 具名卷，镜像自带 VOLUME /data 于是落在 Docker 自动创建的匿名卷上 →
# 容器一重建（换镜像 / compose down / Docker 崩溃恢复）全部媒体对象丢失，而 Postgres 行
# 仍在（postgres_data 具名卷）→ DB 指向不存在的对象 → 全站图片 404。生产 compose
# （docker-compose.prod.yml 只覆盖 networks）同样没有该映射 → 同样暴露在「重建即丢
# 用户媒体」的风险里。备份脚本（scripts/backup-seaweedfs.sh）与 docs/backup-restore.md
# 一直按具名卷编写，备份的却是另一块没人用的卷。
#
# 校验两条不变量（base / base+dev / base+prod 三种叠加组合各查一遍）：
#   1. 有状态服务的数据目录必须挂「顶层 volumes: 里声明过的具名卷」——缺挂载即匿名卷，
#      容器重建即丢数据；
#   2. 顶层 volumes: 声明的每个具名卷都必须被至少一个服务引用——「声明了却没用」是假
#      持久化，正是本次事故的成因（seaweedfs_data 声明了三年没被任何服务挂上）。
#
# 用法：bash scripts/check-compose-persistence.sh（CI infra job 调用；本地可手动跑）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v docker >/dev/null 2>&1; then
	echo "✗ 未找到 docker，无法校验 compose 持久卷" >&2
	exit 1
fi

# compose 里这几个凭证是 :? 强制变量（缺失即拒解析）。本脚本只做配置的**结构性**
# 校验（挂载形状），不启动任何服务、不产出任何产物，因此未显式提供时用哑值占位；
# 已显式提供（CI infra job / 有 .env 的主工作树）则原样沿用。
export POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-ci-dummy-password-for-compose-config-validation-only}"
export AUTH_TOKEN_SECRET="${AUTH_TOKEN_SECRET:-ci-dummy-secret-for-compose-config-validation-only}"
export S3_ACCESS_KEY="${S3_ACCESS_KEY:-ci-dummy-s3-access-for-compose-config-validation-only}"
export S3_SECRET_KEY="${S3_SECRET_KEY:-ci-dummy-s3-secret-for-compose-config-validation-only}"

python3 - <<'PY'
import json, re, subprocess, sys
from pathlib import Path

COMBOS = [
	("base", ["docker-compose.yml"]),
	("base+dev", ["docker-compose.yml", "docker-compose.dev.yml"]),
	("base+prod", ["docker-compose.yml", "docker-compose.prod.yml"]),
]
# 全部 profile 都要纳入：migrate/prod/observability/test 下的服务同样有持久化数据
PROFILES = ["migrate", "prod", "observability", "test"]
# 有状态服务 → 数据目录（必须挂顶层声明过的具名卷）
STATEFUL = {
	"postgres": "/var/lib/postgresql",
	"redis": "/data",
	"seaweedfs": "/data",
	"prometheus": "/prometheus",
	"grafana": "/var/lib/grafana",
}


def declared_volumes(files):
	"""从源 YAML 抽顶层 volumes: 段声明的卷名。

	docker compose config 会剔除「没有任何服务引用」的卷，所以死声明只能从源文件读，
	否则「声明了却没用」这类问题在合并后的配置里根本看不见。"""
	names = set()
	for name in files:
		in_section = False
		for line in Path(name).read_text(encoding="utf-8").splitlines():
			if re.match(r"^volumes:\s*$", line):
				in_section = True
				continue
			if in_section:
				if line and not line[0].isspace():
					in_section = False
					continue
				match = re.match(r"^  ([A-Za-z0-9_.-]+):", line)
				if match:
					names.add(match.group(1))
	return names


errors = []
for label, files in COMBOS:
	cmd = ["docker", "compose"]
	for name in files:
		cmd += ["-f", name]
	for profile in PROFILES:
		cmd += ["--profile", profile]
	cmd += ["config", "--format", "json"]
	proc = subprocess.run(cmd, capture_output=True, text=True)
	if proc.returncode != 0:
		errors.append(f"{label}: docker compose config 失败：{proc.stderr.strip()[:400]}")
		continue
	try:
		cfg = json.loads(proc.stdout or "{}")
	except json.JSONDecodeError as exc:
		errors.append(f"{label}: compose config 输出不是合法 JSON：{exc}")
		continue

	services = cfg.get("services", {})
	declared = declared_volumes(files)
	used = set()
	for service in services.values():
		for mount in service.get("volumes") or []:
			if mount.get("type") == "volume":
				used.add(mount.get("source"))

	# 不变量 1：有状态服务的数据目录必须挂具名卷
	for service, path in STATEFUL.items():
		if service not in services:
			continue
		mounts = [m for m in (services[service].get("volumes") or []) if m.get("type") == "volume"]
		hit = next((m for m in mounts if m.get("target") == path), None)
		if hit is None:
			errors.append(
				f"{label}: 服务 {service} 的数据目录 {path} 未挂具名卷 —— Docker 会建匿名卷，容器重建即丢数据"
			)
		elif hit.get("source") not in declared:
			errors.append(f"{label}: 服务 {service} 挂载的卷 {hit.get('source')} 不在顶层 volumes 声明里")

	# 不变量 2：顶层声明的每个卷都要被服务引用（死声明 = 假持久化）
	for volume in sorted(declared - used):
		errors.append(
			f"{label}: 顶层卷 {volume} 声明了却没有任何服务引用（假持久化：备份脚本按它写，实际数据不在里面）"
		)

if errors:
	print("✗ compose 持久卷校验失败：")
	for error in errors:
		print("  - " + error)
	sys.exit(1)

print("✓ compose 持久卷校验通过：有状态服务数据目录均挂具名卷，且无「声明未用」的死卷")
PY

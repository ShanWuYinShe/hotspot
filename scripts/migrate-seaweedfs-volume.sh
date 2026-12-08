#!/bin/sh
# ── SeaweedFS 媒体卷一次性迁移（旧卷 → 具名卷）──────────────────────────
# 背景（2026-12-08）：docker-compose.yml 的 seaweedfs 服务此前没有挂具名卷，
# 镜像自带 VOLUME /data 于是落在 Docker 自动创建的**匿名卷**上 —— 容器一重建
# （换镜像 / compose down / 宿主崩溃恢复）全部媒体对象丢失，而 Postgres 行仍在
# （postgres_data 具名卷）→ DB 指向不存在的对象 → 全站图片 404。备份脚本
# （scripts/backup-seaweedfs.sh）与 docs/backup-restore.md 一直按具名卷编写，
# 备份的却是另一块没人用的空卷。
#
# 线上现存媒体仍在旧匿名卷里：直接滚动更新会让容器换到空的具名卷 → 线上媒体全部
# 失联（且新卷没有 bucket，用户上传直接失败）。本脚本在切换前把旧卷内容整体拷进
# 具名卷：SeaweedFS 的 filer 元数据与 bucket 定义都在 /data 里，随拷贝一并迁移。
#
# 幂等：已在具名卷 → 跳过；具名卷已有内容 → 跳过（不覆盖，避免二次覆盖丢数据）。
# 拷贝是**复制不是移动**：旧卷保持原样，部署回滚仍然可用。
#
# 用法（服务器上执行；部署脚本会自动调用，也可手工执行）：
#   CONTAINER=hotspot-seaweedfs-1 TARGET_VOLUME=hotspot_seaweedfs_data \
#     sh scripts/migrate-seaweedfs-volume.sh
set -eu

TARGET_VOLUME="${TARGET_VOLUME:-hotspot_seaweedfs_data}"
CONTAINER="${CONTAINER:-hotspot-seaweedfs-1}"
# 与 backup-seaweedfs.sh 同一镜像（服务器已具备，避免额外拉取）
MIGRATE_IMAGE="${MIGRATE_IMAGE:-alpine:3.22}"

# 1) 线上容器与当前 /data 挂载的卷
if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
	echo "seaweedfs 迁移：线上无容器 ${CONTAINER}（首次部署），跳过"
	exit 0
fi
current="$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$CONTAINER")"
if [ -z "$current" ]; then
	echo "seaweedfs 迁移：${CONTAINER} 的 /data 不是卷挂载，跳过（需人工确认）"
	exit 0
fi
if [ "$current" = "$TARGET_VOLUME" ]; then
	echo "seaweedfs 迁移：已挂具名卷 ${TARGET_VOLUME}，跳过"
	exit 0
fi

# 2) 目标卷已有内容 → 不覆盖（疑似已迁移，交人工核对）
if docker volume inspect "$TARGET_VOLUME" >/dev/null 2>&1; then
	if [ -n "$(docker run --rm -v "$TARGET_VOLUME":/dst "$MIGRATE_IMAGE" sh -c 'ls -A /dst 2>/dev/null | head -n1')" ]; then
		echo "seaweedfs 迁移：目标卷 ${TARGET_VOLUME} 已有内容，不覆盖（疑似已迁移，请人工核对）"
		exit 0
	fi
fi

# 3) 停服拷贝：filer 元数据与 bucket 定义都在 /data 里，必须整体拷贝，
#    只拷业务对象会丢掉 bucket 定义（用户上传随即 NoSuchBucket 失败）。
echo "seaweedfs 迁移：${current} → ${TARGET_VOLUME}（停服拷贝，稍候）"
docker stop "$CONTAINER" >/dev/null
if ! docker run --rm -v "$current":/src:ro -v "$TARGET_VOLUME":/dst "$MIGRATE_IMAGE" \
	sh -c 'cp -a /src/. /dst/'; then
	docker start "$CONTAINER" >/dev/null 2>&1 || true
	echo "seaweedfs 迁移：拷贝失败，已重新启动 ${CONTAINER}" >&2
	exit 1
fi
docker start "$CONTAINER" >/dev/null
echo "seaweedfs 迁移：完成（${TARGET_VOLUME} 已接管媒体对象）"

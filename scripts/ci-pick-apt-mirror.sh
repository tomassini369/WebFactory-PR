#!/usr/bin/env bash
# Browser dependencies come from the runner's Ubuntu mirror. When it crawls, the install eats the whole job.
# Time both official mirrors first and put the faster one on top. The other stays as the fallback.
set -u
list="${APT_MIRROR_LIST:-/etc/apt/apt-mirrors.txt}"
file=ubuntu/dists/noble/universe/binary-amd64/Packages.gz
azure=http://azure.archive.ubuntu.com main=http://archive.ubuntu.com
if [ ! -f "$list" ]; then echo "No mirror list; keeping the default."; exit 0; fi
speed() { local value; value="$(curl -sL --connect-timeout 5 --max-time 8 -o /dev/null -w '%{http_code} %{speed_download}' "$1/$file" 2>/dev/null)" || true; case "$value" in 200\ *) value="${value#* }"; echo "${value%.*}" ;; *) echo 0 ;; esac; }
azure_speed="$(speed "$azure")" main_speed="$(speed "$main")"
echo "Bytes per second: azure $azure_speed, main $main_speed"
# Change only for a clear gain, so an ordinary run stays as the runner ships it.
if [ "$main_speed" -gt $((azure_speed * 2)) ]; then
  printf '%s/ubuntu/\tpriority:1\n%s/ubuntu/\tpriority:2\nhttp://security.ubuntu.com/ubuntu/\tpriority:3\n' "$main" "$azure" | ${SUDO-sudo} tee "$list"
fi

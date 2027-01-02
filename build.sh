#!/usr/bin/env bash
# 在 Ubuntu 24.04 (GitHub Actions runner) 上构建最小可启动 dsh OS Live ISO
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

ROOT="$(cd "$(dirname "$0")" && pwd)"
WORK="$ROOT/build"
ROOTFS="$WORK/rootfs"
ISO="$WORK/iso"
OUT="$ROOT/out"
SUDO="sudo"

echo "==> [1/8] 安装构建工具"
$SUDO apt-get update -qq
$SUDO apt-get install -y -qq debootstrap squashfs-tools xorriso mtools \
  dosfstools isolinux grub-pc-bin grub-efi-amd64-bin

rm -rf "$WORK" "$OUT"
mkdir -p "$ROOTFS" "$ISO/live" "$ISO/isolinux" "$ISO/boot/grub" "$OUT"

echo "==> [2/8] debootstrap 最小 Debian 12 基础系统"
$SUDO debootstrap --arch=amd64 --variant=minbase \
  --components=main,contrib,non-free,non-free-firmware \
  --include=ca-certificates,locales,linux-image-amd64 \
  bookworm "$ROOTFS" http://deb.debian.org/debian

echo "==> [3/8] 安装 dsh OS 前端、桥接与覆盖层"
$SUDO cp -a "$ROOT/overlay/." "$ROOTFS/"
$SUDO mkdir -p "$ROOTFS/usr/share/dsh-os"
$SUDO cp -a "$ROOT/www/." "$ROOTFS/usr/share/dsh-os/"
$SUDO cp "$ROOT/bridge/linux-bridge.js" "$ROOTFS/usr/share/dsh-os/js/"
$SUDO cp "$ROOT/bridge/dsh_bridge.py" "$ROOTFS/usr/local/bin/dsh-bridge"
$SUDO chmod +x "$ROOTFS/usr/local/bin/dsh-bridge" "$ROOTFS/usr/local/bin/dsh-xsession"
$SUDO python3 "$ROOT/inject_bridge.py" "$ROOTFS/usr/share/dsh-os"

echo "==> [4/8] 在 chroot 内安装桌面组件并配置开机自启"
$SUDO tee "$ROOTFS/etc/apt/sources.list" >/dev/null <<'EOF'
deb http://deb.debian.org/debian bookworm main contrib non-free non-free-firmware
deb http://security.debian.org/debian-security bookworm-security main contrib non-free non-free-firmware
EOF
$SUDO cp /etc/resolv.conf "$ROOTFS/etc/resolv.conf"

$SUDO mount --bind /dev "$ROOTFS/dev"
$SUDO mount --bind /proc "$ROOTFS/proc"
$SUDO mount --bind /sys "$ROOTFS/sys"
cleanup() {
  $SUDO umount "$ROOTFS/dev" "$ROOTFS/proc" "$ROOTFS/sys" 2>/dev/null || true
}
trap cleanup EXIT

$SUDO env DSH_ROOT_PASSWORD="${DSH_ROOT_PASSWORD:-}" chroot "$ROOTFS" /bin/bash -c '
set -e
echo "dsh-os" > /etc/hostname
echo "127.0.0.1 localhost dsh-os" > /etc/hosts
cat > /usr/sbin/policy-rc.d <<POL
#!/bin/sh
exit 101
POL
chmod +x /usr/sbin/policy-rc.d
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y --no-install-recommends \
  systemd-sysv live-boot network-manager bluez python3 \
  xserver-xorg-core xserver-xorg-video-all xserver-xorg-input-all xinit xauth openbox chromium \
  virtualbox-guest-additions-iso build-essential linux-headers-amd64 dkms libgl1-mesa-dri mesa-utils \
  fonts-liberation fonts-wqy-zenhei pulseaudio pulseaudio-utils alsa-utils \
  firmware-linux-nonfree firmware-iwlwifi firmware-realtek amd64-microcode intel-microcode \
  x11-xserver-utils unclutter xdg-utils sudo dbus polkitd procps iproute2 wget \
  wireless-tools wpasupplicant isolinux syslinux-common grub-pc-bin grub-efi-amd64-bin
rm -f /usr/sbin/policy-rc.d
# Debian 12 仅提供 virtualbox-guest-additions-iso，挂载后在 chroot 内编译安装 Guest Additions
if [ -f /usr/share/virtualbox/VBoxGuestAdditions.iso ]; then
  mkdir -p /tmp/vboxga
  mount -o loop,ro /usr/share/virtualbox/VBoxGuestAdditions.iso /tmp/vboxga
  sh /tmp/vboxga/VBoxLinuxAdditions.run --noprogress || true
  umount /tmp/vboxga || true
  rm -rf /tmp/vboxga
fi
if [ -n "${DSH_ROOT_PASSWORD:-}" ]; then
  echo "root:$DSH_ROOT_PASSWORD" | chpasswd
fi
useradd -m -s /bin/bash -G sudo,video,netdev,bluetooth,audio dsh
if [ -n "${DSH_ROOT_PASSWORD:-}" ]; then
  echo "dsh:$DSH_ROOT_PASSWORD" | chpasswd
fi
echo "en_US.UTF-8 UTF-8" >> /etc/locale.gen
echo "zh_CN.UTF-8 UTF-8" >> /etc/locale.gen
locale-gen en_US.UTF-8 zh_CN.UTF-8
# 虚拟机 RTC 为 UTC，系统时区设为北京时间，避免界面时钟慢 8 小时
ln -sf /usr/share/zoneinfo/Asia/Shanghai /etc/localtime
echo "Asia/Shanghai" > /etc/timezone
systemctl enable NetworkManager bluetooth dsh-bridge getty@tty1
if [ -f /lib/systemd/system/vboxservice.service ] || [ -f /etc/systemd/system/vboxservice.service ]; then
  systemctl enable vboxservice
fi
printf 'vboxguest\nvboxsf\nvboxvideo\n' >> /etc/initramfs-tools/modules
update-initramfs -u -k all
'
$SUDO chown -R 1000:1000 "$ROOTFS/home/dsh"

echo "==> [5/8] 提取内核与 initrd"
KVER="$(ls "$ROOTFS/lib/modules" | head -n 1)"
echo "kernel: $KVER"
$SUDO cp "$ROOTFS/boot/vmlinuz-$KVER" "$ISO/live/vmlinuz"
$SUDO cp "$ROOTFS/boot/initrd.img-$KVER" "$ISO/live/initrd.img"

cleanup
trap - EXIT

echo "==> [6/8] 生成 squashfs 根文件系统"
$SUDO mksquashfs "$ROOTFS" "$ISO/live/filesystem.squashfs" -comp xz -e boot -noappend

echo "==> [7/8] 准备 BIOS + UEFI 启动链"
$SUDO cp "$ROOTFS/usr/lib/ISOLINUX/isolinux.bin" "$ISO/isolinux/"
$SUDO cp "$ROOTFS/usr/lib/ISOLINUX/isohdpfx.bin" "$WORK/isohdpfx.bin"
if [ -d "$ROOTFS/usr/lib/syslinux/modules/bios" ]; then
  $SUDO cp "$ROOTFS/usr/lib/syslinux/modules/bios/"*.c32 "$ISO/isolinux/"
fi

$SUDO tee "$ISO/isolinux/isolinux.cfg" >/dev/null <<'EOF'
DEFAULT dshos
TIMEOUT 30
PROMPT 0
LABEL dshos
  MENU LABEL dsh OS (Live)
  KERNEL /live/vmlinuz
  APPEND initrd=/live/initrd.img boot=live persistence quiet
LABEL dshos-recovery
  MENU LABEL dsh OS (Recovery Mode)
  KERNEL /live/vmlinuz
  APPEND initrd=/live/initrd.img boot=live persistence quiet dsh.recovery=1
EOF

$SUDO tee "$WORK/grub.cfg" >/dev/null <<'EOF'
set default=0
set timeout=5
menuentry "dsh OS (Live)" {
  linux /live/vmlinuz boot=live persistence quiet
  initrd /live/initrd.img
}
menuentry "dsh OS (Recovery Mode)" {
  linux /live/vmlinuz boot=live persistence quiet dsh.recovery=1
  initrd /live/initrd.img
}
EOF
$SUDO cp "$WORK/grub.cfg" "$ISO/boot/grub/grub.cfg"

$SUDO grub-mkimage -O x86_64-efi -p '/boot/grub' \
  -o "$WORK/BOOTX64.EFI" \
  part_gpt part_msdos fat iso9660 normal linux search search_fs_file

$SUDO dd if=/dev/zero of="$ISO/boot/grub/efi.img" bs=1M count=16 status=none
$SUDO mkfs.vfat -F 16 "$ISO/boot/grub/efi.img"
$SUDO mmd -i "$ISO/boot/grub/efi.img" ::/EFI ::/EFI/BOOT ::/boot ::/boot/grub
$SUDO mcopy -i "$ISO/boot/grub/efi.img" "$WORK/BOOTX64.EFI" ::/EFI/BOOT/BOOTX64.EFI
$SUDO mcopy -i "$ISO/boot/grub/efi.img" "$WORK/grub.cfg" ::/boot/grub/grub.cfg

echo "==> [8/8] 生成可启动 ISO"
xorriso -as mkisofs \
  -o "$OUT/dsh-os-live.iso" \
  -V DSHOS -J -joliet-long -R \
  -isohybrid-mbr "$WORK/isohdpfx.bin" \
  -b isolinux/isolinux.bin -c isolinux/boot.cat \
  -no-emul-boot -boot-load-size 4 -boot-info-table \
  -eltorito-alt-boot \
  -e boot/grub/efi.img \
  -no-emul-boot -isohybrid-gpt-basdat \
  "$ISO"

echo "==> 完成"
ls -lh "$OUT/dsh-os-live.iso"
sha256sum "$OUT/dsh-os-live.iso" | tee "$OUT/dsh-os-live.iso.sha256"

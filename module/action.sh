#!/system/bin/sh
# Кнопка Action в Magisk / KernelSU / APatch:
# проверяет update.json и ставит обновление, если оно есть.
MODDIR=${0%/*}
if [ ! -f "$MODDIR/bin/hostsctl" ]; then
  echo "hostsctl не найден: $MODDIR/bin/hostsctl"
  exit 1
fi
exec sh "$MODDIR/bin/hostsctl" update-action

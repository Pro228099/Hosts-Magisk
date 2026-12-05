#!/system/bin/sh
# Если systemless hosts удалили (например, выключили в Magisk), создаём снова,
# чтобы записи не потерялись после перезагрузки.
MODDIR=${0%/*}
if [ -f "$MODDIR/bin/hostsctl" ]; then
  sh "$MODDIR/bin/hostsctl" ensure >/dev/null 2>&1
fi

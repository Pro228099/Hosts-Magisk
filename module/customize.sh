#!/system/bin/sh
# Установщик Magisk / KernelSU / APatch.
export SKIPUNZIP=0

if ! command -v ui_print >/dev/null 2>&1; then
  ui_print() { printf '%s\n' "$*"; }
fi

ui_print "- Hosts Magisk"

if command -v set_perm_recursive >/dev/null 2>&1; then
  set_perm_recursive "$MODPATH/bin" 0 0 0755 0755
  set_perm_recursive "$MODPATH/webroot" 0 0 0755 0644
fi

if command -v set_perm >/dev/null 2>&1; then
  for f in action.sh post-fs-data.sh uninstall.sh; do
    [ -f "$MODPATH/$f" ] && set_perm "$MODPATH/$f" 0 0 0755
  done
fi

if sh "$MODPATH/bin/hostsctl" ensure >/dev/null 2>&1; then
  ui_print "- systemless hosts готов"
else
  ui_print "! Не удалось подготовить systemless hosts"
  ui_print "! Создайте его кнопкой в WebUI"
fi

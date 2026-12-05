(function () {
  'use strict';

  // ---------- чистые функции (тестируются в tests/test_ui.js) ----------

  function normalizeDomain(raw) {
    var d = String(raw == null ? '' : raw).trim().toLowerCase();
    d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
    d = d.replace(/^\*\./, '');
    d = d.split(/[\/?#]/)[0];
    d = d.replace(/:\d+$/, '');
    d = d.replace(/\.+$/, '');
    return d;
  }

  function analyzeBlockInput(raw) {
    var text = String(raw == null ? '' : raw).trim();
    var withoutScheme = text.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    return {
      domain: normalizeDomain(text),
      wildcard: /^\*\./.test(withoutScheme),
      path: /[\/?#]/.test(withoutScheme)
    };
  }

  function validDomain(d) {
    if (!d || d.length > 253) return false;
    if (d.indexOf('*') !== -1) return false;
    if (!/^[a-z0-9._-]+$/.test(d)) return false;
    if (d.charAt(0) === '.' || d.indexOf('..') !== -1 || d.slice(-1) === '-') return false;
    return /^([a-z0-9]([a-z0-9_-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(d);
  }

  function validIpv4(s) {
    if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(s)) return false;
    return s.split('.').every(function (p) {
      return Number(p) <= 255 && String(Number(p)) === p;
    });
  }

  function validIpv6(s) {
    if (s.indexOf(':') === -1) return false;
    if (!/^[0-9a-f:]+$/i.test(s)) return false;
    var halves = s.split('::');
    if (halves.length > 2) return false;
    var compressed = halves.length === 2;
    var groups = (halves[0] ? halves[0].split(':') : [])
      .concat(compressed && halves[1] ? halves[1].split(':') : []);
    if (!groups.every(function (g) {
      return /^[0-9a-f]{1,4}$/i.test(g);
    })) return false;
    return compressed ? groups.length < 8 : groups.length === 8;
  }

  function validIp(s) {
    return validIpv4(s) || validIpv6(s);
  }

  function shQuote(s) {
    return "'" + String(s).replace(/'/g, "'\\''") + "'";
  }

  function parseStatus(out) {
    try {
      return JSON.parse(String(out).trim());
    } catch (e) {
      return null;
    }
  }

  function parseList(out) {
    var res = [];
    String(out).split('\n').forEach(function (line) {
      if (!line) return;
      var p = line.split('\t');
      if (p.length < 3) return;
      res.push({ type: p[0] === 'B' ? 'block' : 'map', ip: p[1], host: p[2] });
    });
    return res;
  }

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = {
        normalizeDomain: normalizeDomain,
        validDomain: validDomain,
        analyzeBlockInput: analyzeBlockInput,
        validIpv4: validIpv4,
        validIpv6: validIpv6,
        validIp: validIp,
        parseStatus: parseStatus,
        parseList: parseList,
        shQuote: shQuote
      };
    }
    return;
  }

  // ---------- мост KsuWebUI ----------
  // ksu.exec(command, optionsJson, callbackName) в KernelSU;
  // ksu.exec(command, callbackName) в старых сборках KsuWebUI.
  // Второй/третий аргумент — ИМЯ глобальной функции, а не сама функция.

  var bridgeMode = null;
  var cbSeq = 0;

  function rawExec(command, mode, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var name = '__hosts_magisk_cb_' + (++cbSeq);
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        delete window[name];
        reject(new Error('timeout'));
      }, timeoutMs || 8000);
      window[name] = function (errno, stdout, stderr) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        delete window[name];
        resolve({ errno: Number(errno), stdout: stdout || '', stderr: stderr || '' });
      };
      try {
        if (mode === '3') window.ksu.exec(command, '{}', name);
        else window.ksu.exec(command, name);
      } catch (e) {
        done = true;
        clearTimeout(timer);
        delete window[name];
        reject(e);
      }
    });
  }

  function hasBridge() {
    return typeof window !== 'undefined' && window.ksu && typeof window.ksu.exec === 'function';
  }

  function detectBridge() {
    if (!hasBridge()) return Promise.resolve(false);
    return rawExec('echo __probe__', '3', 1500).then(function (r) {
      if (r.stdout.indexOf('__probe__') !== -1) {
        bridgeMode = '3';
        return true;
      }
      throw new Error('probe');
    }).catch(function () {
      return rawExec('echo __probe__', '2', 1500).then(function (r) {
        if (r.stdout.indexOf('__probe__') !== -1) {
          bridgeMode = '2';
          return true;
        }
        return false;
      }).catch(function () {
        return false;
      });
    });
  }

  function sh(command) {
    if (!bridgeMode) return Promise.reject(new Error('Нет доступа к root'));
    return rawExec(command, bridgeMode, 20000);
  }

  var scriptCache = null;

  function scriptPath() {
    if (scriptCache) return Promise.resolve(scriptCache);
    var candidates = [
      '/data/adb/modules/hosts_magisk/bin/hostsctl',
      '/data/adb/modules_update/hosts_magisk/bin/hostsctl'
    ];
    var i = 0;
    function next() {
      if (i >= candidates.length) return Promise.reject(new Error('Скрипт hostsctl не найден'));
      var p = candidates[i++];
      return sh('[ -f ' + shQuote(p) + ' ] && echo yes').then(function (r) {
        if (r.stdout.indexOf('yes') !== -1) {
          scriptCache = p;
          return p;
        }
        return next();
      });
    }
    return next();
  }

  function ctl(args) {
    return scriptPath().then(function (p) {
      return sh('sh ' + shQuote(p) + ' ' + args);
    }).then(function (r) {
      if (r.errno !== 0) {
        throw new Error((r.stderr || r.stdout || 'Ошибка выполнения').trim());
      }
      return r.stdout;
    });
  }

  // ---------- состояние и отрисовка ----------

  var state = { status: null, entries: [] };
  var busy = false;

  function $(id) {
    return document.getElementById(id);
  }

  function toast(msg, kind) {
    var el = $('toast');
    el.textContent = msg;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () {
      el.className = 'toast';
    }, 2800);
  }

  function setBusy(v) {
    busy = v;
    document.body.classList.toggle('busy', v);
  }

  function item(e) {
    var li = document.createElement('li');
    li.className = 'item';

    var main = document.createElement('div');
    main.className = 'item-main';
    var host = document.createElement('div');
    host.className = 'item-host';
    host.textContent = e.host;
    var ip = document.createElement('div');
    ip.className = 'item-ip';
    ip.textContent = e.ip;
    main.appendChild(host);
    main.appendChild(ip);

    var del = document.createElement('button');
    del.className = 'item-del';
    del.type = 'button';
    del.setAttribute('aria-label', 'Удалить ' + e.host);
    del.textContent = '\u00d7';
    var armed = false;
    del.onclick = function () {
      if (!armed) {
        armed = true;
        del.classList.add('armed');
        del.textContent = '\u2713';
        toast('Нажмите ещё раз, чтобы удалить ' + e.host);
        setTimeout(function () {
          armed = false;
          del.classList.remove('armed');
          del.textContent = '\u00d7';
        }, 3000);
        return;
      }
      run(function () {
        return ctl('remove ' + shQuote(e.host));
      }, 'Удалено: ' + e.host);
    };

    li.appendChild(main);
    li.appendChild(del);
    return li;
  }

  function empty(text) {
    var li = document.createElement('li');
    li.className = 'empty';
    li.textContent = text;
    return li;
  }

  function render() {
    var st = state.status || {};
    var line;
    if (!st.exists) line = 'хост-модуль не найден';
    else line = 'заблокировано: ' + st.blocked + ' · перенаправлено: ' + st.mapped;
    $('status-line').textContent = line;

    var banner = $('banner');
    var btext = $('banner-text');
    var baction = $('banner-action');
    banner.hidden = true;
    baction.hidden = true;
    baction.onclick = null;

    if (st.exists && st.disabled) {
      banner.hidden = false;
      banner.className = 'banner warn';
      btext.textContent = 'Модуль hosts отключён в менеджере — записи не применяются.';
      baction.hidden = false;
      baction.textContent = 'Включить';
      baction.onclick = function () {
        run(function () {
          return ctl('enable');
        }, 'Модуль включён. Перезагрузите устройство');
      };
    } else if (st.exists && !st.live) {
      banner.hidden = false;
      banner.className = 'banner info';
      btext.textContent = 'Изменения ещё не применены.';
      baction.hidden = false;
      baction.textContent = 'Применить';
      baction.onclick = function () {
        run(function () {
          return ctl('apply');
        }, 'Готово');
      };
    } else if (!st.exists) {
      banner.hidden = false;
      banner.className = 'banner info';
      btext.textContent = 'Нужен systemless hosts. Создать модуль?';
      baction.hidden = false;
      baction.textContent = 'Создать';
      baction.onclick = function () {
        run(function () {
          return ctl('ensure');
        }, 'Создан. Перезагрузите устройство');
      };
    }

    var blockList = $('block-list');
    var mapList = $('map-list');
    blockList.innerHTML = '';
    mapList.innerHTML = '';
    var nb = 0;
    var nm = 0;
    state.entries.forEach(function (e) {
      if (e.type === 'block') {
        nb++;
        blockList.appendChild(item(e));
      } else {
        nm++;
        mapList.appendChild(item(e));
      }
    });
    if (!nb) blockList.appendChild(empty('Пока ничего не заблокировано'));
    if (!nm) mapList.appendChild(empty('Нет перенаправлений'));

    $('file-path').textContent = st.path || '—';
    $('foot-info').textContent = st.exists
      ? (st.live ? 'Применено' : 'Не применено')
      : 'Модуль не найден';
  }

  function refresh() {
    return Promise.all([ctl('status'), ctl('list')]).then(function (r) {
      state.status = parseStatus(r[0]);
      state.entries = parseList(r[1]);
      render();
    });
  }

  function run(fn, okMsg) {
    if (busy) return Promise.resolve();
    setBusy(true);
    return Promise.resolve().then(fn).then(function (out) {
      return ctl('apply').catch(function () {
        return '';
      }).then(function () {
        return refresh().then(function () {
          if (okMsg) toast(okMsg);
          return out;
        });
      });
    }).catch(function (e) {
      toast(e.message || String(e), 'err');
    }).then(function (v) {
      setBusy(false);
      return v;
    });
  }

  function loadFile() {
    return ctl('raw').then(function (out) {
      $('file-raw').textContent = out || '(пусто)';
    }).catch(function (e) {
      $('file-raw').textContent = 'Ошибка: ' + e.message;
    });
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (e) {
      /* игнорируем */
    }
    document.body.removeChild(ta);
    return Promise.resolve();
  }

  function bulkAdd(kind) {
    var ta = $(kind === 'block' ? 'block-bulk' : 'map-bulk');
    var lines = String(ta.value || '').split(/\r?\n/).map(function (l) {
      return l.trim();
    }).filter(function (l) {
      return l && l.charAt(0) !== '#';
    });
    if (!lines.length) {
      toast('Список пуст', 'err');
      return;
    }
    var valid = [];
    var bad = 0;
    lines.forEach(function (l) {
      if (kind === 'block') {
        var d = normalizeDomain(l.split(/\s+/)[0]);
        if (validDomain(d)) valid.push(d);
        else bad++;
      } else {
        var p = l.split(/\s+/);
        if (p.length >= 2 && validIp(p[0]) && validDomain(normalizeDomain(p[1]))) {
          valid.push(p[0] + ' ' + normalizeDomain(p[1]));
        } else {
          bad++;
        }
      }
    });
    if (!valid.length) {
      toast('Нет корректных строк', 'err');
      return;
    }
    var b64;
    try {
      b64 = btoa(valid.join('\n'));
    } catch (e) {
      toast('Поддерживаются только ASCII-домены', 'err');
      return;
    }
    run(function () {
      return ctl('import ' + kind + ' ' + shQuote(b64));
    }, 'Импорт: ' + valid.length + (bad ? ', пропущено: ' + bad : '')).then(function () {
      ta.value = '';
    });
  }

  function initTabs() {
    var tabs = document.querySelectorAll('.tab');
    Array.prototype.forEach.call(tabs, function (t) {
      t.addEventListener('click', function () {
        Array.prototype.forEach.call(tabs, function (x) {
          x.classList.toggle('active', x === t);
        });
        ['block', 'map', 'file'].forEach(function (name) {
          var panel = $('tab-' + name);
          if (panel) panel.hidden = name !== t.getAttribute('data-tab');
        });
        if (t.getAttribute('data-tab') === 'file') loadFile();
      });
    });
  }

  function initForms() {
    $('block-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var info = analyzeBlockInput($('block-input').value);
      if (!validDomain(info.domain)) {
        toast('Некорректный домен', 'err');
        return;
      }
      var withSubs = $('block-subs').checked;
      var cmd = withSubs
        ? 'add block-subs ' + shQuote(info.domain)
        : 'add block ' + shQuote(info.domain);
      var msg = 'Заблокировано: ' + info.domain;
      if (withSubs) msg += ' + частые поддомены';
      if (info.wildcard) msg += ' (hosts не умеет *, блокирую точное имя)';
      if (info.path) msg += ' (путь игнорируется)';
      run(function () {
        return ctl(cmd);
      }, msg).then(function () {
        $('block-input').value = '';
      });
    });

    $('map-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var ip = $('map-ip').value.trim();
      var dom = normalizeDomain($('map-domain').value);
      if (!validIp(ip)) {
        toast('Некорректный IP', 'err');
        return;
      }
      if (!validDomain(dom)) {
        toast('Некорректный домен', 'err');
        return;
      }
      run(function () {
        return ctl('add map ' + shQuote(ip) + ' ' + shQuote(dom));
      }, 'Добавлено: ' + dom).then(function () {
        $('map-domain').value = '';
      });
    });

    $('block-bulk-add').addEventListener('click', function () {
      bulkAdd('block');
    });
    $('map-bulk-add').addEventListener('click', function () {
      bulkAdd('map');
    });

    $('refresh').addEventListener('click', function () {
      run(function () {
        return Promise.resolve('');
      }, 'Обновлено');
    });

    $('copy-raw').addEventListener('click', function () {
      copyText($('file-raw').textContent).then(function () {
        toast('Файл скопирован');
      });
    });
  }

  function boot() {
    initTabs();
    initForms();
    detectBridge().then(function (ok) {
      if (!ok) {
        $('status-line').textContent = 'Нет доступа к KsuWebUI';
        toast('Откройте модуль через KsuWebUI', 'err');
        return;
      }
      refresh().catch(function (e) {
        toast(e.message || String(e), 'err');
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

/* ===========================================================================
   EDE 文件核对助手 v5.0.12  ·  粘贴即用版（不需要装任何插件）
   ---------------------------------------------------------------------------
   怎么用（就 3 步）：
     1. 在创维 PLM 里打开「产品数据 -> EDE文件查询报表」，等表格出来
     2. 按 F12 打开控制台（Console），全选复制本文件全部内容粘进去，回车
        * 若浏览器提示不让粘贴，先手动输入  allow pasting  回车，再粘贴
     3. 右下角出现小圆球 -> 点开，把物料编码粘进去，点「开始查询」

   本文件粘贴回车后会立即自动执行（v5.0.4 之前的版本粘贴后没反应，是因为
   它只是一个函数定义、从来没被调用）。
   报错只报一次，不会反复弹窗；启动失败就停下，不再循环重试。
   想再叫出来：在控制台输入  EDE_run()  回车。
   =========================================================================== */
void function () {
  'use strict';

  // 在线更新：本文件若是用 <script src="https://…/ede.js"> 载入的，就把所在目录记成更新源。
  // 之后面板会自动去这个目录拉 version.js 比对版本，点一下就能原地升级。
  try {
    var _selfSrc = (document.currentScript && document.currentScript.src) || '';
    globalThis.__EDE_SELF_REMOTE__ = /^https?:/i.test(_selfSrc);
    if (globalThis.__EDE_SELF_REMOTE__) {
      var _selfBase = _selfSrc.replace(/[?#].*$/, '').replace(/\/[^\/]*$/, '');
      if (_selfBase) {
        globalThis.__EDE_UPDATE_BASE__ = _selfBase;
        try { localStorage.setItem('ede_update_base_v1', _selfBase); } catch (e2) {}
      }
    }
  } catch (e1) {}

  var MAIN = async (args) => {
  const NS = '__EDE_V4__';
  const VERSION = '5.0.12';

  // ---------- 0. 清理旧注入 ----------
  try { if (globalThis[NS] && typeof globalThis[NS].destroy === 'function') globalThis[NS].destroy(); } catch (e) { /* ignore */ }
  if (globalThis.__EDE_V3__ && typeof globalThis.__EDE_V3__.destroy === 'function') { try { globalThis.__EDE_V3__.destroy(); } catch (e) { /* ignore */ } }
  document.querySelectorAll('[data-ede-v4],[data-ede-v3],[data-ede-batch],[data-ede-rc],[data-ede-viewer],[data-popup-test],[data-embedtest]').forEach(n => n.remove());

  // ---------- 1. 报表页定位 ----------
  let frame = null, fdoc = null, fwin = null;

  function findReportFrame() {
    const frames = Array.from(document.querySelectorAll('iframe'));
    return frames.find(f => /sht_186/.test(f.src || '')) || null;
  }
  function ensureFrame() {
    const f = findReportFrame();
    if (!f) { frame = null; fdoc = null; fwin = null; return false; }
    try {
      const d = f.contentDocument, w = f.contentWindow;
      if (!d || !d.body) return false;
      frame = f; fdoc = d; fwin = w; return true;
    } catch (e) { frame = null; fdoc = null; fwin = null; return false; }
  }

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- 2. 报表操作 ----------
  function setField(name, value) {
    if (!fdoc || !fwin) return false;
    const el = fdoc.querySelector('input[name="' + name + '"]');
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(fwin.HTMLInputElement.prototype, 'value').set;
    setter.call(el, value);
    ['input', 'keyup', 'change', 'blur'].forEach(t => el.dispatchEvent(new fwin.Event(t, { bubbles: true })));
    const item = el.closest('.layui-form-item');
    if (item && item.hasAttribute('cpcvalue')) item.setAttribute('cpcvalue', value);
    return true;
  }

  // 写入并校验：值没落进输入框就重试（layui 偶尔会回填旧值）
  function setFieldVerified(name, value) {
    for (let k = 0; k < 4; k++) {
      setField(name, value);
      const el = fdoc && fdoc.querySelector('input[name="' + name + '"]');
      if (el && String(el.value).trim() === String(value).trim()) return true;
    }
    return false;
  }

  function resetAllFilters() {
    if (!fdoc || !fwin) return;
    ['i.itemcode', 'i.itemdesc', 'i.brand', 'e.keycname'].forEach(n => setField(n, ''));
    const dt = fdoc.querySelector('#oupdatetime');
    if (dt) {
      const setter = Object.getOwnPropertyDescriptor(fwin.HTMLInputElement.prototype, 'value').set;
      setter.call(dt, '');
      ['input', 'keyup', 'change', 'blur'].forEach(t => dt.dispatchEvent(new fwin.Event(t, { bubbles: true })));
      const it = dt.closest('.layui-form-item');
      if (it) it.setAttribute('cpcvalue', '');
    }
    fdoc.querySelectorAll('.layui-form-item[cpcvalue]').forEach(it => {
      const i = it.querySelector('input');
      if (i && !i.value) it.setAttribute('cpcvalue', '');
    });
  }

  function readTotal() {
    if (!fdoc) return null;
    const p = fdoc.querySelector('#pagination');
    const txt = (p ? p.innerText : '') || (fdoc.body.innerText || '');
    const m = String(txt).replace(/,/g, '').match(/共有\s*(\d+)\s*条记录/);
    return m ? Number(m[1]) : null;
  }

  function readRows() {
    if (!fdoc) return [];
    const api = fwin && fwin.ShtQueryOptions && fwin.ShtQueryOptions.api;
    if (api && typeof api.forEachNode === 'function') {
      const out = [];
      api.forEachNode(n => { if (n && n.data) out.push(n.data); });
      if (out.length) return out;
    }
    return Array.from(fdoc.querySelectorAll('.ag-center-cols-container .ag-row')).map(r => {
      const get = (c) => {
        const cell = r.querySelector('[col-id="' + c + '"]');
        return cell ? cell.textContent.replace(/\s+/g, ' ').trim() : '';
      };
      return { xh: get('xh'), itemcode: get('itemcode'), itemdesc: get('itemdesc'), edecode: get('edecode'), ededocid: get('ededocid') };
    });
  }

  async function waitForRows(expected, timeoutMs) {
    const start = Date.now();
    let jumped = false;
    while (Date.now() - start < (timeoutMs || 12000)) {
      const rows = readRows();
      if (rows.length) {
        if (!expected) return rows;
        const hit = rows.some(r => String(r.itemcode || '').trim().toLowerCase() === String(expected).toLowerCase());
        if (hit) return rows;
      }
      const first = fdoc && fdoc.querySelector('#pagefirst');
      if (!jumped && rows.length === 0 && Date.now() - start > 1800 && first) { first.click(); jumped = true; }
      await sleep(300);
    }
    return readRows();
  }

  // 点击搜索并等到网格真正换成「属于本次编码」的数据（避免读到上一次的结果）
  // 返回 { rows, total, stale }；stale=true 表示读到的数据仍不属于本次搜索，结果不可信
  async function searchAndWait(expected) {
    const norm = (v) => String(v || '').trim().toLowerCase();
    const target = norm(expected);
    const sig = (rows, total) => rows.length + '|' + total + '|' +
      rows.slice(0, 3).map(r => norm(r.itemcode)).join(',');

    // 归属判定：本次结果的每一行都必须包含目标编码（前缀查询时全部命中前缀）
    // 另加严格判定：只有 1 行且目标只是它的前缀 → 很可能是上一次查询的残留，不算命中
    const belongs = (rows) => {
      if (!rows.length) return true;
      if (!target) return true;
      if (!rows.every(r => norm(r.itemcode).indexOf(target) >= 0)) return false;
      if (rows.some(r => norm(r.itemcode) === target)) return true;
      if (rows.length === 1 && norm(rows[0].itemcode).length > target.length) return false;
      return true;
    };

    const runOnce = async (maxMs) => {
      const preSig = sig(readRows(), readTotal());
      const btn = fdoc.querySelector('#btn-search');
      if (btn) btn.click();
      const t0 = Date.now();
      let prevKey = null, stable = 0, lastRows = [], lastTotal = null;
      let jumped = false;
      while (Date.now() - t0 < maxMs) {
        await sleep(180);
        const rows = readRows();
        const total = readTotal();
        lastRows = rows; lastTotal = total;
        let consistent;
        if (total == null) consistent = rows.length > 0;
        else if (total === 0) consistent = rows.length === 0;
        else if (total > 50) consistent = rows.length > 0;
        else consistent = rows.length === total;
        const key = sig(rows, total);
        if (key === prevKey) stable++; else { stable = 0; prevKey = key; }
        const waited = Date.now() - t0;
        if (!jumped && rows.length === 0 && waited > 1600) {
          const pf = fdoc.querySelector('#pagefirst');
          if (pf) { pf.click(); jumped = true; }
        }
        const changed = key !== preSig;
        // 数据没变化时不可信（旧行残留），必须等到足够久再认命
        const minWait = changed ? 900 : 1600;
        // 「0 条」可能是查询过程中的中间态，必须多等一会才采信
        const zeroOk = total !== 0 || waited > 1800;
        if (waited > minWait && stable >= 2 && consistent && zeroOk && belongs(rows)) break;
      }
      return { rows: lastRows, total: lastTotal };
    };

    let r = await runOnce(16000);
    let stale = !belongs(r.rows);
    if (stale) {                       // 再给一次机会：重新点搜索
      await sleep(400);
      r = await runOnce(10000);
      stale = !belongs(r.rows);
    }

    // 收尾校正：分页显示的总数小于已读行数时，只保留前面的有效行
    const totalF = readTotal();
    const finalTotal = totalF == null ? (r.total == null ? r.rows.length : r.total) : totalF;
    let rows = r.rows;
    if (finalTotal != null && finalTotal <= 50 && rows.length > finalTotal) {
      rows = finalTotal === 0 ? [] : rows.slice(0, finalTotal);
    }
    return { rows, total: finalTotal, stale };
  }

  const hasFile = (r) => {
    const v = String(r && r.ededocid != null ? r.ededocid : '').trim();
    return !!v && v !== '0' && v.toLowerCase() !== 'null';
  };

  function pickRow(rows, code) {
    const target = String(code || '').trim().toLowerCase();
    const exact = rows.find(r => String(r.itemcode || '').trim().toLowerCase() === target);
    if (exact) return { row: exact, exact: true };
    const fuzzy = rows.find(r => String(r.itemcode || '').trim().toLowerCase().indexOf(target) >= 0 && hasFile(r))
      || rows.find(r => String(r.itemcode || '').trim().toLowerCase().indexOf(target) >= 0);
    return fuzzy ? { row: fuzzy, exact: false } : null;
  }

  function liveParts(itemcode) {
    if (!fdoc) return null;
    const rowsNow = Array.from(fdoc.querySelectorAll('.ag-center-cols-container .ag-row'));
    let row = null;
    for (const rr of rowsNow) {
      const c = rr.querySelector('[col-id="itemcode"]');
      if (c && c.textContent.replace(/\s+/g, ' ').trim() === itemcode) { row = rr; break; }
    }
    if (!row && rowsNow.length) row = rowsNow[0];
    if (!row) return null;
    const cell = row.querySelector('[col-id="ededocid"]');
    if (!cell) return null;
    const anchor = cell.querySelector('.cpcdoc') || cell.querySelector('a');
    return { row, cell, anchor, rect: anchor ? anchor.getBoundingClientRect() : cell.getBoundingClientRect() };
  }

  async function menuItems() {
    if (!fdoc) return [];
    const boxes = Array.from(fdoc.querySelectorAll('.ag-menu, .ag-menu-list')).filter(m => m.getBoundingClientRect().height > 0);
    let list = [];
    if (boxes.length) {
      list = Array.from(boxes[boxes.length - 1].querySelectorAll('.ag-menu-option, [role="menuitem"]'))
        .map(i => i.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    }
    if (!list.length) {
      list = Array.from(fdoc.querySelectorAll('.ag-menu-option'))
        .filter(i => i.getBoundingClientRect().height > 0)
        .map(i => i.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    }
    return Array.from(new Set(list));
  }

  async function rightClickEde(code) {
    if (!ensureFrame()) return { ok: false, reason: 'no_frame' };
    const strategies = [
      ['mousedown', 'contextmenu', 'mouseup'],
      ['cell:mousedown', 'contextmenu'],
      ['cell:mousedown', 'cell:contextmenu', 'cell:mouseup'],
      ['row:mousedown', 'contextmenu']
    ];
    for (let s = 0; s < strategies.length; s++) {
      try {
        fdoc.body.click();
        await sleep(180);
        const p = liveParts(code);
        if (!p || !p.anchor) return { ok: false, reason: 'no_anchor' };
        const r = p.rect;
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const mk = (type, target) => target.dispatchEvent(new fwin.MouseEvent(type, {
          bubbles: true, cancelable: true, view: fwin, button: 2, buttons: 2,
          clientX: cx, clientY: cy, screenX: cx, screenY: cy
        }));
        for (const step of strategies[s]) {
          if (step.indexOf(':') > 0) {
            const parts = step.split(':');
            mk(parts[1], parts[0] === 'cell' ? p.cell : p.row);
          } else mk(step, p.anchor);
          await sleep(55);
        }
        await sleep(600);
        const items = await menuItems();
        if (items.length) return { ok: true, items, strategy: s };
      } catch (e) { /* next */ }
    }
    return { ok: false, reason: 'menu_not_shown' };
  }

  // ---------- 3. 文件 URL ----------
  function buildViewUrl(filecode, name) {
    const lg = String((fwin && fwin.g_loginguid) || '');
    return location.origin + '/viewPDF.jsp?filecode=' + filecode +
      '&filename=' + encodeURIComponent(name || '') +
      '&loginguid=' + encodeURIComponent(lg) + '&nolog=true';
  }
  // ---------- 4. 图标 ----------
  const IC = {
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    chevronRight: '<path d="M9 5l7 7-7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
    play: '<path d="M7 4l12 8-12 8z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    trash: '<path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5"/>',
    pointer: '<path d="M5 3l6.5 16 2.2-6.3L20 10.5z"/><path d="M2 2l3 3"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    zoomIn: '<circle cx="11" cy="11" r="7"/><path d="M11 8v6M8 11h6M20 20l-3.6-3.6"/>',
    zoomOut: '<circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-3.6-3.6"/>',
    rotateCw: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.2v5.6h-5.6"/>',
    rotateCcw: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3.5 3.2v5.6h5.6"/>',
    contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor" stroke="none"/>',
    minus: '<path d="M5 12h14"/>',
    expand: '<path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5"/>',
    hand: '<path d="M8 11V5.5a1.5 1.5 0 0 1 3 0V11"/><path d="M11 10.5V4.5a1.5 1.5 0 0 1 3 0V11"/><path d="M14 11V6.5a1.5 1.5 0 0 1 3 0V13"/><path d="M17 12.5V10a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1.5a5 5 0 0 1-3.9-1.9L4 15.5a1.6 1.6 0 0 1 2.4-2L8 15"/>',
    grip: '<circle cx="9" cy="7" r="1.4"/><circle cx="15" cy="7" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="17" r="1.4"/><circle cx="15" cy="17" r="1.4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.6v.1"/>',
    check: '<path d="M5 13l4 4L19 7"/>',
    warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.2v.1"/>',
    empty: '<path d="M4 7h16v13H4z"/><path d="M8 7V4h8v3"/><path d="M9 12h6"/>',
    clockSmall: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4.2l2.8 1.7"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M7 3v6h8V3"/><path d="M7 21v-7h10v7"/>',
    pencil: '<path d="M15 4l5 5L8 21H3v-5z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.4 8.6l-2.1 5.2-5.2 2.1 2.1-5.2z"/>',
    bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    download: '<path d="M12 4v11"/><path d="M7.5 11.5L12 16l4.5-4.5"/><path d="M4 19h16"/>'
  };
  const icon = (n, cls) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + (cls ? ' class="' + cls + '"' : '') + '>' + (IC[n] || '') + '</svg>';

  // ---------- 5. 外壳 ----------
  const host = document.createElement('div');
  host.setAttribute('data-ede-v4', '1');
  host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none';
  const shadow = host.attachShadow({ mode: 'open' });

  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .sq {
    font: 13px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif;
    color: #111827; -webkit-font-smoothing: antialiased;
  }
  button { font: inherit; cursor: pointer; border: 0; background: none; color: inherit; padding: 0; }
  svg { width: 16px; height: 16px; flex-shrink: 0; display: block; }
  ::-webkit-scrollbar { width: 10px; height: 10px; }
  ::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 10px; border: 2px solid #fff; }
  ::-webkit-scrollbar-thumb:hover { background: #9ca3af; }
  ::-webkit-scrollbar-track { background: transparent; }

  /* ================= 悬浮球 ================= */
  .ball {
    position: fixed; right: 24px; bottom: 92px; width: 54px; height: 54px; border-radius: 50%;
    pointer-events: auto; cursor: grab; display: flex; align-items: center; justify-content: center;
    background: #1d4ed8; color: #fff; border: 1px solid #163fb0;
    box-shadow: 0 6px 18px rgba(17, 24, 39, .22);
    transition: transform .16s ease, box-shadow .16s ease; user-select: none; touch-action: none;
  }
  .ball:hover { transform: translateY(-1px); box-shadow: 0 10px 24px rgba(17, 24, 39, .28); }
  .ball:active { cursor: grabbing; transform: scale(.96); }
  .ball svg { width: 24px; height: 24px; }
  .ball .badge {
    position: absolute; top: -4px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px;
    border-radius: 10px; background: #fff; color: #1d4ed8; font-size: 11px; font-weight: 700;
    display: flex; align-items: center; justify-content: center; border: 1px solid #cbd5e1;
  }
  .ball .dot { position: absolute; bottom: 1px; right: 1px; width: 11px; height: 11px; border-radius: 50%; background: #16a34a; border: 2px solid #fff; }
  .ball .dot.off { background: #dc2626; }
  .ball .dot.busy { background: #d97706; }
  .ball.hidden { display: none; }

  /* ================= 侧栏 / 浮窗 ================= */
  .drawer {
    position: fixed; right: 0; top: 0; left: auto; bottom: auto; height: 100%; width: 440px;
    min-width: 320px; max-width: 100vw; min-height: 260px;
    pointer-events: auto; background: #fff; border-left: 1px solid #e5e7eb;
    box-shadow: -12px 0 36px rgba(17, 24, 39, .12);
    display: flex; flex-direction: column; overflow: hidden;
    transform: translateX(102%); transition: transform .26s cubic-bezier(.4, 0, .2, 1);
  }
  .drawer.open { transform: translateX(0); }
  .drawer.floating { border: 1px solid #e5e7eb; border-radius: 12px; box-shadow: 0 16px 48px rgba(17, 24, 39, .2); }

  /* 缩放手柄 */
  .rz { position: absolute; z-index: 5; }
  .rz-n { top: 0; left: 0; right: 0; height: 6px; cursor: ns-resize; }
  .rz-s { bottom: 0; left: 0; right: 0; height: 6px; cursor: ns-resize; }
  .rz-w { left: 0; top: 0; bottom: 0; width: 6px; cursor: ew-resize; }
  .rz-sw { left: 0; bottom: 0; width: 14px; height: 14px; cursor: nesw-resize; }
  .drawer.floating .rz-nw, .drawer.floating .rz-ne, .drawer.floating .rz-e,
  .drawer.floating .rz-se { display: block; }
  .rz-nw { display: none; left: 0; top: 0; width: 14px; height: 14px; cursor: nwse-resize; }
  .rz-ne { display: none; right: 0; top: 0; width: 14px; height: 14px; cursor: nesw-resize; }
  .rz-e { display: none; right: 0; top: 0; bottom: 0; width: 6px; cursor: ew-resize; }
  .rz-se { display: none; right: 0; bottom: 0; width: 16px; height: 16px; cursor: nwse-resize; }

  /* 头部 */
  .hd {
    display: flex; align-items: center; gap: 9px; padding: 11px 10px 11px 12px;
    background: #fff; border-bottom: 1px solid #eef0f3; flex-shrink: 0; cursor: move; touch-action: none;
  }
  .hd .brand {
    width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0; background: #1d4ed8; color: #fff;
    display: flex; align-items: center; justify-content: center;
  }
  .hd .brand svg { width: 17px; height: 17px; }
  .hd .ttl { flex: 1; min-width: 0; }
  .hd .ttl b { display: block; font-size: 13.5px; font-weight: 650; letter-spacing: .1px; }
  .hd .ttl .st { display: flex; align-items: center; gap: 5px; margin-top: 1px; }
  .hd .ttl .st i { width: 6px; height: 6px; border-radius: 50%; background: #16a34a; flex-shrink: 0; }
  .hd .ttl .st i.off { background: #dc2626; }
  .hd .ttl .st span { font-size: 11.5px; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ib {
    width: 28px; height: 28px; border-radius: 7px; color: #4b5563; display: flex; align-items: center; justify-content: center;
    transition: background .14s, color .14s;
  }
  .ib:hover { background: #f3f4f6; color: #111827; }
  .ib.on { background: #eef2ff; color: #1d4ed8; }

  /* 标签页 */
  .tabs { display: flex; gap: 2px; padding: 0 10px; border-bottom: 1px solid #eef0f3; background: #fff; flex-shrink: 0; }
  .tab {
    position: relative; height: 38px; padding: 0 10px; font-size: 12.5px; color: #6b7280;
    display: inline-flex; align-items: center; gap: 5px; font-weight: 500;
  }
  .tab em {
    font-style: normal; font-size: 10.5px; font-weight: 600; color: #6b7280; background: #f3f4f6;
    border-radius: 999px; padding: 0 5px; min-width: 16px; text-align: center; line-height: 15px;
  }
  .tab.on { color: #1d4ed8; font-weight: 620; }
  .tab.on em { background: #eef2ff; color: #1d4ed8; }
  .tab.on::after { content: ""; position: absolute; left: 8px; right: 8px; bottom: -1px; height: 2px; background: #1d4ed8; border-radius: 2px; }

  .pane { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .pane[hidden] { display: none; }

  /* 输入区 */
  .composer { padding: 10px 12px 9px; border-bottom: 1px solid #eef0f3; flex-shrink: 0; }
  .composer textarea {
    width: 100%; height: 78px; resize: vertical; padding: 9px 10px; font: 12.5px/1.7 "SF Mono", Consolas, monospace;
    color: #111827; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; outline: none;
    transition: border-color .14s, box-shadow .14s;
  }
  .composer textarea::placeholder { color: #9ca3af; }
  .composer textarea:focus { border-color: #93b4fb; background: #fff; box-shadow: 0 0 0 3px rgba(29, 78, 216, .1); }
  .row { display: flex; gap: 6px; margin-top: 8px; }
  .btn {
    height: 32px; padding: 0 10px; border-radius: 8px; font-size: 12.5px; font-weight: 500;
    display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    background: #f3f4f6; color: #374151; border: 1px solid #e5e7eb; transition: background .14s, border-color .14s;
  }
  .btn:hover { background: #e9ecef; }
  .btn svg { width: 14px; height: 14px; }
  .btn.pri { flex: 1; background: #1d4ed8; color: #fff; border-color: #1a45bd; font-weight: 600; }
  .btn.pri:hover { background: #1a45bd; }
  .btn.pri:disabled { background: #93a7d6; border-color: #93a7d6; cursor: default; }
  .hint { margin-top: 7px; font-size: 11.5px; color: #9ca3af; line-height: 1.5; }

  /* 统计 */
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; padding: 10px 12px 8px; flex-shrink: 0; }
  .st {
    border: 1px solid #eef0f3; border-radius: 8px; padding: 6px 3px 5px; text-align: center; background: #fafafa;
    transition: background .14s, border-color .14s;
  }
  .st b { display: block; font-size: 17px; font-weight: 700; line-height: 1.15; font-variant-numeric: tabular-nums; letter-spacing: -.3px; }
  .st span { display: block; font-size: 10.5px; color: #6b7280; margin-top: 1px; letter-spacing: .2px; }
  .st.ok b { color: #15803d; } .st.multi b { color: #b45309; } .st.none b { color: #b91c1c; } .st.nofile b { color: #4b5563; }

  /* 筛选 */
  .filter { position: relative; margin: 0 12px 8px; flex-shrink: 0; }
  .filter svg.ic { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); width: 14px; height: 14px; color: #9ca3af; }
  .filter input {
    width: 100%; height: 32px; padding: 0 28px 0 30px; font-size: 12.5px; color: #111827;
    background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; outline: none; transition: border-color .14s, background .14s;
  }
  .filter input::placeholder { color: #9ca3af; }
  .filter input:focus { border-color: #93b4fb; background: #fff; }
  .filter .clr { position: absolute; right: 5px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border-radius: 6px; color: #9ca3af; display: none; align-items: center; justify-content: center; }
  .filter .clr:hover { background: #eef0f3; color: #4b5563; }
  .filter.has .clr { display: flex; }

  /* 列表 */
  .list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 12px 10px; }
  .empty { padding: 34px 12px; text-align: center; color: #9ca3af; }
  .empty svg { width: 30px; height: 30px; margin: 0 auto 8px; color: #d1d5db; }
  .empty b { display: block; font-size: 12.5px; font-weight: 600; color: #6b7280; margin-bottom: 3px; }
  .empty span { font-size: 11.5px; line-height: 1.7; }

  .card {
    border: 1px solid #eef0f3; border-radius: 9px; margin-bottom: 6px; background: #fff;
    transition: border-color .14s, box-shadow .14s; overflow: hidden; cursor: pointer;
  }
  .card:hover { border-color: #c7d7fb; box-shadow: 0 2px 10px rgba(17, 24, 39, .06); }
  .card:hover .code { color: #1d4ed8; }
  .card.sel { border-color: #93b4fb; box-shadow: 0 0 0 2px rgba(29, 78, 216, .1); }
  .card .top { display: flex; align-items: flex-start; gap: 7px; padding: 8px 10px 0; cursor: pointer; }
  .card .idx { font-size: 11px; color: #b0b7c3; font-variant-numeric: tabular-nums; min-width: 15px; padding-top: 2px; }
  .card .mid { flex: 1; min-width: 0; }
  .card .code { font-size: 14px; font-weight: 650; letter-spacing: -.1px; word-break: break-all; line-height: 1.45; font-variant-numeric: tabular-nums; }
  .card .sub1 { margin-top: 3px; font-size: 12px; color: #6b7280; word-break: break-all; line-height: 1.55; }
  .card .sub1 .fn { color: #1f2937; font-weight: 600; font-variant-numeric: tabular-nums; letter-spacing: .1px; }
  .card .sub1 .sep { color: #d1d5db; margin: 0 5px; }
  .card .desc {
    margin-top: 3px; font-size: 12.5px; line-height: 1.55; color: #4b5563;
    word-break: break-all; overflow-wrap: anywhere; letter-spacing: 0;
  }
  .card .desc .lbl {
    display: inline-block; font-size: 11px; line-height: 15px; padding: 0 5px;
    border-radius: 4px; background: #f3f4f6; color: #6b7280; margin-right: 5px;
    vertical-align: 1px; font-weight: 600;
  }
  .tag {
    font-size: 11px; padding: 1px 7px; border-radius: 999px; flex-shrink: 0; font-weight: 600; line-height: 16px;
    display: inline-flex; align-items: center; gap: 3px; margin-top: 2px;
  }
  .tag.ok { background: #ecfdf3; color: #15803d; }
  .tag.multi { background: #fffaeb; color: #b45309; }
  .tag.none { background: #fef2f2; color: #b91c1c; }
  .tag.nofile, .tag.fail, .tag.err { background: #f3f4f6; color: #4b5563; }
  .tag.stale { background: #fff7ed; color: #c2410c; }
  .acts { display: flex; gap: 4px; padding: 6px 10px 8px 32px; flex-wrap: wrap; }
  .ab {
    height: 25px; padding: 0 8px; border-radius: 6px; font-size: 11.5px; font-weight: 500;
    display: inline-flex; align-items: center; gap: 4px; background: #f9fafb; color: #374151;
    border: 1px solid #e5e7eb; text-decoration: none; transition: background .13s, border-color .13s, color .13s;
  }
  .ab svg { width: 13px; height: 13px; }
  .ab:hover { background: #eef2ff; border-color: #c7d7fb; color: #1d4ed8; }
  .ab.pri { background: #eef2ff; border-color: #d3dffb; color: #1d4ed8; }
  .ab.pri:hover { background: #e0e9fd; }
  .ab.warn { background: #fffaeb; border-color: #fbe4b7; color: #b45309; }
  .sub { border-top: 1px solid #f4f5f7; margin-top: 2px; padding: 5px 10px 7px 32px; background: #fcfcfd; }
  .sub-row { display: flex; align-items: center; gap: 6px; padding: 5px 0; font-size: 12px; border-top: 1px solid #f4f5f7; cursor: pointer; border-radius: 5px; }
  .sub-row:first-child { border-top: none; }
  .sub-row:hover { background: #f2f6ff; }
  .sub-row .ic2 { flex: 1; min-width: 0; }
  .sub-row .ic2 b { font-size: 12.5px; font-weight: 600; color: #111827; font-variant-numeric: tabular-nums; letter-spacing: .1px; }
  .sub-row .ic2 span { display: block; font-size: 11.5px; color: #6b7280; word-break: break-all; font-variant-numeric: tabular-nums; margin-top: 1px; }
  .sub-row .ic2 .dsc { font-size: 12px; color: #4b5563; line-height: 1.5; margin-top: 2px; font-variant-numeric: normal; }
  .sub-row .ab { height: 22px; padding: 0 7px; font-size: 11px; }
  .muted { color: #9ca3af; }

  /* 历史 */
  .hist { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 12px 12px; }
  .hist-hd { display: flex; align-items: center; justify-content: space-between; padding: 0 0 8px; }
  .hist-hd span { font-size: 11.5px; color: #9ca3af; }
  .hitem { border: 1px solid #eef0f3; border-radius: 9px; padding: 9px 10px; margin-bottom: 6px; transition: border-color .14s, background .14s; }
  .hitem:hover { border-color: #dbe2ef; background: #fcfcfd; }
  .hitem .r1 { display: flex; align-items: center; gap: 6px; }
  .hitem .when { font-size: 12px; font-weight: 600; color: #1f2937; font-variant-numeric: tabular-nums; }
  .hitem .cnt { font-size: 11px; color: #6b7280; background: #f3f4f6; border-radius: 999px; padding: 0 6px; }
  .hitem .r2 { margin-top: 4px; font-size: 11.5px; color: #6b7280; word-break: break-all; line-height: 1.55; }
  .hitem .r3 { display: flex; gap: 4px; margin-top: 6px; flex-wrap: wrap; }
  .hitem .mini { font-size: 11px; color: #4b5563; background: #f9fafb; border: 1px solid #eef0f3; border-radius: 5px; padding: 0 6px; line-height: 18px; }
  .hitem .mini.ok { color: #15803d; background: #ecfdf3; border-color: #d6f5e3; }
  .hitem .mini.multi { color: #b45309; background: #fffaeb; border-color: #fbe4b7; }
  .hitem .mini.none { color: #b91c1c; background: #fef2f2; border-color: #fbdcdc; }

  /* 底部 */
  .foot { flex-shrink: 0; border-top: 1px solid #eef0f3; background: #fcfcfd; }
  .foot .bar { display: flex; align-items: center; gap: 8px; padding: 7px 12px; }
  .prog { flex: 1; min-width: 0; font-size: 11.5px; color: #4b5563; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .foot .ib { width: 24px; height: 24px; }
  .foot .ib svg { width: 14px; height: 14px; }
  .log {
    max-height: 108px; overflow-y: auto; padding: 0 12px 8px; font-size: 11.5px; color: #6b7280;
    white-space: pre-wrap; line-height: 1.6; border-top: 1px solid #f4f5f7;
  }
  .log[hidden] { display: none; }
  .log .ln { padding: 1px 0; }
  .log .ln i { color: #b0b7c3; font-style: normal; margin-right: 6px; font-variant-numeric: tabular-nums; }


  /* ================= 环境提示 / 保存条 ================= */
  .envbar {
    display: flex; align-items: center; gap: 6px; margin: 8px 12px 0; padding: 7px 9px;
    border: 1px solid #fbe4b7; background: #fffaeb; color: #b45309; border-radius: 8px;
    font-size: 11.5px; font-weight: 600; text-align: left; width: calc(100% - 24px); flex-shrink: 0;
  }
  .envbar[hidden] { display: none; }
  .envbar svg { width: 14px; height: 14px; }
  .envbar span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .envbar em { font-style: normal; font-size: 11px; text-decoration: underline; }
  .envbar:hover { background: #fff7e6; }
  .updbar {
    display: flex; align-items: center; gap: 6px; margin: 8px 12px 0; padding: 7px 9px;
    border: 1px solid #bfd3fb; background: #f0f5ff; color: #1d4ed8; border-radius: 8px;
    font-size: 11.5px; font-weight: 600; text-align: left; width: calc(100% - 24px); flex-shrink: 0;
  }
  .updbar[hidden] { display: none; }
  .updbar svg { width: 14px; height: 14px; }
  .updbar span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .updbar em { font-style: normal; font-size: 11px; text-decoration: underline; }
  .updbar:hover { background: #e6efff; }

  .savebar {
    display: flex; align-items: center; gap: 8px; margin: 8px 12px 8px; padding: 6px 8px 6px 10px;
    border: 1px solid #d3dffb; background: #f5f8ff; border-radius: 8px;
    font-size: 11.5px; color: #1d4ed8; flex-shrink: 0;
  }
  .savebar[hidden] { display: none; }
  .savebar > span { flex: 1; min-width: 0; font-weight: 600; }
  .savebar .ab { height: 24px; }

  /* 历史搜索 */
  .hsearch { position: relative; margin: 10px 12px 0; flex-shrink: 0; }
  .hsearch svg.ic { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); width: 14px; height: 14px; color: #9ca3af; }
  .hsearch input {
    width: 100%; height: 30px; padding: 0 28px 0 29px; border: 1px solid #e5e7eb; border-radius: 8px;
    background: #f9fafb; font: inherit; font-size: 12px; color: #111827; outline: none;
  }
  .hsearch input::placeholder { color: #9ca3af; }
  .hsearch input:focus { border-color: #93b4fb; background: #fff; }
  .hsearch .clr {
    position: absolute; right: 5px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px;
    border-radius: 6px; color: #9ca3af; display: none; align-items: center; justify-content: center;
  }
  .hsearch.has .clr { display: flex; }
  .hsearch .clr:hover { background: #eef0f3; color: #4b5563; }
  .hsave {
    display: flex; align-items: center; gap: 8px; margin: 8px 12px 0; padding: 6px 8px 6px 10px;
    border: 1px solid #d3dffb; background: #f5f8ff; border-radius: 8px; font-size: 11.5px; color: #1d4ed8;
    flex-shrink: 0;
  }
  .hsave[hidden] { display: none; }
  .hsave > span { flex: 1; min-width: 0; font-weight: 600; }
  .hsave .ab { height: 24px; }
  .hgroup { display: flex; align-items: center; gap: 6px; margin: 10px 0 6px; font-size: 11px; font-weight: 700; color: #9ca3af; }
  .hgroup:first-child { margin-top: 0; }
  .hgroup::after { content: ""; flex: 1; height: 1px; background: #eef0f3; }
  .hgroup b { color: #1d4ed8; }
  .hitem .nm { font-size: 12.5px; font-weight: 650; color: #111827; word-break: break-all; line-height: 1.45; }
  .hitem .nm svg { width: 12px; height: 12px; color: #1d4ed8; vertical-align: -2px; margin-right: 3px; }
  .hitem .acts2 { display: flex; gap: 4px; margin-top: 6px; flex-wrap: wrap; }

  /* 性能：视口外的卡片跳过排版绘制 */
  .card { content-visibility: auto; contain-intrinsic-size: auto 104px; }

  /* ================= 弹层 ================= */
  .modal, .compat {
    position: fixed; inset: 0; z-index: 30; display: flex; align-items: center; justify-content: center;
    padding: 20px; background: rgba(17, 24, 39, .38); pointer-events: auto;
  }
  .modal[hidden], .compat[hidden] { display: none; }
  .mcard, .ccard {
    width: 100%; max-width: 372px; background: #fff; border-radius: 12px; overflow: hidden;
    box-shadow: 0 24px 60px rgba(17, 24, 39, .28);
  }
  .mhd { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 8px 14px; }
  .mhd b { font-size: 13.5px; font-weight: 650; }
  .mhd .ib { width: 26px; height: 26px; border-radius: 6px; color: #9ca3af; display: flex; align-items: center; justify-content: center; }
  .mhd .ib:hover { background: #f3f4f6; color: #4b5563; }
  .mbd { padding: 0 14px 2px; }
  .mlbl { display: block; font-size: 11.5px; font-weight: 600; color: #6b7280; margin-bottom: 5px; }
  .minput {
    width: 100%; height: 34px; padding: 0 10px; border: 1px solid #e5e7eb; border-radius: 8px;
    background: #f9fafb; font: inherit; font-size: 13px; color: #111827; outline: none;
  }
  .minput:focus { border-color: #93b4fb; background: #fff; }
  .mhint { margin-top: 6px; font-size: 11px; color: #9ca3af; line-height: 1.6; }
  .mhint.bad { color: #b91c1c; }
  .mft { display: flex; justify-content: flex-end; gap: 6px; padding: 10px 14px 14px; }
  .mft .btn { height: 30px; padding: 0 12px; border-radius: 8px; font-size: 12px; font-weight: 600; border: 1px solid #e5e7eb; background: #fff; color: #374151; }
  .mft .btn:hover { background: #f9fafb; }
  .mft .btn.pri { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
  .mft .btn.pri:hover { background: #163fb0; }

  /* 环境自检 */
  .clist { padding: 0 14px 6px; max-height: 46vh; overflow-y: auto; }
  .crow { display: flex; align-items: flex-start; gap: 7px; padding: 7px 0; border-top: 1px solid #f4f5f7; font-size: 12px; }
  .crow:first-child { border-top: none; }
  .crow > svg { width: 14px; height: 14px; margin-top: 1px; }
  .crow.ok > svg { color: #15803d; }
  .crow.bad > svg { color: #b91c1c; }
  .crow.warn > svg { color: #b45309; }
  .crow .cd { flex: 1; min-width: 0; }
  .crow .cd b { display: block; font-weight: 600; color: #111827; line-height: 1.4; }
  .crow .cd span { color: #6b7280; font-size: 11px; line-height: 1.55; word-break: break-word; }

  /* ================= 聚焦引导 ================= */
  .tour { position: fixed; inset: 0; z-index: 40; pointer-events: none; }
  .tour[hidden] { display: none; }
  .tour-ring {
    position: absolute; border-radius: 10px; pointer-events: none;
    border: 2px solid #fff;
    box-shadow: 0 0 0 9999px rgba(17, 24, 39, .3), 0 0 0 3px #1d4ed8;
    transition: left .2s ease, top .2s ease, width .2s ease, height .2s ease;
  }
  .tour-card {
    position: absolute; width: 272px; background: #fff; border-radius: 12px; padding: 12px 13px;
    box-shadow: 0 20px 50px rgba(17, 24, 39, .32); pointer-events: auto;
    transition: left .2s ease, top .2s ease;
  }
  .tour-card .th { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 650; }
  .tour-card .th svg { width: 14px; height: 14px; color: #1d4ed8; }
  .tour-card .tb { margin-top: 5px; font-size: 12px; color: #4b5563; line-height: 1.65; }
  .tour-card .tf { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
  .tour-card .tf .cnt2 { flex: 1; font-size: 11px; color: #9ca3af; font-variant-numeric: tabular-nums; }
  .tour-card .tf button { height: 27px; padding: 0 10px; border-radius: 7px; font-size: 11.5px; font-weight: 600; border: 1px solid #e5e7eb; background: #fff; color: #374151; }
  .tour-card .tf button:hover { background: #f9fafb; }
  .tour-card .tf button.pri { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
  .tour-card .tf button.pri:hover { background: #163fb0; }
  .tour-card .tf button.skp { border: 0; background: none; color: #9ca3af; padding: 0 4px; }
  .tour-card .tf button.skp:hover { color: #4b5563; background: none; }

  /* ================= 预览窗 ================= */
  .pv {
    position: fixed; left: 20px; top: 52px; width: 560px; height: 640px;
    min-width: 280px; min-height: 160px; max-width: calc(100vw - 8px); max-height: calc(100vh - 8px);
    pointer-events: auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 10px;
    box-shadow: 0 16px 48px rgba(17, 24, 39, .24); display: flex; flex-direction: column; overflow: hidden;
  }
  .pv[hidden] { display: none; }
  .pv.ghost { opacity: .7; }
  .pv-hd {
    display: flex; align-items: center; gap: 8px; padding: 7px 8px 7px 10px; flex-shrink: 0;
    background: #fff; border-bottom: 1px solid #eef0f3; cursor: move; touch-action: none;
  }
  .pv-hd .grip { color: #c3c9d2; }
  .pv-hd .grip svg { width: 14px; height: 14px; }
  .pv-tt { flex: 1 1 120px; min-width: 96px; }
  .pv.narrow [data-pv-locate], .pv.narrow [data-pv-ghost] { display: none; }
  .pv.xnarrow [data-pv-locate], .pv.xnarrow [data-pv-ghost], .pv.xnarrow [data-pv-prev], .pv.xnarrow [data-pv-next], .pv.xnarrow [data-pv-rl] { display: none; }
  .pv-tt b { display: block; font-size: 12.5px; font-weight: 640; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
  .pv-tt span { display: block; font-size: 11px; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
  .pv-acts { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
  .pv-acts .ib { width: 26px; height: 26px; }
  .pv-acts .ib svg { width: 15px; height: 15px; }
  .pv-acts .ib.danger:hover { background: #fef2f2; color: #b91c1c; }
  .zoomlbl { font-size: 11px; color: #6b7280; min-width: 34px; text-align: center; font-variant-numeric: tabular-nums; }
  .pv-sep { width: 1px; height: 16px; background: #eef0f3; margin: 0 2px; }
  .pv-body { flex: 1; min-height: 0; position: relative; background: #f3f4f6; }
  .pv-body iframe { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
  .pv.min .pv-body { display: none; }
  .pv.min { height: auto !important; min-height: 0 !important; }
  .pv.min .rz { display: none; }
  .pv-tag {
    position: absolute; left: 8px; bottom: 8px; z-index: 2; font-size: 11px; color: #4b5563;
    background: #fff; border: 1px solid #e5e7eb; border-radius: 5px; padding: 1px 7px;
    pointer-events: none; font-variant-numeric: tabular-nums;
  }
  /* 八向缩放 */
  .pv .rz { position: absolute; z-index: 6; }
  .pv .n  { top: 0; left: 10px; right: 10px; height: 5px; cursor: ns-resize; }
  .pv .s  { bottom: 0; left: 10px; right: 10px; height: 5px; cursor: ns-resize; }
  .pv .w  { left: 0; top: 10px; bottom: 10px; width: 5px; cursor: ew-resize; }
  .pv .e  { right: 0; top: 10px; bottom: 10px; width: 5px; cursor: ew-resize; }
  .pv .nw { left: 0; top: 0; width: 12px; height: 12px; cursor: nwse-resize; }
  .pv .ne { right: 0; top: 0; width: 12px; height: 12px; cursor: nesw-resize; }
  .pv .sw { left: 0; bottom: 0; width: 12px; height: 12px; cursor: nesw-resize; }
  .pv .se { right: 0; bottom: 0; width: 14px; height: 14px; cursor: nwse-resize; }
  .pv .se::after {
    content: ""; position: absolute; right: 3px; bottom: 3px; width: 7px; height: 7px;
    border-right: 1.5px solid #b7bec9; border-bottom: 1.5px solid #b7bec9; border-radius: 0 0 2px 0;
  }

  @media (max-width: 620px) {
    .drawer { width: 100% !important; border-radius: 0 !important; }
    .pv { left: 4px !important; top: 4px !important; width: calc(100% - 8px) !important; height: 70vh !important; }
    .ball { right: 14px; bottom: 72px; }
  }
  `;

  const HTML = `
  <div class="sq">
    <div class="ball" data-ball title="EDE 文件核对（可拖动）">
      ${icon('file')}
      <span class="badge" data-badge hidden>0</span>
      <span class="dot" data-dot></span>
    </div>

    <div class="drawer" data-drawer>
      <div class="rz rz-nw" data-rz="nw"></div>
      <div class="rz rz-n" data-rz="n"></div>
      <div class="rz rz-ne" data-rz="ne"></div>
      <div class="rz rz-e" data-rz="e"></div>
      <div class="rz rz-w" data-rz="w"></div>
      <div class="rz rz-se" data-rz="se"></div>
      <div class="rz rz-s" data-rz="s"></div>
      <div class="rz rz-sw" data-rz="sw"></div>

      <div class="hd" data-hd>
        <div class="brand">${icon('file')}</div>
        <div class="ttl">
          <b>EDE 文件核对</b>
          <div class="st"><i data-dot2></i><span data-status>正在检测报表…</span></div>
        </div>
        <button class="ib" data-recheck title="重新检测报表">${icon('refresh')}</button>
        <button class="ib" data-collapse title="收起为悬浮球">${icon('close')}</button>
      </div>

      <div class="tabs">
        <button class="tab on" data-tab="q">查询<em data-n-q>0</em></button>
        <button class="tab" data-tab="h">历史<em data-n-h>0</em></button>
      </div>

      <div class="pane" data-pane="q">
        <button class="updbar" data-upd hidden>${icon('download')}<span data-updmsg></span><em>更新</em></button>
        <button class="envbar" data-env hidden>${icon('warn')}<span data-envmsg></span><em>检测</em></button>
        <div class="savebar" data-savebar hidden>
          <span data-savemsg>本次结果未保存到历史</span>
          <button class="ab pri" data-save-open>${icon('bookmark')}命名保存</button>
        </div>
        <div class="composer">
          <textarea data-input spellcheck="false" placeholder="粘贴 Excel 的物料编码（整列/整表都行，自动去重）"></textarea>
          <div class="row">
            <button class="btn pri" data-run>${icon('play')}开始查询</button>
            <button class="btn" data-stop title="停止当前批次">${icon('stop')}停止</button>
            <button class="btn" data-clear title="清空输入与结果">${icon('trash')}</button>
          </div>
          <div class="hint">单条也走这里 · Ctrl+Enter 提交 · 命中多条不自动打开，需人工确认</div>
        </div>

        <div class="stats">
          <div class="st ok"><b data-c-ok>0</b><span>可打开</span></div>
          <div class="st multi"><b data-c-multi>0</b><span>待确认</span></div>
          <div class="st none"><b data-c-none>0</b><span>未找到</span></div>
          <div class="st nofile"><b data-c-nofile>0</b><span>无文件</span></div>
        </div>

        <div class="filter" data-filterwrap>
          ${icon('search', 'ic')}
          <input data-filter spellcheck="false" placeholder="筛选编码 / 文件名 / EDE编号">
          <button class="clr" data-filter-clear title="清除筛选">${icon('close')}</button>
        </div>

        <div class="list" data-list></div>
      </div>

      <div class="pane" data-pane="h" hidden>
        <div class="hsearch" data-hwrap>
          ${icon('search', 'ic')}
          <input data-hfilter spellcheck="false" placeholder="搜索历史：编码 / 文件名 / 备注名">
          <button class="clr" data-hfilter-clear title="清除搜索">${icon('close')}</button>
        </div>
        <div class="hsave" data-hsave hidden>
          <span data-hsavemsg>当前这批还没有命名保存</span>
          <button class="ab pri" data-hsave-open>${icon('bookmark')}命名保存</button>
        </div>
        <div class="hist" data-hist></div>
      </div>

      <div class="foot">
        <div class="bar">
          <div class="prog" data-progress>就绪</div>
          <button class="ib" data-tour-btn title="使用引导（第一次用点这里）">${icon('compass')}</button>
          <button class="ib" data-logtoggle title="展开/收起日志">${icon('layers')}</button>
        </div>
        <div class="log" data-log hidden></div>
      </div>
    </div>

    <div class="pv" data-pv hidden>
      <div class="rz n" data-pvrz="n"></div>
      <div class="rz s" data-pvrz="s"></div>
      <div class="rz w" data-pvrz="w"></div>
      <div class="rz e" data-pvrz="e"></div>
      <div class="rz nw" data-pvrz="nw"></div>
      <div class="rz ne" data-pvrz="ne"></div>
      <div class="rz sw" data-pvrz="sw"></div>
      <div class="rz se" data-pvrz="se"></div>

      <div class="pv-hd" data-pv-hd>
        <span class="grip">${icon('grip')}</span>
        <div class="pv-tt">
          <b data-pv-title>EDE 文件预览</b>
          <span data-pv-sub></span>
        </div>
        <div class="pv-acts">
          <button class="ib" data-pv-locate title="在报表中定位该行">${icon('target')}</button>
          <button class="ib" data-pv-prev title="上一个文件">${icon('prev')}</button>
          <button class="ib" data-pv-next title="下一个文件">${icon('next')}</button>
          <span class="pv-sep"></span>
          <button class="ib" data-pv-zo title="缩小">${icon('zoomOut')}</button>
          <span class="zoomlbl" data-pv-zoom>-</span>
          <button class="ib" data-pv-zi title="放大">${icon('zoomIn')}</button>
          <button class="ib on" data-pv-hand title="抓手工具（拖动平移）">${icon('hand')}</button>
          <span class="pv-sep"></span>
          <button class="ib" data-pv-rl title="逆时针旋转 90°">${icon('rotateCcw')}</button>
          <button class="ib" data-pv-rr title="顺时针旋转 90°">${icon('rotateCw')}</button>
          <span class="pv-sep"></span>
          <button class="ib" data-pv-ghost title="半透明，和网页叠着对照">${icon('contrast')}</button>
          <button class="ib" data-pv-min title="最小化">${icon('minus')}</button>
          <button class="ib danger" data-pv-close title="关闭">${icon('close')}</button>
        </div>
      </div>
      <div class="pv-body">
        <iframe data-pv-frame title="EDE 文件预览"></iframe>
        <div class="pv-tag" data-pv-tag></div>
      </div>
    </div>

    <div class="modal" data-modal hidden>
      <div class="mcard">
        <div class="mhd"><b data-modal-title>保存到历史</b>
          <button class="ib" data-modal-x title="取消">${icon('close')}</button></div>
        <div class="mbd">
          <label class="mlbl">给这次查询起个名字</label>
          <input class="minput" data-modal-input spellcheck="false" maxlength="48" placeholder="例如：25年Q4 电源板 BOM 核对">
          <div class="mhint" data-modal-hint></div>
        </div>
        <div class="mft">
          <button class="btn" data-modal-cancel>取消</button>
          <button class="btn pri" data-modal-ok>保存</button>
        </div>
      </div>
    </div>

    <div class="compat" data-compat hidden>
      <div class="ccard">
        <div class="mhd"><b>环境自检</b>
          <button class="ib" data-compat-x title="关闭">${icon('close')}</button></div>
        <div class="clist" data-compat-list></div>
        <div class="mft">
          <button class="btn" data-compat-again>${icon('refresh')}重新检测</button>
          <button class="btn pri" data-compat-ok>知道了</button>
        </div>
      </div>
    </div>

    <div class="tour" data-tour hidden>
      <div class="tour-ring" data-tour-ring></div>
      <div class="tour-card" data-tour-card>
        <div class="th">${icon('compass')}<span data-tour-title></span></div>
        <div class="tb" data-tour-body></div>
        <div class="tf">
          <span class="cnt2" data-tour-cnt></span>
          <button class="skp" data-tour-skip>跳过</button>
          <button data-tour-prev>上一步</button>
          <button class="pri" data-tour-next>下一步</button>
        </div>
      </div>
    </div>
  </div>
  `;

  const styleEl = document.createElement('style');
  styleEl.textContent = CSS;
  const rootEl = document.createElement('div');
  rootEl.className = 'sq';
  rootEl.innerHTML = HTML;
  shadow.appendChild(styleEl);
  shadow.appendChild(rootEl);

  const $ = (s) => shadow.querySelector(s);
  const $$ = (s) => Array.from(shadow.querySelectorAll(s));
  const ballEl = $('[data-ball]'), badgeEl = $('[data-badge]'), dotEl = $('[data-dot]'), dot2El = $('[data-dot2]');
  const drawerEl = $('[data-drawer]'), hdEl = $('[data-hd]'), statusEl = $('[data-status]');
  const inputEl = $('[data-input]'), runBtn = $('[data-run]'), stopBtn = $('[data-stop]'), clearBtn = $('[data-clear]');
  const listEl = $('[data-list]'), histEl = $('[data-hist]');
  const progressEl = $('[data-progress]'), logEl = $('[data-log]'), logBtn = $('[data-logtoggle]');
  const filterWrap = $('[data-filterwrap]'), filterEl = $('[data-filter]'), filterClear = $('[data-filter-clear]');
  const envBar = $('[data-env]'), envMsg = $('[data-envmsg]');
  const saveBar = $('[data-savebar]'), saveMsg = $('[data-savemsg]');
  const hWrap = $('[data-hwrap]'), hFilterEl = $('[data-hfilter]'), hFilterClear = $('[data-hfilter-clear]');
  const hSave = $('[data-hsave]'), hSaveMsg = $('[data-hsavemsg]');
  const modalEl = $('[data-modal]'), modalTitle = $('[data-modal-title]'), modalInput = $('[data-modal-input]'), modalHint = $('[data-modal-hint]');
  const compatEl = $('[data-compat]'), compatList = $('[data-compat-list]');
  const tourEl = $('[data-tour]'), tourRing = $('[data-tour-ring]'), tourCard = $('[data-tour-card]');
  const cOk = $('[data-c-ok]'), cMulti = $('[data-c-multi]'), cNone = $('[data-c-none]'), cNofile = $('[data-c-nofile]');
  const nQ = $('[data-n-q]'), nH = $('[data-n-h]');
  const pvEl = $('[data-pv]'), pvHd = $('[data-pv-hd]'), pvFrame = $('[data-pv-frame]');
  const pvTitle = $('[data-pv-title]'), pvSub = $('[data-pv-sub]'), pvTag = $('[data-pv-tag]'), pvZoom = $('[data-pv-zoom]');

  document.documentElement.appendChild(host);
  // ---------- 6. 日志 / 状态 ----------
  function log(msg, color) {
    const t = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const stamp = p2(t.getHours()) + ':' + p2(t.getMinutes()) + ':' + p2(t.getSeconds());
    const line = document.createElement('div');
    line.className = 'ln';
    line.innerHTML = '<i>' + stamp + '</i><span></span>';
    line.querySelector('span').textContent = msg;
    if (color) line.querySelector('span').style.color = color;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
    while (logEl.childNodes.length > 150) logEl.removeChild(logEl.firstChild);
  }

  function refreshStatus() {
    const ok = ensureFrame();
    dotEl.className = 'dot' + (ok ? '' : ' off') + (busyFlag ? ' busy' : '');
    dot2El.className = ok ? '' : 'off';
    if (ok) {
      const who = String(fwin.g_USERID || '');
      statusEl.textContent = '已连接报表' + (who ? ' · ' + who : '');
    } else {
      statusEl.textContent = '未连上报表页';
    }
    return ok;
  }

  // ---------- 7. 查询 ----------
  async function queryOne(code) {
    if (!ensureFrame()) return { code, total: 0, error: 'no_frame', rows: [], openables: [], picked: null };
    resetAllFilters();
    setFieldVerified('i.itemcode', code);
    let sw = await searchAndWait(code);
    // 兜底：输入框被回退成别的值 → 重写再查一次
    const icEl = fdoc.querySelector('input[name="i.itemcode"]');
    if (icEl && String(icEl.value).trim() !== String(code).trim()) {
      setFieldVerified('i.itemcode', code);
      sw = await searchAndWait(code);
    }
    const rows = sw.rows;
    const total = sw.total == null ? rows.length : sw.total;
    const picked = rows.length ? pickRow(rows, code) : null;

    const grabbed = {};
    fdoc.querySelectorAll('.ag-center-cols-container .ag-row').forEach(rr => {
      const icCell = rr.querySelector('[col-id="itemcode"]');
      const edCell = rr.querySelector('[col-id="ededocid"]');
      if (!icCell || !edCell) return;
      const ic = icCell.textContent.replace(/\s+/g, ' ').trim();
      const a2 = edCell.querySelector('.cpcdoc') || edCell.querySelector('a');
      if (!ic || !a2) return;
      const fc = a2.getAttribute('filecode');
      const fn = a2.getAttribute('cpctext') || a2.textContent.trim();
      if (fc) grabbed[ic] = { filecode: fc, file: fn };
    });

    const openables = [];
    rows.forEach(r => {
      const ic = String(r.itemcode || '').trim();
      if (!ic || !hasFile(r)) return;
      const g = grabbed[ic] || null;
      openables.push({
        itemcode: ic,
        edecode: String(r.edecode || '').trim(),
        itemdesc: String(r.itemdesc || '').trim(),
        updatetime: String(r.updatetime || '').trim(),
        file: g ? g.file : null,
        filecode: g ? g.filecode : null,
        url: g && g.filecode ? buildViewUrl(g.filecode, g.file) : null
      });
    });

    return { code, total, rows, picked, openables, stale: !!sw.stale, error: null };
  }

  // ---------- 8. 结果 / 队列 ----------
  let results = [];
  let queue = [];
  let filterText = '';
  let busyFlag = false;

  // 队列增量维护：批量时每来一条只处理这一条的 openables，避免整批重扫
  let queueSeen = null;

  function rebuildQueue(resetAll) {
    if (resetAll === true || !queueSeen) { queue = []; queueSeen = new Set(); }
    if (resetAll === true) { for (let k = 0; k < results.length; k++) results[k]._queued = false; }
    for (let k = 0; k < results.length; k++) {
      const r = results[k];
      if (r._queued) continue;
      r._queued = true;
      const list = r.openables || [];
      for (let j = 0; j < list.length; j++) {
        const o = list[j];
        if (!o.url) continue;
        const key = (o.itemcode || '') + '|' + (o.file || '');
        if (queueSeen.has(key)) continue;
        queueSeen.add(key);
        queue.push(o);
      }
    }
    queueIdx = null;   // 队列变了，位置缓存作废
    const n = queue.length;
    if (badgeEl.hidden === (n === 0)) badgeEl.hidden = n === 0;
    const t = String(n);
    if (badgeEl.textContent !== t) badgeEl.textContent = t;
  }

  function invalidateQueue() {
    rebuildQueue(true);
  }

  let queueIdx = null;
  function queueIndexFor(o) {
    if (!o || !o.url) return -1;
    if (!queueIdx || queueIdx.size !== queue.length) {
      queueIdx = new Map();
      for (let k = 0; k < queue.length; k++) queueIdx.set(queue[k].url, k);
    }
    const hit = queueIdx.get(o.url);
    if (hit != null) return hit;
    // 缓存与队列不同步时，退化为线性查找
    for (let k = 0; k < queue.length; k++) if (queue[k].url === o.url) return k;
    return -1;
  }

  function matched(r) {
    if (!filterText) return true;
    const t = filterText.toLowerCase();
    const parts = [r.code, r.itemcode, r.statusText, r.remark, r.itemdesc];
    (r.openables || []).forEach(o => { parts.push(o.file, o.edecode, o.itemdesc, o.itemcode); });
    return parts.some(x => String(x || '').toLowerCase().indexOf(t) >= 0);
  }

  const tagIcon = (st) => st === 'ok' ? 'check' : (st === 'multi' ? 'warn' : (st === 'none' ? 'alert' : (st === 'stale' ? 'refresh' : 'info')));

  function actionsHtml(r) {
    const hasOpen = (r.openables || []).some(o => o.url);
    if (r.status === 'ok' && hasOpen) {
      return '<button class="ab pri" data-act="preview" data-k="0">' + icon('eye') + '预览</button>' +
        '<a class="ab" href="' + r.openables[0].url + '" target="_blank" rel="noopener">' + icon('external') + '新标签</a>' +
        '<button class="ab" data-act="rc">' + icon('pointer') + '右键</button>' +
        '<button class="ab" data-act="locate">' + icon('target') + '定位</button>';
    }
    if (r.status === 'multi') {
      return '<button class="ab warn" data-act="expand">' + icon('layers') + (r.expanded ? '收起' : '展开 ' + r.total + ' 条') + '</button>' +
        '<button class="ab" data-act="locate">' + icon('target') + '定位</button>';
    }
    if (r.status === 'nofile' || r.status === 'fail') {
      return '<button class="ab" data-act="locate">' + icon('target') + '定位</button>';
    }
    return '';
  }

  // 渲染调度：同一帧内多次请求只跑一次（批量时每查一条都会触发）
  let renderQueued = false;
  function scheduleRenderList() {
    if (renderQueued) return;
    renderQueued = true;
    const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame : (cb) => setTimeout(cb, 16);
    raf(() => { renderQueued = false; renderList(); });
  }

  // 单遍统计 + 徽标更新
  function updateStats() {
    let okN = 0, multiN = 0, noneN = 0, nofileN = 0;
    for (let k = 0; k < results.length; k++) {
      const st = results[k].status;
      if (st === 'ok') okN++;
      else if (st === 'multi') multiN++;
      else if (st === 'none') noneN++;
      else nofileN++;
    }
    cOk.textContent = String(okN);
    cMulti.textContent = String(multiN);
    cNone.textContent = String(noneN);
    cNofile.textContent = String(nofileN);
    nQ.textContent = String(results.length);
    return { okN, multiN, noneN, nofileN };
  }

  function cardHtml(r, i) {
    const st = r.status === 'err' ? 'err' : r.status;
    const first = (r.openables || [])[0];
    let sub1 = '';
    if (r.status === 'ok' && first) {
      sub1 = '<span class="fn">' + (first.file || '—') + '</span>' +
        (first.edecode ? '<span class="sep">·</span>EDE ' + first.edecode : '');
    } else if (r.status === 'multi') {
      sub1 = '共 <b>' + r.total + '</b> 条记录<span class="sep">·</span>需人工确认，不自动打开';
    } else if (r.status === 'none') {
      sub1 = '没有查到任何记录';
    } else {
      sub1 = r.remark || 'EDE 文件栏为空';
    }

    let sub = '';
    if (r.expanded && (r.openables || []).length) {
      sub = '<div class="sub">' + r.openables.map((o, k) =>
        '<div class="sub-row" data-subk="' + k + '">' +
        '<div class="ic2"><b>' + o.itemcode + '</b>' +
        (o.edecode ? '<span>EDE ' + o.edecode + ' · ' + (o.file || '') + '</span>' : '<span>' + (o.file || '') + '</span>') +
        (o.itemdesc ? '<span class="dsc" title="' + esc(o.itemdesc) + '">' + esc(o.itemdesc) + '</span>' : '') +
        '</div>' +
        '<button class="ab pri" data-act="preview" data-k="' + k + '">' + icon('eye') + '看</button>' +
        '<a class="ab" href="' + (o.url || '#') + '" target="_blank" rel="noopener">' + icon('external') + '</a>' +
        '</div>'
      ).join('') + '</div>';
    }

    const acts = actionsHtml(r);
    const desc = String(r.itemdesc || '').trim();
    const descHtml = desc
      ? '<div class="desc" title="' + esc(desc) + '"><span class="lbl">物料描述</span>' + esc(desc) + '</div>'
      : '';
    return '<div class="card" data-card data-i="' + i + '">' +
      '<div class="top">' +
      '<span class="idx">' + (i + 1) + '</span>' +
      '<div class="mid">' +
      '<div class="code">' + (r.itemcode || r.code) + '</div>' +
      descHtml +
      '<div class="sub1">' + sub1 + '</div>' +
      '</div>' +
      '<span class="tag ' + st + '">' + icon(tagIcon(st)) + (r.statusText || '') + '</span>' +
      '</div>' +
      (acts ? '<div class="acts">' + acts + '</div>' : '') +
      sub +
      '</div>';
  }

  let lastRenderedCount = -1;

  function renderList() {
    updateStats();

    if (!results.length) {
      lastRenderedCount = 0;
      listEl.innerHTML = '<div class="empty">' + icon('empty') +
        '<b>还没有查询结果</b><span>把 Excel 里的物料编码粘到上面，<br>点「开始查询」逐个核对</span></div>';
      return;
    }
    if (filterText) {
      const shown = results.filter(matched);
      if (!shown.length) {
        listEl.innerHTML = '<div class="empty">' + icon('search') +
          '<b>没有匹配「' + filterText.replace(/</g, '&lt;') + '」的记录</b><span>换个关键字，或点右侧的清除按钮</span></div>';
        return;
      }
      listEl.innerHTML = shown.map(r => cardHtml(r, results.indexOf(r))).join('');
      lastRenderedCount = results.length;
      markSelectedCard();
      return;
    }

    // 无筛选：整表重建
    let out = '';
    for (let i = 0; i < results.length; i++) out += cardHtml(results[i], i);
    listEl.innerHTML = out;
    lastRenderedCount = results.length;
    markSelectedCard();
  }

  // 批量过程中的快路径：只追加新卡片，不重建整个列表
  function appendCard() {
    const i = results.length - 1;
    if (i < 0) return;
    if (filterText || lastRenderedCount !== i || !listEl.querySelector('[data-card]')) { scheduleRenderList(); return; }
    const r = results[i];
    if (!matched(r)) { updateStats(); return; }
    listEl.insertAdjacentHTML('beforeend', cardHtml(r, i));
    lastRenderedCount = results.length;
    updateStats();
  }

  // ---------- 9. 历史记录（手动命名保存 + 搜索） ----------
  const HKEY = 'ede_v5_history_v1';
  const HKEY_OLD = 'ede_v4_history_v1';
  let history = [];
  let draft = null;          // 未保存的本次结果
  let hFilterText = '';
  let hDirty = true;

  function normEntry(h) {
    return {
      ts: Number(h.ts) || Date.now(),
      name: String(h.name || ''),
      codes: Array.isArray(h.codes) ? h.codes : [],
      stat: h.stat || {},
      files: Number(h.files) || 0,
      saved: h.saved === true
    };
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HKEY);
      const arr = raw ? JSON.parse(raw) : [];
      history = Array.isArray(arr) ? arr.map(normEntry) : [];

      // 从 v4 迁移：v5 键不存在或为空、且旧键有数据时才迁（避免旧键被反复回填）
      if (!history.length) {
        const rawOld = localStorage.getItem(HKEY_OLD);
        if (rawOld) {
          const oldArr = JSON.parse(rawOld);
          if (Array.isArray(oldArr) && oldArr.length) {
            history = oldArr.map(normEntry);
            localStorage.setItem(HKEY, JSON.stringify(history.slice(0, 60)));
            localStorage.removeItem(HKEY_OLD);   // 迁移完成，旧键作废
          }
        }
      }
    } catch (e) { history = []; }
  }

  function saveHistory() {
    try {
      // 超限时优先保留已命名的组
      if (history.length > 60) {
        const kept = history.filter(h => h.saved).concat(history.filter(h => !h.saved));
        history = kept.slice(0, 60);
      }
      localStorage.setItem(HKEY, JSON.stringify(history.slice(0, 60)));
      localStorage.removeItem(HKEY_OLD);   // 迁移已完成，旧键作废，防止清空后被回填
    } catch (e) { /* ignore */ }
  }

  function pushHistory(entry) {
    const e = normEntry(entry);
    history.unshift(e);
    saveHistory();
    hDirty = true;
    if (historyPaneVisible()) renderHistory();
    return e;
  }

  function historyPaneVisible() {
    const p = shadow.querySelector('[data-pane="h"]');
    return !!(p && !p.hidden);
  }

  function fmtTime(ts) {
    const d = new Date(ts);
    const p2 = (n) => String(n).padStart(2, '0');
    const today = new Date();
    const sameDay = d.toDateString() === today.toDateString();
    return (sameDay ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }

  // 历史条目参与搜索的文本（按条目缓存，条目是对象身份，重命名时清空缓存）
  const histTextCache = new WeakMap();
  function histText(h) {
    const hit = histTextCache.get(h);
    if (hit) return hit;
    const parts = [h.name, String(h.ts), (h.codes || []).join(' ')];
    const st = h.stat || {};
    if (st.ok) parts.push('可打开 ' + st.ok);
    if (st.multi) parts.push('待确认 ' + st.multi);
    if (st.none) parts.push('未找到 ' + st.none);
    if (st.nofile) parts.push('无文件 ' + st.nofile);
    const t = parts.join(' ').toLowerCase();
    histTextCache.set(h, t);
    return t;
  }

  function histHit(h, needle) {
    if (!hFilterText) return true;
    return histText(h).indexOf(needle === undefined ? hFilterText.toLowerCase() : needle) >= 0;
  }

  function histCard(h) {
    const k = history.indexOf(h);
    const c = h.codes || [];
    const head = c.slice(0, 4).join('、') + (c.length > 4 ? ' 等 ' + c.length + ' 个' : '');
    const stat = h.stat || {};
    const named = !!(h.name || '').trim();
    return '<div class="hitem" data-hist-i="' + k + '">' +
      (named ? '<div class="nm">' + icon('bookmark') + esc(h.name) + '</div>' : '') +
      '<div class="r1"><span class="when">' + (named ? '' : fmtTime(h.ts)) + '</span>' +
      (named ? '<span class="cnt" style="margin-left:auto">' + fmtTime(h.ts) + '</span>' : '') +
      '<span class="cnt">' + c.length + ' 个编码</span>' +
      (named ? '' : '<span style="flex:1"></span>') +
      '</div>' +
      '<div class="r2">' + esc(head) + '</div>' +
      '<div class="r3">' +
      (stat.ok ? '<span class="mini ok">可打开 ' + stat.ok + '</span>' : '') +
      (stat.multi ? '<span class="mini multi">待确认 ' + stat.multi + '</span>' : '') +
      (stat.none ? '<span class="mini none">未找到 ' + stat.none + '</span>' : '') +
      (stat.nofile ? '<span class="mini">无文件 ' + stat.nofile + '</span>' : '') +
      '</div>' +
      '<div class="acts2">' +
      '<button class="ab pri" data-hist-rerun="' + k + '">' + icon('refresh') + '再查</button>' +
      '<button class="ab" data-hist-rename="' + k + '">' + icon('pencil') + (named ? '改名' : '命名') + '</button>' +
      '<button class="ab" data-hist-del="' + k + '">' + icon('trash') + '</button>' +
      '</div></div>';
  }

  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  }

  function renderHistory() {
    hDirty = false;
    nH.textContent = String(history.length);
    hSave.hidden = !draft;
    if (draft) {
      hSaveMsg.textContent = '当前这批 ' + draft.codes.length + ' 个编码还没命名保存';
    }
    hWrap.classList.toggle('has', !!hFilterText);

    if (!history.length) {
      histEl.innerHTML = '<div class="empty">' + icon('clock') +
        '<b>还没有历史记录</b><span>查询完成后点「命名保存」，<br>把这一批存成一组，方便回头再核对</span></div>';
      return;
    }

    const groups = [];
    if (hFilterText) {
      const needle = hFilterText.toLowerCase();
      const hit = [], rest = [];
      for (let i = 0; i < history.length; i++) {
        (histHit(history[i], needle) ? hit : rest).push(history[i]);
      }
      groups.push({ t: '搜索结果 <b>' + hit.length + '</b>', items: hit, empty: '没有匹配「' + esc(hFilterText) + '」的历史' });
      if (rest.length) groups.push({ t: '其他历史 <b>' + rest.length + '</b>', items: rest });
    } else {
      const named = history.filter(h => (h.name || '').trim());
      const plain = history.filter(h => !(h.name || '').trim());
      if (named.length) groups.push({ t: '已命名保存 <b>' + named.length + '</b>', items: named });
      if (plain.length) groups.push({ t: '未命名记录 <b>' + plain.length + '</b>', items: plain });
    }

    histEl.innerHTML =
      '<div class="hist-hd"><span>共 ' + history.length + ' 组（存在本机浏览器）</span>' +
      '<button class="ab" data-hist-clear>' + icon('trash') + '清空</button></div>' +
      groups.map(g => {
        if (!g.items.length) return '<div class="hgroup">' + g.t + '</div><div class="empty" style="padding:20px 8px"><span>' + g.empty + '</span></div>';
        return '<div class="hgroup">' + g.t + '</div>' + g.items.map(histCard).join('');
      }).join('');
  }

  // ---------- 9b. 命名保存弹框 ----------
  let modalCb = null;
  function openModal(opt) {
    const o = opt || {};
    modalTitle.textContent = o.title || '保存到历史';
    modalInput.value = o.value || '';
    modalInput.placeholder = o.placeholder || '给这次查询起个名字';
    modalHint.className = 'mhint';
    modalHint.textContent = o.hint || '命名后会存成一组，可随时再查';
    $('[data-modal-ok]').textContent = o.okText || '保存';
    modalCb = typeof o.onOk === 'function' ? o.onOk : null;
    modalEl.hidden = false;
    setTimeout(() => { try { modalInput.focus(); modalInput.select(); } catch (e) { /* ignore */ } }, 30);
  }
  function closeModal() { modalEl.hidden = true; modalCb = null; }

  function suggestName(d) {
    if (!d) return '';
    const c = d.codes || [];
    const d0 = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const stamp = (d0.getMonth() + 1) + '/' + d0.getDate() + ' ' + p2(d0.getHours()) + ':' + p2(d0.getMinutes());
    return stamp + ' · ' + c.length + ' 个编码' + (c.length ? '（' + c[0] + (c.length > 1 ? '…' : '') + '）' : '');
  }

  function askSaveDraft() {
    if (!draft) { log('还没有可保存的查询结果，先跑一批', '#b45309'); return; }
    const d = draft;
    openModal({
      title: '命名保存这次查询',
      value: d.name || suggestName(d),
      hint: d.codes.length + ' 个编码 · 可打开 ' + (d.stat.ok || 0) + ' / 待确认 ' + (d.stat.multi || 0) +
        ' / 未找到 ' + (d.stat.none || 0) + ' / 无文件 ' + (d.stat.nofile || 0),
      okText: '保存到历史',
      onOk: (name) => {
        const t = (name || '').trim();
        if (!t) { modalHint.className = 'mhint bad'; modalHint.textContent = '名字不能为空'; return false; }
        if (history.some(h => (h.name || '') === t)) {
          modalHint.className = 'mhint bad';
          modalHint.textContent = '已经有一组叫这个名字了，换一个';
          return false;
        }
        d.name = t;
        pushHistory({ ts: d.ts, name: t, codes: d.codes, stat: d.stat, files: d.files, saved: true });
        draft = null;
        saveBar.hidden = true;
        hSave.hidden = true;
        renderHistory();
        log('已保存到历史：' + t + '（' + d.codes.length + ' 个编码）', '#15803d');
        return true;
      }
    });
  }

  function askRename(h) {
    if (!h) return;
    const k = history.indexOf(h);
    openModal({
      title: '给这组历史命名',
      value: h.name || suggestName(h),
      hint: h.codes.length + ' 个编码 · ' + fmtTime(h.ts),
      okText: '保存名字',
      onOk: (name) => {
        const t = (name || '').trim();
        if (!t) { modalHint.className = 'mhint bad'; modalHint.textContent = '名字不能为空'; return false; }
        history[k].name = t;
        history[k].saved = true;
        histTextCache.delete(history[k]);
        saveHistory();
        renderHistory();
        log('已命名：' + t, '#15803d');
        return true;
      }
    });
  }

  // ---------- 9c. 环境自检（安装前确认浏览器是否支持） ----------
  const FEAT = [
    {
      k: '内核', test: () => {
        const ua = navigator.userAgent;
        const m = ua.match(/(Edg|Chrome|Firefox|Safari)\/([\d.]+)/);
        if (!m) return { s: 'warn', d: '未识别内核，可能是国产浏览器兼容模式', b: '请用 Chrome / Edge 极速模式' };
        const chrome = /Chrome\//.test(ua) && !/Firefox/.test(ua);
        const major = parseInt((ua.match(/Chrome\/(\d+)/) || [0, 0])[1], 10);
        if (m[1] === 'Firefox') return { s: 'warn', d: 'Firefox ' + m[2], b: '能跑，但 PDF 预览体验以 Chrome/Edge 最佳' };
        if (chrome && major && major < 90) return { s: 'warn', d: 'Chrome ' + major, b: '版本偏旧，建议升级到 100+' };
        return { s: 'ok', d: m[1] + ' ' + m[2], b: '内核支持（' + (chrome ? 'Chromium' : m[1]) + '）' };
      }
    },
    { k: 'Shadow DOM 隔离', test: () => ({ s: (typeof Element !== 'undefined' && Element.prototype.attachShadow) ? 'ok' : 'bad', d: 'attachShadow', b: '面板用影子 DOM，不会污染 PLM 页面样式' }) },
    {
      k: '本机存储', test: () => {
        try { localStorage.setItem('__ede_t', '1'); localStorage.removeItem('__ede_t'); return { s: 'ok', d: 'localStorage 可写', b: '历史记录与引导状态存在本机' }; }
        catch (e) { return { s: 'bad', d: '被禁用或已满', b: '历史记录无法保存，请允许本页面存储数据' }; }
      }
    },
    { k: '观察器 / 逐帧调度', test: () => ({ s: (typeof ResizeObserver !== 'undefined') ? 'ok' : 'warn', d: 'ResizeObserver + rAF', b: '预览窗自适应与批量渲染性能依赖它' } ) },
    { k: '异步 / 可选链', test: () => { try { eval('(async()=>{const o={};o?.a;})().catch(()=>{})'); return { s: 'ok', d: 'ES2017+', b: '脚本语法可被当前内核解析' }; } catch (e) { return { s: 'bad', d: '不支持', b: '浏览器过旧，请升级 Chrome / Edge' }; } } },
    {
      k: '报表页连接', test: () => {
        const ok = ensureFrame();
        if (!ok) return { s: 'bad', d: '未找到 sht_186 报表框架', b: '请先进入「产品数据 → EDE文件查询报表」再检测' };
        const who = String(fwin.g_USERID || '');
        return { s: 'ok', d: '已连接' + (who ? ' · ' + who : ''), b: '同源可访问，可以读写筛选与表格' };
      }
    },
    {
      k: '报表控件', test: () => {
        if (!fdoc) return { s: 'bad', d: '未连接', b: '先连上报表' };
        const inp = fdoc.querySelector('input[name="i.itemcode"]');
        const btn = fdoc.getElementById('btn-search');
        if (!inp || !btn) return { s: 'bad', d: '缺少物料编码输入框或搜索按钮', b: '报表结构可能变了，需要更新脚本选择器' };
        return { s: 'ok', d: '输入框 + 搜索按钮就位', b: '按「*物料编码」搜索可用' };
      }
    },
    {
      k: '表格读取', test: () => {
        if (!fwin) return { s: 'bad', d: '未连接', b: '先连上报表' };
        const api = fwin.ShtQueryOptions && fwin.ShtQueryOptions.api;
        if (!api) return { s: 'warn', d: '拿不到 ag-Grid API', b: '会用 DOM 兜底读取，个别情况下行数可能不准' };
        return { s: 'ok', d: 'ShtQueryOptions.api 可用', b: '逐行读取列：物料编码 / EDE文件 / EDE编号' };
      }
    },
    {
      k: '文件预览', test: () => {
        if (!fwin) return { s: 'warn', d: '未连接', b: '预览需在报表页内使用' };
        if (!fwin.g_loginguid) return { s: 'warn', d: '缺少 loginguid', b: '预览链接需要它，取不到时只能开新标签' };
        return { s: 'ok', d: 'loginguid 正常', b: '面板内预览走 viewPDF.jsp（同源）' };
      }
    },
    {
      k: '新标签权限', test: () => ({
        s: 'warn', d: '一次点击只放行 1 个标签',
        b: '批量无法自动全开，所以用面板内预览逐个核对；需要打印/另存时再点「新标签」'
      })
    }
  ];

  function runCompat(showAlways) {
    const rows = FEAT.map(f => {
      let r;
      try { r = f.test(); } catch (e) { r = { s: 'bad', d: String((e && e.message) || e).slice(0, 60), b: '检测时抛错' }; }
      return { name: f.k, s: r.s || 'warn', d: r.d || '', b: r.b || '' };
    });
    const bad = rows.filter(r => r.s === 'bad');
    const warn = rows.filter(r => r.s === 'warn');
    compatList.innerHTML = rows.map(r => {
      const ic = r.s === 'ok' ? 'check' : (r.s === 'bad' ? 'alert' : 'warn');
      return '<div class="crow ' + r.s + '">' + icon(ic) +
        '<div class="cd"><b>' + esc(r.name) + (r.d ? ' · ' + esc(r.d) : '') + '</b><span>' + esc(r.b) + '</span></div></div>';
    }).join('');
    // 顶部提示条：只在有未通过项时常驻，提示项静默（点底部引导旁的入口可随时全量查看）
    envMsg.textContent = bad.length ? ('环境自检未通过：' + bad.map(r => r.name).join('、')) : '';
    envBar.hidden = !bad.length;
    if (showAlways) compatEl.hidden = false;
    return { bad: bad.length, warn: warn.length, rows };
  }

  // ---------- 9d. 首次使用聚焦引导 ----------
  const TKEY = 'ede_v5_tour_done_v1';
  const TOUR = [
    { sel: '[data-input]', pane: 'q', t: '把编码贴进来', b: '从 Excel 复制整列或整表都行，脚本会自动拆出物料编码、去重。单条查询也走这里。' },
    { sel: '[data-run]', pane: 'q', t: '开始查询', b: '逐条按「*物料编码」搜索。命中多条（共有记录 > 1）会标成「待确认」，不会自动打开，留给人工判断。' },
    { sel: '[data-list]', pane: 'q', t: '结果与预览', b: '点「预览」在面板内看 EDE 文件：滚轮缩放、左键手形拖动、任意边角拉伸，还能半透明叠在网页上对照。' },
    { sel: '[data-filterwrap]', pane: 'q', t: '筛选结果', b: '结果多的时候按编码、文件名或 EDE 编号即时过滤，只影响显示，不影响队列。' },
    { sel: '[data-tab="h"]', pane: 'q', t: '历史要手动存', b: '每次查完点「命名保存」，起个名字才进历史。历史里也能搜索，命中的组会排在最前面。' },
    { sel: '[data-tour-btn]', pane: 'q', t: '随时再看引导', b: '这个按钮就在展开日志旁边，忘了怎么用点一下就能重新走一遍引导。' },
    { sel: '[data-collapse]', pane: 'q', t: '收起成悬浮球', b: '点右上角收起，面板变成右下角的小球，随时点开继续。整条标题栏可拖动，边框可拉伸。' }
  ];
  let tourIdx = 0;

  function tourOn() { return !tourEl.hidden; }

  function placeTour() {
    if (!tourOn()) return;
    const st = TOUR[tourIdx];
    if (!st) return finishTour(true);
    const el = shadow.querySelector(st.sel);
    if (!el) { tourNext(); return; }
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) { tourNext(); return; }
    const pad = 6;
    tourRing.style.left = (r.left - pad) + 'px';
    tourRing.style.top = (r.top - pad) + 'px';
    tourRing.style.width = (r.width + pad * 2) + 'px';
    tourRing.style.height = (r.height + pad * 2) + 'px';

    const vw = window.innerWidth, vh = window.innerHeight;
    const cw = 272, ch = tourCard.offsetHeight || 156;
    let left = r.right + 14;
    if (left + cw > vw - 10) left = r.left - cw - 14;
    if (left < 10) left = Math.max(10, Math.min(vw - cw - 10, r.left));
    let top = r.top;
    if (top + ch > vh - 10) top = vh - ch - 10;
    if (top < 10) top = 10;
    tourCard.style.left = Math.round(left) + 'px';
    tourCard.style.top = Math.round(top) + 'px';

    $('[data-tour-title]').textContent = st.t;
    $('[data-tour-body]').textContent = st.b;
    $('[data-tour-cnt]').textContent = (tourIdx + 1) + ' / ' + TOUR.length;
    $('[data-tour-prev]').style.visibility = tourIdx === 0 ? 'hidden' : 'visible';
    $('[data-tour-next]').textContent = tourIdx === TOUR.length - 1 ? '完成' : '下一步';
  }

  function showTourStep(i) {
    tourIdx = Math.max(0, Math.min(TOUR.length - 1, i));
    const st = TOUR[tourIdx];
    if (st.pane) {
      $$('.tab').forEach(x => x.classList.toggle('on', x.getAttribute('data-tab') === st.pane));
      $$('.pane').forEach(p => { p.hidden = p.getAttribute('data-pane') !== st.pane; });
    }
    setDrawer(true);
    const el = shadow.querySelector(st.sel);
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    setTimeout(placeTour, 120);
    setTimeout(placeTour, 340);
  }

  function startTour() {
    if (!openDrawerFlag) setDrawer(true);
    tourEl.hidden = false;
    showTourStep(0);
    log('已开始引导：跟着高亮走一遍', '#1d4ed8');
  }

  function finishTour(done) {
    tourEl.hidden = true;
    try { localStorage.setItem(TKEY, done ? '1' : '2'); } catch (e) { /* ignore */ }
  }

  function tourNext() {
    if (tourIdx >= TOUR.length - 1) { finishTour(true); log('引导结束，随时可点底部的引导按钮重新查看', '#15803d'); return; }
    showTourStep(tourIdx + 1);
  }
  function tourPrev() { showTourStep(tourIdx - 1); }

  // ---------- 10. 预览窗 ----------
  let pvIndex = -1;
  let pvZoomMode = 'auto';
  let lastScale = 0;
  let pvRotation = 0;   // 预览旋转角度（0/90/180/270），切文件保留
  let pvUrl = '';       // 当前预览的文件 URL，用于在列表重建后仍保持高亮

  function pdfApp() {
    try {
      const w = pvFrame.contentWindow;
      return (w && w.PDFViewerApplication) || null;
    } catch (e) { return null; }
  }

  function setHand(on) {
    const btn = $('[data-pv-hand]');
    if (btn) btn.classList.toggle('on', !!on);
  }

  function syncZoomLabel() {
    const app = pdfApp();
    if (!app || !app.pdfViewer) return;
    const s = app.pdfViewer.currentScale;
    if (pvZoom) pvZoom.textContent = Math.round(s * 100) + '%';
  }

  function applyHandTool() {
    const app = pdfApp();
    if (!app) return;
    try {
      if (app.pdfCursorTools && app.pdfCursorTools.handTool) app.pdfCursorTools.handTool.activate();
      else if (app.pdfViewer) app.pdfViewer.container.style.cursor = 'grab';
    } catch (e) { /* ignore */ }
    setHand(true);
  }

  function zoomBy(delta) {
    const app = pdfApp();
    if (!app || !app.pdfViewer) return false;
    try {
      if (typeof app.pdfViewer.increaseScale === 'function' && delta > 0) {
        pvZoomMode = 'custom';
        app.pdfViewer.increaseScale({ stepping: 1.25, defaultZoomValue: undefined });
      } else if (typeof app.pdfViewer.decreaseScale === 'function' && delta < 0) {
        pvZoomMode = 'custom';
        app.pdfViewer.decreaseScale({ stepping: 1.25 });
      } else {
        const cur = app.pdfViewer.currentScale || 1;
        app.pdfViewer.currentScaleValue = Math.max(0.1, Math.min(6, cur * (delta > 0 ? 1.2 : 0.8)));
      }
      lastScale = app.pdfViewer.currentScale || 0;
      syncZoomLabel();
      return true;
    } catch (e) { return false; }
  }

  function setZoomAbsolute(scale) {
    const app = pdfApp();
    if (!app || !app.pdfViewer) return false;
    try {
      app.pdfViewer.currentScaleValue = Math.max(0.1, Math.min(6, scale));
      syncZoomLabel();
      return true;
    } catch (e) { return false; }
  }

  function syncRotTip() {
    const deg = ((Math.round(pvRotation / 90) * 90) % 360 + 360) % 360;
    const rl = $('[data-pv-rl]'), rr = $('[data-pv-rr]');
    if (rl) rl.title = '逆时针旋转 90°（当前 ' + deg + '°）';
    if (rr) rr.title = '顺时针旋转 90°（当前 ' + deg + '°）';
    if (rl) rl.classList.toggle('on', deg !== 0);
    if (rr) rr.classList.toggle('on', deg !== 0);
  }

  function readRotation() {
    const app = pdfApp();
    try {
      if (app && app.pdfViewer) return ((Number(app.pdfViewer.pagesRotation) || 0) % 360 + 360) % 360;
    } catch (e) { /* ignore */ }
    return pvRotation;
  }

  // 设置绝对角度；pdf.js 各版本接口不一，按可靠度依次尝试
  function applyRotation(deg) {
    const app = pdfApp();
    if (!app) return false;
    const target = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
    let ok = false;
    try {
      const v = app.pdfViewer;
      if (v) { v.pagesRotation = target; ok = (readRotation() === target); }
    } catch (e) { /* ignore */ }
    if (!ok) {
      try {
        if (typeof app.rotatePages === 'function') {
          app.rotatePages(target - readRotation());
          ok = (readRotation() === target);
        }
      } catch (e) { /* ignore */ }
    }
    if (ok) { pvRotation = target; syncRotTip(); }
    return ok;
  }

  function rotateBy(delta) {
    const app = pdfApp();
    if (!app || !app.pdfViewer) return false;
    const base = readRotation() || pvRotation || 0;
    const target = ((base + delta) % 360 + 360) % 360;
    // 实测本系统 PDF.js：app.rotatePages() 调用静默无效；
    // pdfViewer.pagesRotation 绝对赋值可真正重绘（页面盒子宽高交换）
    let ok = false;
    try {
      app.pdfViewer.pagesRotation = target;
      ok = (readRotation() === target);
    } catch (e) { ok = false; }
    if (!ok) { ok = applyRotation(target); }
    if (ok) {
      pvRotation = target;
      syncRotTip();
      if (pvZoom) {
        const cur = app.pdfViewer && app.pdfViewer.currentScale;
        if (cur) pvZoom.textContent = Math.round(cur * 100) + '%';
      }
    }
    return ok;
  }

  // 在预览 iframe 内接管滚轮缩放 + 抓手拖动
  function hookPdfInteractions() {
    let w = null, d = null;
    try { w = pvFrame.contentWindow; d = pvFrame.contentDocument; } catch (e) { return false; }
    if (!d || !w) return false;
    if (w.__edeHooked) {
      if (w.__edeSync) w.__edeSync();
      return true;
    }
    try {
      // 隐藏 pdf.js 自带工具栏/侧栏，避免和本面板的工具栏重复
      if (!d.getElementById('ede-hide-native')) {
        const st = d.createElement('style');
        st.id = 'ede-hide-native';
        st.textContent = [
          '#toolbarContainer, #secondaryToolbar, #sidebarContainer, #sidebarResizer { display: none !important; }',
          '#viewerContainer { top: 0 !important; padding: 0 !important; }',
          '#mainContainer { top: 0 !important; }',
          '#outerContainer { top: 0 !important; }',
          'body { background: #f3f4f6 !important; }',
          '#viewerContainer::-webkit-scrollbar { width: 9px; height: 9px; }',
          '#viewerContainer::-webkit-scrollbar-thumb { background: #c7ccd4; border-radius: 9px; border: 2px solid #f3f4f6; }',
          '.pdfViewer .page { margin: 8px auto !important; box-shadow: 0 1px 6px rgba(17,24,39,.14); border: 0 !important; }'
        ].join('\n');
        (d.head || d.documentElement).appendChild(st);
      }

      // 滚轮：Ctrl 或无修饰都缩放（更符合核对时的手感）
      d.addEventListener('wheel', (e) => {
        const app = w.PDFViewerApplication;
        if (!app || !app.pdfViewer) return;
        // 若按住 Shift 则交给原生横向滚动
        if (e.shiftKey) return;
        e.preventDefault();
        e.stopPropagation();
        const cur = app.pdfViewer.currentScale || 1;
        const next = Math.max(0.15, Math.min(6, cur * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
        try { app.pdfViewer.currentScaleValue = next; } catch (err) { /* ignore */ }
        pvZoomMode = 'custom';
        lastScale = next;
        if (pvZoom) pvZoom.textContent = Math.round(next * 100) + '%';
      }, { passive: false, capture: true });

      // 抓手：按下左键即可拖拽平移
      let down = false, sx = 0, sy = 0, sl = 0, st = 0, moved = false;
      const cont = d.querySelector('#viewerContainer') || d.body;
      d.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('#toolbarContainer, .toolbar, button, input, a')) return;
        down = true; moved = false;
        sx = e.clientX; sy = e.clientY; sl = cont.scrollLeft; st = cont.scrollTop;
        cont.style.cursor = 'grabbing';
      }, true);
      d.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) {
          moved = true;
          cont.scrollLeft = sl - dx;
          cont.scrollTop = st - dy;
          e.preventDefault();
        }
        if (!moved) cont.style.cursor = 'grab';
      }, true);
      const up = () => { if (down) { down = false; cont.style.cursor = 'grab'; } };
      d.addEventListener('pointerup', up, true);
      d.addEventListener('pointercancel', up, true);
      d.addEventListener('pointerleave', up, true);
      cont.style.cursor = 'grab';

      // 双击回到适宽
      d.addEventListener('dblclick', (e) => {
        if (e.target.closest('#toolbarContainer, .toolbar')) return;
        const app = w.PDFViewerApplication;
        if (app && app.pdfViewer) { app.pdfViewer.currentScaleValue = 'page-width'; if (pvZoom) pvZoom.textContent = '适宽'; }
      }, true);

      w.__edeHooked = true;
      w.__edeSync = () => {
        const app = w.PDFViewerApplication;
        if (app && app.pdfViewer && pvZoom) {
          const s = app.pdfViewer.currentScale;
          pvZoom.textContent = Math.round(s * 100) + '%';
          if (s) lastScale = s;
        }
        applyHandTool();
      };
      // 让标签跟随 pdf.js 自身的缩放变化（适宽/页宽/手动都会触发）
      try {
        const eb = w.PDFViewerApplication && w.PDFViewerApplication.eventBus;
        if (eb && eb.on) {
          const push = () => { try { w.__edeSync(); } catch (e) { /* ignore */ } };
          eb.on('scalechanging', push);
          eb.on('pagesinit', push);
          eb.on('pagerendered', push);
          eb.on('rotationchanging', () => { pvRotation = readRotation(); syncRotTip(); push(); });
        }
      } catch (e) { /* ignore */ }
      setTimeout(() => {
        w.__edeSync();
        const app2 = w.PDFViewerApplication;
        try {
          if (pvZoomMode === 'custom' && lastScale) app2.pdfViewer.currentScaleValue = lastScale;
          else app2.pdfViewer.currentScaleValue = 'page-width';
        } catch (err) { /* ignore */ }
        if (pvRotation) { try { app2.pdfViewer.pagesRotation = pvRotation; } catch (err) { /* ignore */ } }
        w.__edeSync();
      }, 300);
      return true;
    } catch (e) { return false; }
  }

  pvFrame.addEventListener('load', () => {
    setTimeout(() => { hookPdfInteractions(); }, 320);
    setTimeout(() => { hookPdfInteractions(); }, 1200);
    setTimeout(() => { hookPdfInteractions(); }, 2600);
  });

  function openPreviewAt(k) {
    if (!queue.length) { log('还没有可预览的文件', '#b45309'); return; }
    if (k < 0) k = queue.length - 1;
    if (k >= queue.length) k = 0;
    pvIndex = k;
    const o = queue[k];
    const wasHidden = pvEl.hidden;
    if (wasHidden) {
      const drawerW = openDrawerFlag ? drawerEl.offsetWidth : 0;
      const room = window.innerWidth - drawerW - 36;
      if (room > 320) {
        pvEl.style.width = Math.min(600, room) + 'px';
        pvEl.style.height = Math.min(660, window.innerHeight - 84) + 'px';
        pvEl.style.left = '16px';
        pvEl.style.top = '48px';
      }
    }
    pvEl.hidden = false;
    pvEl.classList.remove('min');
    pvTitle.textContent = o.file || 'EDE 文件';
    pvSub.textContent = o.itemcode + (o.edecode ? ' · EDE ' + o.edecode : '') + (o.itemdesc ? ' · ' + o.itemdesc.slice(0, 30) : '');
    pvTag.textContent = (k + 1) + ' / ' + queue.length;
    if (pvZoom) pvZoom.textContent = '…';
    pvFrame.src = o.url;
    if (wasHidden) { hookPdfInteractions(); setTimeout(hookPdfInteractions, 600); }
    log('预览 ' + (k + 1) + '/' + queue.length + '：' + (o.file || '') + '（' + o.itemcode + '）', '#1d4ed8');
    // 高亮列表里对应的卡片
    pvUrl = o.url || '';
    markSelectedCard();
  }

  // 高亮与当前预览文件对应的卡片（列表重建后也要能恢复）
  function markSelectedCard() {
    if (!pvUrl) return;
    const ci = results.findIndex(r => (r.openables || []).some(x => x.url === pvUrl));
    $$('.card').forEach(c => c.classList.remove('sel'));
    if (ci >= 0) {
      const card = shadow.querySelector('[data-card][data-i="' + ci + '"]');
      if (card) { card.classList.add('sel'); card.scrollIntoView({ block: 'nearest' }); }
    }
  }

  async function highlightRow(itemcode) {
    if (!ensureFrame()) return false;
    let target = null;
    const find = () => {
      const rowsNow = Array.from(fdoc.querySelectorAll('.ag-center-cols-container .ag-row'));
      for (const rr of rowsNow) {
        const c = rr.querySelector('[col-id="itemcode"]');
        if (c && c.textContent.replace(/\s+/g, ' ').trim() === itemcode) return rr;
      }
      return null;
    };
    target = find();
    if (!target) {
      log('报表当前结果没有 ' + itemcode + '，正在重新查询…', '#b45309');
      await queryOne(itemcode);
      target = find();
    }
    if (!target) return false;
    try { target.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ }
    target.style.transition = 'background .25s';
    target.style.background = '#fde68a';
    target.style.outline = '2px solid #f59e0b';
    target.style.outlineOffset = '-2px';
    setTimeout(() => { target.style.background = ''; target.style.outline = ''; }, 4500);
    return true;
  }

  // ---------- 11. 交互：拖动 / 八向缩放 ----------
  function makeDrag(handle, target, onEnd, allowInBtn) {
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0, moved = false;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (!allowInBtn && e.target.closest && e.target.closest('button, a, input')) return;
      const r = target.getBoundingClientRect();
      dragging = true; moved = false;
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      target.style.right = 'auto'; target.style.bottom = 'auto';
      target.style.left = ox + 'px'; target.style.top = oy + 'px';
      target.style.transform = 'none';
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (e.preventDefault) e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
      const w = target.offsetWidth, h = target.offsetHeight;
      target.style.left = clamp(ox + dx, 0, Math.max(0, window.innerWidth - w)) + 'px';
      target.style.top = clamp(oy + dy, 0, Math.max(0, window.innerHeight - Math.min(h, 60))) + 'px';
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (moved) handle.dataset.moved = '1';
      if (onEnd) onEnd(moved);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    return () => moved;
  }

  function makeResize(handle, target, dir, opts) {
    const minW = (opts && opts.minW) || 280, minH = (opts && opts.minH) || 160;
    let on = false, sx = 0, sy = 0, ow = 0, oh = 0, ol = 0, ot = 0;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      on = true; sx = e.clientX; sy = e.clientY;
      const r = target.getBoundingClientRect();
      ow = r.width; oh = r.height; ol = r.left; ot = r.top;
      target.style.right = 'auto'; target.style.bottom = 'auto';
      target.style.left = ol + 'px'; target.style.top = ot + 'px';
      target.style.transform = 'none';
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault(); e.stopPropagation();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!on) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      let w = ow, h = oh, l = ol, t = ot;
      if (dir.indexOf('e') >= 0) w = clamp(ow + dx, minW, window.innerWidth - ol - 2);
      if (dir.indexOf('w') >= 0) {
        w = clamp(ow - dx, minW, ol + ow);
        l = ol + (ow - w);
      }
      if (dir.indexOf('s') >= 0) h = clamp(oh + dy, minH, window.innerHeight - ot - 2);
      if (dir.indexOf('n') >= 0) {
        h = clamp(oh - dy, minH, ot + oh);
        t = ot + (oh - h);
      }
      target.style.width = w + 'px';
      target.style.height = h + 'px';
      target.style.left = l + 'px';
      target.style.top = t + 'px';
    });
    const up = (e) => {
      if (!on) return;
      on = false;
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (opts && opts.onEnd) opts.onEnd();
    };
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  makeDrag(ballEl, ballEl, null, true);
  makeDrag(hdEl, drawerEl, (moved) => { if (moved) { drawerEl.classList.add('floating'); drawerEl.dataset.floating = '1'; } });
  makeDrag(pvHd, pvEl, null, false);

  $$('[data-rz]').forEach(h => makeResize(h, drawerEl, h.getAttribute('data-rz'), { minW: 320, minH: 240, onEnd: () => { drawerEl.classList.add('floating'); drawerEl.dataset.floating = '1'; } }));
  $$('[data-pvrz]').forEach(h => makeResize(h, pvEl, h.getAttribute('data-pvrz'), { minW: 300, minH: 180, onEnd: () => { fitPvChrome(); if (lastScale) setZoomAbsolute(lastScale); } }));

  // 预览窗变窄时收起次要按钮，保证文件名/SKU 可读
  function fitPvChrome() {
    const w = pvEl.offsetWidth;
    pvEl.classList.toggle('narrow', w < 640);
    pvEl.classList.toggle('xnarrow', w < 500);
  }
  try { new ResizeObserver(fitPvChrome).observe(pvEl); } catch (e) { /* ignore */ }
  fitPvChrome();
  // ---------- 12. 批量查询 ----------
  function parseCodes(text) {
    const raw = String(text || '');
    const found = raw.match(/[A-Za-z0-9]{2,8}(?:-[A-Za-z0-9]{2,12}){1,6}/g) || [];
    const cleaned = found
      .map(s => s.trim().toUpperCase())
      .filter(s => /\d/.test(s) && s.length >= 6 && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(s));
    return Array.from(new Set(cleaned));
  }

  let busy = false;
  let abort = false;

  async function runBatch(codes, opts) {
    const silent = !!(opts && opts.silent);
    results = []; queue = []; queueSeen = null; queueIdx = null; abort = false;
    draft = null;
    saveBar.hidden = true;
    rebuildQueue(true);
    renderList();
    if (!silent) logEl.innerHTML = '';
    busyFlag = true;
    setBall('run');
    log('开始查询 ' + codes.length + ' 个编码', '#1d4ed8');

    for (let i = 0; i < codes.length; i++) {
      if (abort) { log('已停止，剩余 ' + (codes.length - i) + ' 个未处理', '#b91c1c'); break; }
      const code = codes[i];
      progressEl.textContent = '查询中 ' + (i + 1) + ' / ' + codes.length + ' · ' + code;
      try {
        const r = await queryOne(code);
        if (r.error === 'no_frame') { log('报表页未找到，已中断', '#b91c1c'); break; }
        const item = {
          code, itemcode: r.itemcode, total: r.total, itemdesc: '',
          openables: r.openables || [], expanded: false, remark: '', status: '', statusText: ''
        };
        if (r.stale) { item.status = 'stale'; item.statusText = '需复核'; item.remark = '网页数据未及时刷新，建议单条重查'; }
        else if (!r.total) { item.status = 'none'; item.statusText = '未找到'; }
        else if (r.total > 1) { item.status = 'multi'; item.statusText = '待确认'; }
        else if (!r.picked || !hasFile(r.picked.row)) { item.status = 'nofile'; item.statusText = '无文件'; item.remark = 'EDE 文件栏为空'; }
        else if (!item.openables.length || !item.openables[0].filecode) { item.status = 'fail'; item.statusText = '取不到文件'; item.remark = '有记录但拿不到文件链接'; }
        else { item.status = 'ok'; item.statusText = '可打开'; item.itemcode = item.openables[0].itemcode; }

        // 物料描述：优先取命中行，其次可取文件行，最后退回任意有描述的行
        item.itemdesc = descOf(r, item);

        results.push(item);
        rebuildQueue();
        appendCard();
        log((i + 1) + '. ' + (item.itemcode || code) + ' — ' + item.statusText +
          (item.openables[0] && item.openables[0].file ? '（' + item.openables[0].file + '）' : ''),
          item.status === 'ok' ? '#15803d' : (item.status === 'multi' ? '#b45309' : '#6b7280'));
      } catch (e) {
        results.push({ code, itemcode: code, total: 0, itemdesc: '', openables: [], status: 'err', statusText: '出错' });
        renderList();
        log((i + 1) + '. ' + code + ' — 出错：' + String((e && e.message) || e).slice(0, 60), '#b91c1c');
      }
      await sleep(120);
    }

    const stat = { ok: 0, multi: 0, none: 0, nofile: 0 };
    results.forEach(r => {
      if (r.status === 'ok') stat.ok++;
      else if (r.status === 'multi') stat.multi++;
      else if (r.status === 'none') stat.none++;
      else stat.nofile++;   // nofile / fail / stale / err 统一计入「无文件」桶
    });
    progressEl.textContent = '完成 · 可打开 ' + stat.ok + ' / 待确认 ' + stat.multi + ' / 未找到 ' + stat.none + ' / 文件 ' + queue.length;
    log('查询结束：点卡片任意位置即可预览（滚轮缩放、左键拖动、边框可拉伸、工具栏可旋转）', '#1d4ed8');

    if (!abort && results.length) {
      // v5：不再自动入库，先作为「草稿」等待用户命名保存
      draft = {
        ts: Date.now(),
        name: '',
        codes: codes.slice(0, 200),
        stat,
        files: queue.length,
        saved: false
      };
      saveMsg.textContent = '本次 ' + results.length + ' 个编码还没保存到历史';
      saveBar.hidden = false;
      if (historyPaneVisible()) renderHistory();
      log('结果已就绪 · 点「命名保存」把这一批存进历史（不点则不入库）', '#1d4ed8');
    }
    busyFlag = false;
    setBall('idle');
  }

  function descOf(r, item) {
    const clean = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
    const want = clean(item && item.itemcode).toLowerCase();
    const opens = (item && item.openables) || [];
    // 1. 与展示编码完全一致的文件行
    for (let k = 0; k < opens.length; k++) {
      if (clean(opens[k].itemcode).toLowerCase() === want && clean(opens[k].itemdesc)) return clean(opens[k].itemdesc);
    }
    // 2. 报表里命中的那一行
    if (r && r.picked && r.picked.row && clean(r.picked.row.itemdesc)) return clean(r.picked.row.itemdesc);
    // 3. 任意文件行
    for (let k = 0; k < opens.length; k++) if (clean(opens[k].itemdesc)) return clean(opens[k].itemdesc);
    // 4. 报表任意行
    const rows = (r && r.rows) || [];
    for (let k = 0; k < rows.length; k++) if (clean(rows[k].itemdesc)) return clean(rows[k].itemdesc);
    return '';
  }

  function setBall(mode) {
    const d = $('[data-dot]');
    if (mode === 'run') { d.className = 'dot busy'; return; }
    refreshStatus();
  }

  function triggerBatch() {
    if (busy) { log('正在查询中，请稍候或点停止', '#b45309'); return; }
    const codes = parseCodes(inputEl.value);
    if (!codes.length) { log('没识别到物料编码，请粘贴 Excel 内容后重试', '#b91c1c'); inputEl.focus(); return; }
    if (!refreshStatus()) { log('报表页还没就绪：请打开 EDE文件查询报表 后点 ⟳', '#b91c1c'); return; }
    drawerEl.classList.remove('floating');
    busy = true;
    runBtn.disabled = true;
    runBtn.innerHTML = icon('refresh') + '查询中…';
    runBatch(codes).catch(e => log('批量出错：' + String((e && e.message) || e), '#b91c1c'))
      .finally(() => { busy = false; runBtn.disabled = false; runBtn.innerHTML = icon('play') + '开始查询'; });
  }

  // ---------- 13. 事件 ----------
  let openDrawerFlag = true;
  function setDrawer(v) {
    openDrawerFlag = v;
    drawerEl.classList.toggle('open', v);
    ballEl.classList.toggle('hidden', v);
    // 收起后再次展开：若之前拖成浮窗，保留浮窗形态与位置
    if (v && drawerEl.dataset.floating === '1') drawerEl.classList.add('floating');
  }

  ballEl.addEventListener('click', () => {
    if (ballEl.dataset.moved === '1') { ballEl.dataset.moved = '0'; return; }
    setDrawer(true);
    refreshStatus();
  });

  $('[data-collapse]').addEventListener('click', () => setDrawer(false));
  $('[data-recheck]').addEventListener('click', () => {
    const ok = refreshStatus();
    log(ok ? '已检测到报表页' : '仍未找到报表页，请先打开 EDE文件查询报表', ok ? '#15803d' : '#b91c1c');
  });
  runBtn.addEventListener('click', triggerBatch);
  stopBtn.addEventListener('click', () => { abort = true; log('已请求停止…', '#b45309'); });
  clearBtn.addEventListener('click', () => {
    inputEl.value = '';
    filterText = ''; filterEl.value = ''; filterWrap.classList.remove('has');
    if (!busy) { results = []; queue = []; rebuildQueue(true); renderList(); progressEl.textContent = '就绪'; }
    draft = null; saveBar.hidden = true; hSave.hidden = true;
    logEl.innerHTML = '';
  });
  inputEl.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); triggerBatch(); }
  });

  logBtn.addEventListener('click', () => {
    logEl.hidden = !logEl.hidden;
    logBtn.classList.toggle('on', !logEl.hidden);
  });

  // 标签切换
  $$('.tab').forEach(t => t.addEventListener('click', () => {
    const k = t.getAttribute('data-tab');
    $$('.tab').forEach(x => x.classList.toggle('on', x === t));
    $$('.pane').forEach(p => { p.hidden = p.getAttribute('data-pane') !== k; });
    if (k === 'h' && (hDirty || !histEl.innerHTML)) renderHistory();
  }));

  // 筛选
  let filterTimer = null;
  filterEl.addEventListener('input', () => {
    filterText = filterEl.value.trim();
    filterWrap.classList.toggle('has', !!filterText);
    clearTimeout(filterTimer);
    filterTimer = setTimeout(renderList, 90);
  });
  filterClear.addEventListener('click', () => {
    filterEl.value = ''; filterText = ''; filterWrap.classList.remove('has'); renderList();
  });

  // 结果区事件
  // 卡片整块可点：点卡片任意位置（不含按钮/链接）即预览；待确认卡片点一下展开，再点子行预览该文件
  function previewAction(r, k) {
    const o = (r.openables || [])[Number(k || 0)];
    if (!o || !o.url) { log('这一条没有可预览的文件', '#b45309'); return; }
    let qi = queueIndexFor(o);
    if (qi < 0) { rebuildQueue(true); qi = queueIndexFor(o); }
    if (qi < 0) { log('预览队列里没找到这个文件，先重新查询这一条', '#b45309'); return; }
    openPreviewAt(qi);
  }

  listEl.addEventListener('click', async (e) => {
    // 先处理卡片主体点击（整块可点）
    if (!(e.target.closest && e.target.closest('[data-act]')) &&
        !(e.target.closest && e.target.closest('a'))) {
      const cardEl = e.target.closest ? e.target.closest('[data-card]') : null;
      if (cardEl) {
        const rc = results[Number(cardEl.getAttribute('data-i'))];
        if (rc) {
          const subRow = e.target.closest('[data-subk]');
          if (subRow && rc.expanded) {
            previewAction(rc, subRow.getAttribute('data-subk'));
          } else if (rc.status === 'ok' && (rc.openables || []).some(o => o.url)) {
            previewAction(rc, 0);
          } else if (rc.status === 'multi') {
            // 多条记录不自动打开，点一下展开让用户自己挑
            rc.expanded = !rc.expanded;
            renderList();
          } else if (rc.status === 'none' || rc.status === 'nofile' || rc.status === 'fail') {
            log('「' + (rc.itemcode || rc.code) + '」没有可预览的文件，可用「定位」去报表里看', '#b45309');
          }
          if (e.stopPropagation) e.stopPropagation();
          return;
        }
      }
    }

    const btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn) return;
    e.preventDefault();
    const act = btn.getAttribute('data-act');
    const card = btn.closest('[data-card]');
    if (!card) return;
    const r = results[Number(card.getAttribute('data-i'))];
    if (!r) return;

    if (act === 'preview') {
      previewAction(r, btn.getAttribute('data-k'));
      return;
    }
    if (act === 'expand') { r.expanded = !r.expanded; renderList(); return; }
    if (act === 'locate') {
      const ok = await highlightRow(r.itemcode || (r.openables[0] && r.openables[0].itemcode) || r.code);
      log(ok ? '已在报表中高亮：' + (r.itemcode || r.code) : '报表里没找到这一行', ok ? '#15803d' : '#b45309');
      return;
    }
    if (act === 'rc') {
      log('正在对「EDE文件」单元格右键…');
      const rc = await rightClickEde(r.itemcode || r.code);
      if (rc.ok) log('右键菜单：' + rc.items.join(' / '), '#15803d');
      else log('右键菜单未出现，可在报表里手动右键', '#b45309');
      return;
    }
  });

  // 历史区事件
  histEl.addEventListener('click', (e) => {
    const re = e.target.closest ? e.target.closest('[data-hist-rerun]') : null;
    const del = e.target.closest ? e.target.closest('[data-hist-del]') : null;
    const clr = e.target.closest ? e.target.closest('[data-hist-clear]') : null;
    const rn = e.target.closest ? e.target.closest('[data-hist-rename]') : null;
    if (rn) { askRename(history[Number(rn.getAttribute('data-hist-rename'))]); return; }
    if (re) {
      const h = history[Number(re.getAttribute('data-hist-rerun'))];
      if (!h) return;
      $$('.tab').forEach(x => x.classList.toggle('on', x.getAttribute('data-tab') === 'q'));
      $$('.pane').forEach(p => { p.hidden = p.getAttribute('data-pane') !== 'q'; });
      inputEl.value = (h.codes || []).join(String.fromCharCode(10));
      triggerBatch();
      return;
    }
    if (del) {
      history.splice(Number(del.getAttribute('data-hist-del')), 1);
      saveHistory(); renderHistory();
      return;
    }
    if (clr) {
      history = []; hFilterText = ''; hFilterEl.value = ''; hWrap.classList.remove('has');
      saveHistory();   // 内部会一并清掉旧键
      renderHistory();
      log('已清空历史记录');
    }
  });

  // 历史搜索：命中的组排到最前面
  let hTimer = null;
  hFilterEl.addEventListener('input', () => {
    hFilterText = hFilterEl.value.trim();
    hWrap.classList.toggle('has', !!hFilterText);
    clearTimeout(hTimer);
    hTimer = setTimeout(renderHistory, 90);
  });
  hFilterClear.addEventListener('click', () => {
    hFilterEl.value = ''; hFilterText = ''; hWrap.classList.remove('has'); renderHistory();
  });

  // 命名保存入口（结果区 + 历史区两处）
  $('[data-save-open]').addEventListener('click', askSaveDraft);
  $('[data-hsave-open]').addEventListener('click', askSaveDraft);

  // 命名弹框
  $('[data-modal-x]').addEventListener('click', closeModal);
  $('[data-modal-cancel]').addEventListener('click', closeModal);
  $('[data-modal-ok]').addEventListener('click', () => {
    if (!modalCb) return;
    if (modalCb(modalInput.value) !== false) closeModal();
  });
  modalInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('[data-modal-ok]').click(); }
  });
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) closeModal(); });

  // 环境自检
  envBar.addEventListener('click', () => runCompat(true));
  $('[data-compat-x]').addEventListener('click', () => { compatEl.hidden = true; });
  $('[data-compat-ok]').addEventListener('click', () => { compatEl.hidden = true; });
  $('[data-compat-again]').addEventListener('click', () => {
    const r = runCompat(true);
    log('自检完成：严重 ' + r.bad + ' 项 / 提示 ' + r.warn + ' 项', r.bad ? '#b91c1c' : '#15803d');
  });
  compatEl.addEventListener('click', (e) => { if (e.target === compatEl) compatEl.hidden = true; });

  // 引导
  $('[data-tour-btn]').addEventListener('click', startTour);
  $('[data-tour-next]').addEventListener('click', tourNext);
  $('[data-tour-prev]').addEventListener('click', tourPrev);
  $('[data-tour-skip]').addEventListener('click', () => {
    finishTour(false);
    log('已跳过引导，需要时点底部导航图标再看', '#6b7280');
  });
  window.addEventListener('resize', () => { if (tourOn()) placeTour(); });

  // 预览窗事件
  $('[data-pv-close]').addEventListener('click', () => { pvEl.hidden = true; pvFrame.src = 'about:blank'; });
  $('[data-pv-min]').addEventListener('click', () => {
    pvEl.classList.toggle('min');
    if (pvEl.classList.contains('min')) $('[data-pv-min]').innerHTML = icon('expand');
    else $('[data-pv-min]').innerHTML = icon('minus');
  });
  $('[data-pv-ghost]').addEventListener('click', () => pvEl.classList.toggle('ghost'));
  $('[data-pv-prev]').addEventListener('click', () => openPreviewAt(pvIndex - 1));
  $('[data-pv-next]').addEventListener('click', () => openPreviewAt(pvIndex + 1));
  $('[data-pv-locate]').addEventListener('click', async () => {
    const o = queue[pvIndex];
    if (!o) return;
    const ok = await highlightRow(o.itemcode);
    log(ok ? '已在报表中高亮：' + o.itemcode + '（与预览对照核对）' : '报表里没找到 ' + o.itemcode, ok ? '#15803d' : '#b45309');
  });
  $('[data-pv-zi]').addEventListener('click', () => { if (!zoomBy(1)) log('预览还没加载完，稍后再试', '#b45309'); lastScale = (pdfApp() && pdfApp().pdfViewer.currentScale) || 0; });
  $('[data-pv-zo]').addEventListener('click', () => { if (!zoomBy(-1)) log('预览还没加载完，稍后再试', '#b45309'); lastScale = (pdfApp() && pdfApp().pdfViewer.currentScale) || 0; });
  $('[data-pv-rl]').addEventListener('click', () => {
    if (!rotateBy(-90)) log('预览还没加载完，稍后再试', '#b45309');
  });
  $('[data-pv-rr]').addEventListener('click', () => {
    if (!rotateBy(90)) log('预览还没加载完，稍后再试', '#b45309');
  });
  $('[data-pv-hand]').addEventListener('click', () => {
    const app = pdfApp();
    if (!app) return;
    const isOn = $('[data-pv-hand]').classList.contains('on');
    try {
      if (isOn) {
        if (app.pdfCursorTools && app.pdfCursorTools.selectTool) app.pdfCursorTools.selectTool.activate();
        const cont = pvFrame.contentDocument && pvFrame.contentDocument.querySelector('#viewerContainer');
        if (cont) cont.style.cursor = 'default';
        setHand(false);
      } else {
        applyHandTool();
      }
    } catch (e) { /* ignore */ }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!pvEl.hidden) { pvEl.hidden = true; pvFrame.src = 'about:blank'; }
    else if (openDrawerFlag) setDrawer(false);
  });

  // ---------- 13.6 在线更新 ----------
  const UPD_KEY = 'ede_update_base_v1';
  const UPD_DEFAULT = 'https://ede-online.go.altare.global';  // 所有安装方式（书签/粘贴/油猴/扩展）默认的更新源
  const updBar = $('[data-upd]');
  const updMsg = $('[data-updmsg]');
  let updateInfo = null;   // { version, notes } 发现的新版本
  let updBusy = false;

  function updateBase() {
    try {
      if (globalThis.__EDE_UPDATE_BASE__) return String(globalThis.__EDE_UPDATE_BASE__).replace(/\/+$/, '');
      const s = localStorage.getItem(UPD_KEY);
      if (s) return s.replace(/\/+$/, '');
    } catch (e) { /* ignore */ }
    return UPD_DEFAULT;
  }
  function verParts(v) { return String(v || '0').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0); }
  function verCmp(a, b) {
    const x = verParts(a), y = verParts(b), n = Math.max(x.length, y.length);
    for (let i = 0; i < n; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
    return 0;
  }
  function setUpdateBar(info) {
    if (!updBar) return;
    if (!info) { updBar.hidden = true; return; }
    updMsg.textContent = '发现新版本 v' + info.version + ' · 当前 v' + VERSION;
    updBar.hidden = false;
  }
  // 用 <script src> 取 version.js（JSONP 式）：不涉及 fetch，跨域和 CSP 都不拦
  function checkUpdate(manual) {
    const base = updateBase();
    if (!base) {
      if (manual) log('还没设更新源：用在线书签打开，或在控制台执行 __EDE_UPDATE_BASE__="https://…/ede"', '#b45309');
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete globalThis.__EDE_UPDATE_SEEN__; } catch (e) { /* ignore */ }
        resolve(v);
      };
      const timer = setTimeout(() => finish(null), 8000);
      globalThis.__EDE_UPDATE_SEEN__ = (info) => {
        if (info && info.version && verCmp(info.version, VERSION) > 0) {
          updateInfo = info; setUpdateBar(info);
          if (manual) log('发现新版本 v' + info.version, '#1d4ed8');
          // 本地加载的旧副本（扩展 / 油猴 / 粘贴的旧文件）：不弹条，直接自动换成线上新版
          if (!globalThis.__EDE_SELF_REMOTE__ && !manual) { log('发现新版本 v' + info.version + '，自动更新…', '#1d4ed8'); applyUpdate(); }
        } else if (manual) log('已是最新版本 v' + VERSION, '#15803d');
        finish(info || null);
      };
      const sc = document.createElement('script');
      sc.src = base + '/version.js?t=' + Date.now();
      sc.onerror = () => { if (manual) log('更新源连不上：' + base, '#b45309'); finish(null); };
      (document.head || document.documentElement).appendChild(sc);
      sc.onload = () => setTimeout(() => finish(null), 60);
    });
  }
  // 直接再插一个 ede.js：新版本自己会 destroy 旧实例并挂上新的
  function applyUpdate() {
    const base = updateBase();
    if (!base || !updateInfo || updBusy) return false;
    updBusy = true;
    updMsg.textContent = '正在更新到 v' + updateInfo.version + '…';
    const sc = document.createElement('script');
    sc.src = base + '/ede.js?t=' + Date.now();
    sc.onerror = () => { updBusy = false; updMsg.textContent = '更新失败，地址连不上'; };
    (document.head || document.documentElement).appendChild(sc);
    return true;
  }
  if (updBar) updBar.addEventListener('click', applyUpdate);

  // ---------- 14. 初始化 ----------
  loadHistory();
  renderHistory();
  renderList();
  refreshStatus();
  setDrawer(true);
  log('面板已就绪 v' + VERSION + ' · 拖动标题栏可移动 · 边框可拉伸', '#1d4ed8');

  // 环境自检（静默跑一次，有问题才在顶部提示）
  let compat = null;
  setTimeout(() => {
    try {
      compat = runCompat(false);
      if (compat.bad) log('自检有 ' + compat.bad + ' 项未通过，点顶部提示查看', '#b91c1c');
    } catch (e) { /* ignore */ }
  }, 420);

  // 在线更新检查（有更新源才查，失败静默，不打扰）
  setTimeout(() => { try { checkUpdate(false); } catch (e) { /* ignore */ } }, 1500);

  // 首次使用自动开始引导
  let tourDone = false;
  try { const _t = localStorage.getItem(TKEY); tourDone = (_t === '1' || _t === '2'); } catch (e) { tourDone = false; }
  if (!tourDone) setTimeout(() => { if (!args) startTour(); }, 900);

  globalThis[NS] = {
    version: VERSION,
    destroy() {
      try { host.remove(); } catch (e) { /* ignore */ }
      globalThis[NS] = null;
    },
    openDrawer: () => setDrawer(true),
    closeDrawer: () => setDrawer(false),
    openPreviewAt,
    highlightRow,
    startTour,
    finishTour,
    runCompat,
    checkUpdate,
    applyUpdate,
    get update() { return updateInfo; },
    get updateBase() { return updateBase(); },
    saveDraft: () => askSaveDraft(),
    get results() { return results; },
    get queue() { return queue; },
    get history() { return history; },
    get draft() { return draft; },
    get compat() { return compat; }
  };

  // ---------- 15. 参数直跑 ----------
  let autoRun = null;
  if (args && (args.codes || args.raw || args.itemcode)) {
    const codes = args.codes ? (Array.isArray(args.codes) ? args.codes : parseCodes(args.codes))
      : (args.raw ? parseCodes(args.raw) : [String(args.itemcode)]);
    inputEl.value = codes.join('\n');
    await runBatch(codes, { silent: true });
    autoRun = {
      count: codes.length,
      results: results.map(r => ({
        code: r.code, itemcode: r.itemcode, total: r.total, itemdesc: r.itemdesc || '',
        status: r.status, file: (r.openables[0] && r.openables[0].file) || null
      }))
    };
  }

  return {
    ok: true,
    summary: 'EDE 文件核对 v' + VERSION + '：八向缩放、滚轮缩放、抓手拖动、搜索筛选、历史记录',
    changed_count: 1,
    data: {
      version: VERSION,
      frame_found: !!frame,
      mounted_nodes: document.querySelectorAll('[data-ede-v4]').length,
      auto_run: autoRun,
      hist: history.length
    },
    warnings: []
  };
};

  // ================= 粘贴即用外壳 v5.0.12 =================
  var PANEL = '[data-ede-v4]';
  var state = { booting: false, ok: false, failed: false, tries: 0 };

  function reportReady() {
    var fs = document.querySelectorAll('iframe');
    for (var i = 0; i < fs.length; i++) if (fs[i] && /sht_186/.test(fs[i].src || '')) return true;
    return false;
  }

  function fail(e) {
    // 失败只报一次，然后彻底停手（这是 v5.0.10 的关键修复：不再每 2 秒刷屏）
    state.booting = false;
    if (state.failed) return;
    state.failed = true;
    if (window.__EDE_WATCH__) { clearInterval(window.__EDE_WATCH__); window.__EDE_WATCH__ = null; }
    var msg = e && e.message ? e.message : String(e);
    try { console.error('[EDE v5.0.12] 启动失败，已停止重试：' + msg); } catch (x) {}
  }

  function boot(manual) {
    if (state.booting || state.failed) return;
    if (!manual && document.querySelector(PANEL)) return;
    state.booting = true;
    var p;
    try {
      p = MAIN({ fromConsole: !!manual });
    } catch (e) { fail(e); return; }
    if (p && typeof p.then === 'function') {
      p.then(function () {
        state.booting = false;
        state.ok = !!document.querySelector(PANEL);
      }, function (e) { fail(e); });
    } else {
      state.booting = false;
      state.ok = !!document.querySelector(PANEL);
    }
  }

  window.EDE_run = function () {
    // 手动再来一次：清掉失败标记，允许重试
    state.failed = false;
    boot(true);
  };
  window.__EDE_STATE__ = state;

  boot(false);

  // 看护：只在「已经成功挂载过」之后才管重挂，且失败立即退出
  if (!window.__EDE_WATCH__) {
    window.__EDE_WATCH__ = setInterval(function () {
      if (state.failed) { clearInterval(window.__EDE_WATCH__); window.__EDE_WATCH__ = null; return; }
      state.tries++;
      if (state.tries > 900) { clearInterval(window.__EDE_WATCH__); window.__EDE_WATCH__ = null; return; }
      if (!state.ok) return;                       // 从没挂上过就不瞎折腾
      if (document.querySelector(PANEL)) return;   // 还在，什么都不用做
      boot(false);                                 // 被清掉了，重挂一次
    }, 2000);
  }
  if (!window.__EDE_HOOK__) {
    window.__EDE_HOOK__ = true;
    window.addEventListener('hashchange', function () {
      if (state.failed) return;
      setTimeout(function () { if (!state.failed && state.ok) boot(false); }, 1500);
    });
  }

}();

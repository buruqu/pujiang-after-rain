/* 百联 ZX  ·  五楼试购
   从 shopping 看按键，从 makeOrder 看篮子与小票，从 shopFloor 看三维动画。
   金额取自本期陈列表，浏览器内模拟，无支付或下单接口。 */
var PJMarket = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // counter.js
  var counter_exports = {};
  __export(counter_exports, {
    shopFloor: () => shopFloor,
    shopping: () => shopping
  });

  // order.mjs
  // 一篮商品的状态。按柜位核对货号、价格、取货状态及最近一次小票。
  var limit = 4;
  var timings = Object.freeze({ drop: 0.54, opening: 0.39, scan: 1.51, tap: 1.13, feed: 0.86, carry: 0.86 });
  var local = () => globalThis.localStorage;
  function makeOrder(data, storageProvider = local, now = () => Date.now(), tab = storageProvider === local ? () => globalThis.sessionStorage : null) {
    const buf = Uint8Array.from(atob(data.keys), (c) => c.charCodeAt(0)), view = new DataView(buf.buffer);
    const stock = /* @__PURE__ */ new Map(), key = "pujiang.try.09." + data.layout;
    for (let k = 0; k < buf.length; k += 8) {
      const pid = view.getUint16(k, true), bay = buf[k + 3], v = buf[k + 2], sku = data.products[v];
      if (!sku || stock.has(pid) || !data.racks[bay]) throw Error("柜位和货签不匹配");
      stock.set(pid, {
        pid,
        sku: sku[0],
        name: sku[1],
        price: sku[2],
        shelf: data.racks[bay],
        bay,
        start: 3 * view.getUint16(k + 4, true),
        length: 3 * view.getUint16(k + 6, true)
      });
    }
    const good = (ids) => Array.isArray(ids) && ids.length <= limit && ids.every((id) => stock.has(id)) && new Set(ids).size === ids.length;
    const addUp = (ids) => ids.reduce((n, pid) => n + stock.get(pid).price, 0);
    let basket2 = [], ticket = null, waiting = false, saved = true, viewing = "walk", selected = 0, t = 0, lastScan = 0, rev = 0, clock = 0;
    let onEvent = () => {
    };
    const unique = () => stock.size;
    const readTicket = (x) => x && Number.isSafeInteger(x.number) && x.number > 0 && x.number < 1e8 && Number.isSafeInteger(x.at) && x.at > 0 && x.at < 864e13 && good(x.ids) && x.ids.length ? { number: x.number, ids: [...x.ids], at: x.at } : null;
    function restore(read) {
      if (!read) return false;
      try {
        const entry = read().getItem(key);
        if (entry == null) return false;
        const resume = JSON.parse(entry);
        if (resume?.layout === data.layout) {
          ticket = readTicket(resume.ticket);
          waiting = !!ticket && resume.waiting === true;
          if (!waiting && good(resume.basket)) basket2 = [...resume.basket];
        }
        return true;
      } catch {
        saved = false;
        return false;
      }
    }
    function store(writer, payload) {
      if (!writer) return false;
      try {
        writer().setItem(key, payload);
        return true;
      } catch {
        return false;
      }
    }
    function sync() {
      const state = JSON.stringify({ layout: data.layout, basket: basket2, ticket, waiting });
      saved = store(storageProvider, state);
      store(tab, state);
    }
    if (!restore(storageProvider) && restore(tab)) sync();
    function mode(m) {
      viewing = m;
      t = 0;
      clock++;
    }
    const atDesk = () => ["scan", "due", "tap", "feed", "ready", "carry"].includes(viewing);
    const busy = () => ["drop", "scan", "tap", "feed", "carry"].includes(viewing);
    const paid = () => ["feed", "ready", "carry", "receipt"].includes(viewing);
    const list = () => paid() ? ticket.ids : basket2;
    function push(id) {
      if (viewing !== "walk" || waiting || !stock.has(id) || basket2.includes(id)) return false;
      if (basket2.length >= limit) {
        onEvent("full");
        return false;
      }
      basket2 = [...basket2, id];
      selected = basket2.length - 1;
      rev++;
      mode("drop");
      sync();
      onEvent("drop", id);
      return true;
    }
    function see(wantReceipt = false) {
      if (!["walk", "basket", "receipt"].includes(viewing)) return false;
      const paper2 = wantReceipt || !basket2.length;
      if (paper2 && !ticket) return false;
      if (paper2 && viewing === "receipt" || !paper2 && viewing === "basket") {
        mode("walk");
        return true;
      }
      selected = 0;
      mode(paper2 ? "receipt" : "basket");
      onEvent("open");
      return true;
    }
    function shift(d) {
      if (!["basket", "receipt"].includes(viewing) || !list().length) return false;
      const n = list().length;
      selected = (selected + d + n) % n;
      clock++;
      onEvent("turn", list()[selected]);
      return true;
    }
    function putBack() {
      if (viewing !== "basket" || !basket2.length) return false;
      const pid = basket2[selected];
      basket2 = basket2.filter((x) => x !== pid);
      selected = Math.min(selected, Math.max(0, basket2.length - 1));
      rev++;
      clock++;
      if (!basket2.length) mode("walk");
      sync();
      onEvent("return", pid);
      return true;
    }
    function ring() {
      if (viewing !== "walk" || !(basket2.length || waiting)) return false;
      lastScan = 0;
      selected = 0;
      mode(waiting ? "ready" : "scan");
      onEvent(waiting ? "reclaim" : "begin");
      return true;
    }
    function accept() {
      if (viewing !== "due" || !basket2.length || lastScan !== basket2.length) return false;
      mode("tap");
      onEvent("tap");
      return true;
    }
    function take() {
      if (viewing === "receipt" && waiting) {
        waiting = false;
        sync();
        mode("walk");
        onEvent("take");
        return true;
      }
      if (viewing !== "ready") return false;
      waiting = false;
      sync();
      mode("carry");
      onEvent("take");
      return true;
    }
    function cancel() {
      if (["basket", "receipt", "scan", "due"].includes(viewing)) {
        lastScan = 0;
        mode("walk");
        onEvent("cancel");
        return true;
      }
      if (viewing === "ready") return take();
      return false;
    }
    function interrupted() {
      if (viewing !== "walk") {
        mode("walk");
        lastScan = 0;
      }
    }
    function tick(dt, fast = false) {
      if (!Number.isFinite(dt) || dt < 0) return;
      t += Math.min(dt, 0.158) * (fast ? 3.75 : 1);
      switch (viewing) {
        case "drop":
          if (t >= timings.drop) mode("walk");
          break;
        case "scan": {
          const n = basket2.length, passed = Math.max(0, (t - timings.opening) / timings.scan);
          while (lastScan < n && passed >= lastScan + 0.44) {
            lastScan++;
            clock++;
            onEvent("beep", basket2[lastScan - 1]);
          }
          if (passed >= n) {
            mode("due");
            onEvent("review");
          }
          break;
        }
        case "tap":
          if (t >= timings.tap) {
            ticket = { ids: [...basket2], number: (ticket?.number || 0) % 99999999 + 1, at: now() };
            waiting = true;
            basket2 = [];
            selected = 0;
            rev++;
            mode("feed");
            sync();
            onEvent("paid");
          }
          break;
        case "feed":
          if (t >= timings.feed) {
            mode("ready");
            onEvent("printed");
          }
          break;
        case "carry":
          if (t >= timings.carry) mode("walk");
          break;
      }
    }
    return {
      stock,
      key,
      unique,
      addUp,
      push,
      see,
      shift,
      putBack,
      ring,
      accept,
      take,
      cancel,
      interrupted,
      tick,
      listen(fn) {
        onEvent = fn;
      },
      get saved() {
        return saved;
      },
      get mode() {
        return viewing;
      },
      get time() {
        return t;
      },
      get waiting() {
        return waiting;
      },
      get cart() {
        return basket2;
      },
      get ids() {
        return list();
      },
      get ticket() {
        return ticket;
      },
      get selected() {
        return selected;
      },
      get amount() {
        return addUp(list());
      },
      get scanned() {
        return lastScan;
      },
      get billed() {
        return addUp(basket2.slice(0, lastScan));
      },
      get revision() {
        return rev;
      },
      get phase() {
        return clock;
      },
      get desk() {
        return atDesk();
      },
      get handling() {
        return viewing === "basket" || viewing === "receipt";
      },
      get paid() {
        return paid();
      },
      get animating() {
        return busy();
      }
    };
  }

  // cargo.mjs
  // 连接货架实例。拿走、退回或换楼层时，同步远近两套模型。
  function cargo(T, order) {
    const m = new T.Matrix4(), box = new T.Box3();
    const toFront = new T.Matrix4().makeRotationZ(-Math.PI / 2);
    let base = null, fine = null, slots = null, rev = -1, held = null, updates = 0, packCount = 0, hidden = [], changes = /* @__PURE__ */ new Set();
    const faces = /* @__PURE__ */ new Map();
    function sync(b, f) {
      const dirty = rev !== order.revision || base !== b || fine !== f;
      if (!dirty) return false;
      if (f !== fine) {
        fine = f;
        slots = null;
        changes.clear();
        faces.clear();
        held = null;
      }
      if (b !== base) {
        base = b;
        hidden = [];
      }
      const ids = order.cart;
      const edits = /* @__PURE__ */ new Set();
      for (const old of hidden) if (!ids.includes(old.pid)) {
        const index = base[old.bay].ob.geometry.index;
        index.array.set(old.restore, old.start);
        edits.add(index);
      }
      hidden = hidden.filter((q) => ids.includes(q.pid));
      if (base.length) {
        for (const pid of ids) if (!hidden.some((h) => h.pid === pid)) {
          const { start, length, bay } = order.stock.get(pid), index = base[bay].ob.geometry.index;
          const restore = index.array.slice(start, start + length);
          if (restore.length !== length) throw Error("柜面索引已失效");
          hidden.push({ pid, bay, start, restore });
          index.array.fill(0, start, start + length);
          edits.add(index);
        }
      }
      for (const g of edits) g.needsUpdate = true;
      rev = order.revision;
      return true;
    }
    function entry(id) {
      if (!id || !fine?.length || !order.stock.has(id)) return null;
      if (faces.has(id)) return faces.get(id);
      if (!slots) {
        slots = /* @__PURE__ */ new Map();
        for (const obj of fine) for (const group of obj.copies) for (const u of group.targets) {
          if (!order.stock.has(u.pid)) continue;
          let list = slots.get(u.pid);
          if (!list) {
            list = [];
            slots.set(u.pid, list);
          }
          list.push({ u, obj, row: group.row?.[1] || 0 });
        }
      }
      const links = slots.get(id);
      const ref = links?.find((i) => !i.u.insert)?.u;
      if (!ref) return null;
      const g = ref.ob.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox);
      const turn = order.stock.get(id).sku.startsWith("spine-");
      if (turn) box.applyMatrix4(toFront);
      const size = box.getSize(new T.Vector3()), center = box.getCenter(new T.Vector3());
      const align = new T.Matrix4().makeTranslation(-center.x, -center.y, -box.min.z);
      if (turn) align.multiply(toFront);
      const anchor = align.multiply(ref.matrix.clone().invert());
      for (const h of links) h.relative = new T.Matrix4().multiplyMatrices(anchor, h.u.matrix);
      const model = { id, size, links, ref, center, local: links.find((x) => x.u === ref).relative.clone().invert() };
      faces.set(id, model);
      return model;
    }
    function select(id) {
      const item = entry(id);
      if (!item || order.cart.includes(id)) return false;
      item.ref.ob.getMatrixAt(item.ref.ix, m);
      held = { id, matrix: m.clone().multiply(item.local) };
      return true;
    }
    function copy(r) {
      let n = 0;
      const skip = order.cart;
      r.references.length = 0;
      for (const c of r.copies) if (c.active) {
        const from = n;
        if (!skip.length || !c.targets.some((u) => skip.includes(u.pid))) {
          for (const u of c.targets) {
            u.ix = n / 16 + u.local;
            r.references.push(u);
          }
          r.ob.instanceMatrix.array.set(c.mem, n);
          n += c.mem.length;
        } else {
          let start = 0;
          for (const u of c.targets) {
            const end = u.local * 16;
            if (skip.includes(u.pid)) {
              r.ob.instanceMatrix.array.set(c.mem.subarray(start, end), n);
              n += end - start;
              start = end + 16;
              u.ix = -1;
            } else {
              u.ix = (n + end - start) / 16;
              r.references.push(u);
            }
          }
          r.ob.instanceMatrix.array.set(c.mem.subarray(start), n);
          n += c.mem.length - start;
        }
        if (r.ink) r.ink.array.fill(c.row[1], from / 16, n / 16);
      }
      r.onShelf = n / 16;
      r.ob.count = r.onShelf;
      r.needFrom = 0;
      if (n) changes.add(r);
    }
    function begin() {
      if (fine) for (const r of fine) r.ob.count = r.onShelf || 0;
      packCount = 0;
    }
    function place(id, matrix) {
      const item = entry(id);
      if (!item) return false;
      for (const h of item.links) {
        const r = h.obj, i = r.ob.count++;
        if (i >= r.ob.instanceMatrix.count) throw Error("商品展示槽数量不足");
        m.multiplyMatrices(matrix, h.relative);
        const indexed = r.ob.instanceMatrix.array, offset = i * 16;
        let different = !!r.ink && r.ink.array[i] !== h.row;
        for (let j = 0; j < 16 && !different; j++) different = indexed[offset + j] !== Math.fround(m.elements[j]);
        if (different) {
          r.ob.setMatrixAt(i, m);
          if (r.ink) r.ink.array[i] = h.row;
          if (!changes.has(r)) r.needFrom = i;
          changes.add(r);
        }
      }
      packCount++;
      return true;
    }
    function finish() {
      for (const r of changes) if (r.ob.count > 0) {
        const at = r.ob.instanceMatrix, start = r.needFrom, n = r.ob.count - start;
        at.clearUpdateRanges();
        at.addUpdateRange(start * 16, n * 16);
        at.needsUpdate = true;
        if (r.ink) {
          r.ink.clearUpdateRanges();
          r.ink.addUpdateRange(start, n);
          r.ink.needsUpdate = true;
        }
        updates++;
      }
      changes.clear();
    }
    function free() {
      fine = base = slots = null;
      rev = -1;
      held = null;
      changes.clear();
      faces.clear();
      hidden = [];
    }
    function info() {
      return {
        covered: hidden.map((x) => x.pid),
        gone: hidden.every((x) => base[x.bay].ob.geometry.index.array.subarray(x.start, x.start + x.restore.length).every((i) => !i)),
        inner: packCount,
        changes: updates,
        cached: faces.size,
        indexed: slots?.size || 0,
        attached: !!fine?.length
      };
    }
    return { sync, entry, select, copy, begin, place, finish, free, info, get attached() {
      return !!fine?.length;
    }, get held() {
      return held;
    } };
  }

  // ink.mjs
  // 绘制收银屏、小票、纸袋和纪念卡。
  var colors = { ink: "#102C54", blue: "#1746AA", sea: "#18A5A6", orange: "#F45538", manila: "#FCF7E8", dark: "#091E3C" };
  var { ink, blue, sea, orange, manila, dark } = colors;
  var white = "#FFFFFF";
  var mute = "#566884";
  var mint = "#52F5CF";
  var yen = (v) => "¥" + String(v);
  var pad = (n, l = 2) => String(n).padStart(l, "0");
  var no = (n) => "No. " + pad(n, 4);
  function print(c, face = "Microsoft YaHei") {
    const box = (x, y, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
    };
    const text = (msg, x, y, size, col = ink, weight = 700, align = "left", width, mono = false) => {
      c.font = weight + " " + size + "px " + (mono ? "Consolas," : "") + '"' + face + '", "PingFang SC", "Noto Sans CJK SC", Arial, sans-serif';
      c.textAlign = align;
      c.textBaseline = "middle";
      c.fillStyle = col;
      if (width) c.fillText(msg, x, y, width);
      else c.fillText(msg, x, y);
    };
    const circle = (x, y, r, col, line = 0) => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      if (line) {
        c.strokeStyle = col;
        c.lineWidth = line;
        c.stroke();
      } else {
        c.fillStyle = col;
        c.fill();
      }
    };
    const poly = (color, points) => {
      c.fillStyle = color;
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.closePath();
      c.fill();
    };
    const stroke = (color, w, ...points) => {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.stroke();
    };
    const dash = (x, y, w, color = ink) => {
      for (let i = x; i < x + w; i += 21) box(i, y, 11, 2.7, color);
    };
    const plane = (x, y, size, col = blue, accent = orange) => {
      c.save();
      c.translate(x, y);
      c.scale(size / 100, size / 100);
      poly(col, [[-51, -5], [48, -41], [-10, 6]]);
      poly(col, [[-5, 11], [48, -41], [20, 41]]);
      poly(accent, [[-13, 13], [1, 25], [-15, 39]]);
      c.restore();
    };
    const post = (x, y, w, h, bg = white) => {
      box(x, y, w, h, bg);
      for (let i = x - h; i < x + w; i += h * 4.7) {
        poly(blue, [[i, y + h], [i + h * 0.72, y], [i + h * 2.1, y], [i + h * 1.38, y + h]]);
        poly(orange, [[i + h * 2.35, y + h], [i + h * 3.07, y], [i + h * 4.45, y], [i + h * 3.73, y + h]]);
      }
    };
    return { box, text, circle, poly, stroke, dash, post, plane };
  }
  function bagArt(c, w, h) {
    const { box, circle, text, stroke, poly, post, plane } = print(c);
    const bg = "#F6F1DE";
    box(0, 0, w, h, bg);
    c.save();
    c.scale(w / 840, h / 900);
    post(0, 8, 840, 21, bg);
    circle(415, 431, 250, "#EC573C");
    circle(337, 331, 119, "#F57D51");
    c.save();
    c.beginPath();
    c.arc(415, 431, 250, 0, 7);
    c.clip();
    for (let k = 0; k < 13; k++) box(125, 425 + k * 18, 580, 4 + k * 0.6, bg);
    c.restore();
    let b = 100;
    for (let j = 0; j < 22; j++) {
      const ht = 17 + j * 59 % 83;
      box(b, 644 - ht, 24, ht, ink);
      for (let n = 0; n < ht / 25; n++) box(b + 6, 649 - ht + 15 * n, 5, 6, bg);
      b += 29;
    }
    poly(blue, [[166, 640], [203, 472], [221, 419], [243, 472], [277, 640]]);
    stroke(ink, 8, [222, 560], [222, 235]);
    circle(222, 327, 28, ink);
    circle(222, 431, 57, ink);
    circle(222, 431, 49, bg, 3);
    circle(210, 414, 10, orange);
    poly(ink, [[549, 620], [564, 311], [593, 297], [610, 618]]);
    poly(blue, [[609, 620], [628, 238], [652, 211], [704, 620]]);
    poly(bg, [[635, 283], [651, 269], [654, 327], [632, 333]]);
    stroke(bg, 6, [676, 574], [658, 363]);
    poly(ink, [[462, 585], [480, 433], [509, 418], [527, 622]]);
    plane(425, 406, 284, bg, ink);
    stroke(ink, 5, [257, 641], [667, 641]);
    for (const [i, k] of [[0, blue], [1, ink], [2, orange]]) {
      c.beginPath();
      c.moveTo(108, 652 + 11 * i);
      c.bezierCurveTo(279, 622 + 11 * i, 429, 706 + 11 * i, 727, 648 + 11 * i);
      c.lineWidth = 6;
      c.strokeStyle = k;
      c.stroke();
    }
    text("浦 江 来 信", 421, 749, 75, ink, 900, "center", 675);
    text("S H A N G H A I    /    P I E R   3 4 0", 420, 823, 25, blue, 800, "center");
    text("05", 94, 138, 61, blue, 900);
    text("F", 163, 131, 31, blue, 900);
    text("AIR  MAIL", 747, 144, 26, ink, 900, "right");
    post(0, 869, 840, 20, bg);
    c.restore();
  }
  function crest(c, w, h) {
    const { box, text, plane } = print(c);
    box(0, 0, w, h, manila);
    box(0, 0, h * 0.99, h, orange);
    plane(0.528 * h, 0.486 * h, 0.79 * h, white, white);
    text("浦江来信", h * 1.18, h * 0.49, h * 0.53, ink, 850, "left", w - h * 1.35);
  }
  function cardArt(c, w, h) {
    const { box, text, circle, plane, stroke } = print(c);
    box(0, 0, w, h, blue);
    for (let i = 0; i < 9; i++) circle(874, 55, 337 + i * 25, "#3974C6", 4);
    circle(788, 250, 168, orange);
    plane(798, 255, 269, manila, ink);
    text("浦江来信", 64, 100, 77, manila, 800);
    text("5F　纪念卡", 68, 192, 40, "#DAE9FF", 700);
    for (let i = 0; i < 3; i++) {
      c.strokeStyle = white;
      c.lineWidth = 11;
      c.lineCap = "round";
      c.beginPath();
      c.arc(53, 431, 58 + 30 * i, -0.73, 0.73);
      c.stroke();
    }
    text("模拟试购", 931, 511, 48, white, 850, "right");
  }
  function tillInk(c, w, h, o) {
    const { box, text, circle, plane, stroke, post } = print(c);
    c.save();
    c.scale(w / 1080, h / 640);
    const phase = o.mode, charged = ["feed", "ready", "carry"].includes(phase) || o.waiting;
    const active = o.desk || o.waiting, ids = o.waiting ? o.ticket.ids : o.ids;
    const amount2 = o.addUp(ids), line = phase === "scan" ? o.scanned : ids.length;
    const hi = charged ? mint : phase === "due" ? "#FFE796" : "#F8F8F5";
    box(0, 0, 1080, 640, dark);
    box(0, 0, 1080, 100, "#123769");
    plane(69, 52, 69, white, orange);
    text("浦江来信", 126, 52, 50, white, 800);
    text("5F　02", 1020, 53, 48, "#BCDEF9", 700, "right");
    if (!active) {
      if (!o.cart.length) {
        plane(540, 253, 167, "#E2F4FC", orange);
        text("欢迎光临", 540, 399, 81, white, 800, "center");
        text("请先挑一件喜欢的商品", 540, 537, 45, "#AAC1DD", 500, "center");
      } else {
        text("请把商品放上收银台", 540, 235, 72, white, 800, "center");
        text(ids.length + " 件", 77, 413, 59, "#B7CFF1", 700);
        text(yen(amount2), 999, 411, 139, mint, 800, "right");
        text("试购合计", 993, 565, 52, "#AFC3E0", 500, "right");
      }
    } else {
      const caption = charged ? "已结清" : phase === "tap" ? "正在感应" : phase === "due" ? "请确认合计" : "正在扫码";
      circle(82, 190, 15, hi);
      text(caption, 123, 190, 55, hi, 700);
      text(line + " / " + ids.length + " 件", 1002, 189, 55, "#DDEDFC", 700, "right");
      const title = phase === "scan" ? line ? o.stock.get(ids[line - 1]).name : "请稍候" : charged ? no(o.ticket.number) + "　谢谢惠顾" : phase === "tap" ? "五楼纪念卡" : "模拟结账";
      text(title, 75, 307, 59, "#C2D9F1", 600, "left", 929);
      box(76, 378, 924, 3, "#557399");
      text(phase === "scan" ? "小计" : "合计", 77, 503, 65, "#D3E7FE", 800);
      text(yen(phase === "scan" ? o.billed : amount2), 1006, 505, 157, hi, 900, "right", 680);
    }
    c.restore();
  }
  function cancellation(c, count) {
    if (count > 2) return;
    const { circle, box, plane, stroke, poly, text } = print(c);
    const base = 692, navy = "#214B7E", pale = "#A6BACE", cloud = "#FFFDF5";
    c.save();
    c.globalAlpha = 0.86;
    circle(477, base - 79, 84, "#F9DCCA");
    c.save();
    c.beginPath();
    c.arc(477, base - 79, 84, 0, 2 * Math.PI);
    c.clip();
    for (let k2 = 0; k2 < 6; k2++) box(370, base - 80 + k2 * 16, 204, 3, cloud);
    c.restore();
    for (let j = 0; j < 31; j++) {
      const x = 54 + j * 23, h = 12 + Math.floor((Math.sin((j + 0.324) * 78.233) + 1) * 15);
      box(x, base - h, 18, h, pale);
      for (let y = base - h + 5; y < base - 6; y += 8) box(x + 3, y, 9, 2, cloud);
    }
    const tx = 219, k = base - 173;
    stroke(navy, 3, [tx, base], [tx, k]);
    circle(tx, k + 42, 10, navy);
    circle(tx, k + 90, 22, navy);
    circle(tx, k + 90, 16, cloud, 2);
    for (const i of [-1, 0, 1]) stroke(navy, 5, [tx + i * 8, k + 99], [tx + i * 25, base]);
    poly(navy, [[566, base], [571, base - 103], [588, base - 114], [598, base]]);
    poly(blue, [[602, base], [614, k + 18], [624, k + 12], [643, base]]);
    poly(cloud, [[615, k + 37], [625, k + 32], [626, k + 53], [614, k + 56]]);
    stroke(navy, 3, [56, base], [763, base]);
    for (let j = 0; j < 3; j++) {
      c.lineWidth = 2.7;
      c.strokeStyle = j === 1 ? orange : navy;
      c.beginPath();
      c.moveTo(57, 701 + j * 8);
      c.bezierCurveTo(274, 678 + j * 8, 493, 745 + j * 8, 764, 701 + j * 8);
      c.stroke();
    }
    plane(419, base - 83, 121, navy, orange);
    if (count === 1) {
      text("南京东路 340 号", 54, 481, 28, navy, 700);
      text("S H A N G H A I", 765, 481, 26, navy, 700, "right");
    }
    c.restore();
  }
  function slipArt(c, w, h, arg) {
    const { o, receipt } = arg, rows = receipt ? o.ticket.ids : o.cart, base = receipt ? o.ticket : null;
    const { box, text, plane, circle, post, dash, stroke } = print(c);
    c.save();
    c.scale(w / 820, h / 1170);
    const cream = receipt ? "#FFFDF5" : "#FCF4DE", main = receipt ? ink : blue;
    box(0, 0, 820, 1170, cream);
    if (receipt) {
      box(0, 0, 820, 13, blue);
      box(0, 1151, 820, 15, blue);
    } else post(0, 0, 820, 19, cream);
    plane(104, 108, 112, main, orange);
    text(receipt ? "浦江来信" : "购物篮", 184, 108, 66, main, 900);
    text(receipt ? no(base.number) : rows.length + " / 4", 763, 109, 46, main, 800, "right");
    text("百联 ZX 五楼", 53, 208, 39, mute, 650);
    if (receipt) {
      let d = new Date(base.at);
      text([d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join(".") + "   " + pad(d.getHours()) + ":" + pad(d.getMinutes()), 766, 207, 35, mute, 650, "right", 420, true);
    } else text("南京东路 340 号", 764, 208, 37, mute, 650, "right");
    dash(47, 268, 724);
    for (let i = 0; i < 4; i++) {
      const y = 346 + i * 115, sel = i === o.selected;
      if (rows[i]) {
        const d = o.stock.get(rows[i]);
        if (sel && !receipt) {
          box(36, y - 50, 750, 102, blue);
          box(36, y - 50, 12, 102, orange);
        }
        if (sel && receipt) {
          circle(38, y, 7, orange);
        }
        const col = sel && !receipt ? white : main;
        text(d.name.replace(" · ", "　"), 65, y, 48, col, sel ? 820 : 650, "left", 532);
        text(yen(d.price), 755, y, 51, col, 800, "right", 155);
      } else if (!receipt) {
        text("空位", 66, y, 39, "#746D61", 520);
      }
      if (i !== 3 && (!receipt || i < rows.length - 1)) box(53, y + 56, 711, 2, receipt ? "#D8D6CE" : "#D8CEB3");
    }
    if (receipt) cancellation(c, rows.length);
    dash(47, 762, 724);
    text("合计", 58, 850, 56, main, 760);
    text(yen(o.addUp(rows)), 755, 850, 93, main, 900, "right");
    if (receipt) {
      text("试购纪念小票", 56, 984, 45, ink, 850);
      text("未扣款", 57, 1066, 37, mute, 600);
      let x = 260;
      for (let k = 0; k < 44; k++) {
        const size = 3 + 3 * ((k * 7 + base.number * k * k) % 3);
        if (x + size > 526) break;
        box(x, 1031, size, 69, ink);
        x += size + 4;
      }
      c.save();
      c.translate(663, 1019);
      c.rotate(-0.169);
      circle(0, 0, 101, orange, 8);
      circle(0, 0, 88, orange, 3);
      text("已结清", 0, -13, 46, orange, 950, "center", 153);
      text("5F  /  02", 0, 39, 29, orange, 900, "center");
      c.restore();
    } else {
      text("收银台", 55, 997, 47, blue, 790);
      text("新刊区", 758, 997, 47, blue, 790, "right");
      text("沿店内通道到中间的 02 号机", 54, 1082, 38, mute, 650, "left", 724);
      post(0, 1145, 820, 22, cream);
    }
    c.restore();
  }
  function littleSign(c, w, h) {
    const { box, plane, text, circle } = print(c);
    box(0, 0, w, h, blue);
    plane(h * 0.54, h * 0.53, h * 0.65, white, orange);
    text("收银台", h, h * 0.482, h * 0.53, white, 850, "left", w - h * 2.27);
    box(w - h, 0, h, h, manila);
    text("02", w - h * 0.5, h * 0.492, h * 0.51, ink, 900, "center");
  }

  // fixtures.mjs
  // 拼装 02 号机的实体，维护扫码灯、显示屏和袋口。
  var charcoal = "1e2938";
  var graphite = "3a4854";
  var boot = "121827";
  var steel = "a3b3bd";
  var satin = "d7dde0";
  var paper = "fff4d9";
  var brand = "1544a8";
  var cobalt = "1e5dc3";
  var royal = "103078";
  var copper = "d79845";
  var half = Math.PI / 2;
  var dock = { x: -2.95, y: 2.085, z: 16.834 };
  var bagX = -0.729;
  var bagY = -0.091;
  function counter({ panel, box, wire, frame, roundedFace, label: label2, facet, quad }) {
    panel(boot, 0, 0.046, 6e-3, 0.351, 0.198, 0.012, 0.031, 0);
    panel(graphite, 0, 0.046, 0.014, 0.351, 0.198, 0.012, 0.029, 0.24, 2e-3);
    panel(steel, 0, 0.046, 0.024, 0.326, 0.179, 0.011, 0.027, 0.58, 3e-3);
    panel(charcoal, 0, 0.046, 0.031, 0.318, 0.173, 0.011, 0.027, 0.12, 3e-3);
    panel(boot, 0, 0.057, 0.104, 0.09, 0.077, 0.159, 0.016);
    panel(graphite, 0, 0.055, 0.189, 0.104, 0.077, 0.123, 0.018, 0.14, 2e-3);
    wire(steel, [[-0.123, 0.041, 0.239], [0.123, 0.041, 0.239]], 0.027, 0.36, 18);
    frame(0, -4e-3, 0.334, -0.196, 0, 0, () => {
      roundedFace(steel, 0, 0.012, 0, 0.542, 0.063, 0.346, 0.027, 0.42, 35e-4);
      roundedFace(charcoal, 0, -4e-3, 0, 0.539, 0.045, 0.344, 0.025, 0.14, 3e-3);
      roundedFace(boot, 0, -0.026, 0, 0.53, 8e-3, 0.334, 0.022, 2, 1e-3);
      label2(0, -0.03055, 2e-3, 0.509, 0.3016, true);
      roundedFace("43647f", 6e-3, -0.0311, -0.157, 0.078, 1e-3, 3e-3, 1e-3, 0.4, 2e-4);
      for (let i = -1; i <= 1; i++) wire(i === 0 ? "81fce1" : "39557c", [[0.228 + i * 8e-3, -0.03, 0.157], [0.228 + i * 8e-3, -0.0314, 0.157]], 19e-4, i === 0 ? 3 : 0);
      for (const k of [-1, 1]) for (let i = 0; i < 10; i++) box("182130", k * 0.194, 0.044, 0.101 - 0.011 * i, 0.079, 185e-5, 5e-3);
    });
    panel(boot, -8e-3, -0.303, 9e-3, 0.457, 0.312, 0.015, 0.035, 0.06, 3e-3);
    panel(satin, -8e-3, -0.303, 0.021, 0.454, 0.31, 0.016, 0.033, 0.47, 4e-3);
    panel("304154", -8e-3, -0.303, 0.029, 0.445, 0.301, 0.011, 0.029, 0.12, 2e-3);
    panel("0c1525", -8e-3, -0.303, 0.035, 0.418, 0.278, 6e-3, 0.026, 2, 1e-3);
    panel("1c384e", -8e-3, -0.303, 0.038, 0.362, 0.219, 3e-3, 0.018, 2);
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      box(satin, -8e-3 + x * 0.171, -0.303 + y * 0.119, 0.0385, 0.04, 3e-3, 1e-3);
      box(satin, -8e-3 + x * 0.191, -0.303 + y * 0.102, 0.0385, 3e-3, 0.037, 1e-3);
    }
    for (let i = 0; i < 3; i++) {
      const rd = 0.012 + i * 8e-3;
      const pts = Array.from({ length: 14 }, (_, j) => [-0.011 + Math.sin((j / 13 - 0.5) * 1.72) * rd, -0.326 + Math.cos((j / 13 - 0.5) * 1.72) * rd, 0.0397]);
      wire("a2d9ed", pts, 11e-4, 0, 5);
    }
    wire("a2d9ed", [[-0.011, -0.325, 0.0394], [-0.011, -0.325, 0.0403]], 34e-4, 0, 12);
    for (let i = 0; i < 5; i++) panel("8ef8ed", 0.191, -0.264 - 0.019 * i, 0.039, 4e-3, 0.011, 15e-4, 12e-4, 3);
    for (let i = 0; i < 4; i++) panel("778798", -0.208, -0.17 - 0.047 * i, 0.035, 9e-3, 0.011, 3e-3, 3e-3, 0.35);
    const X = -0.379;
    panel(charcoal, X, -0.034, 0.013, 0.183, 0.226, 0.022, 0.026);
    panel("becbd3", X, -0.034, 0.097, 0.187, 0.236, 0.166, 0.024, 0.23, 4e-3);
    panel(graphite, X, -0.034, 0.177, 0.188, 0.234, 0.022, 0.022, 0.2, 3e-3);
    panel("303e50", X, -0.034, 0.189, 0.179, 0.227, 0.011, 0.018, 0.11, 3e-3);
    panel(boot, X, -0.077, 0.194, 0.151, 0.024, 6e-3, 7e-3);
    box(steel, X, -0.09, 0.198, 0.148, 2e-3, 4e-3, 0.74);
    panel("7ffdd3", X + 0.057, -0.119, 0.196, 0.032, 6e-3, 2e-3, 3e-3, 3);
    for (let i = 0; i < 7; i++) box("48596c", X, -0.153, 0.085 + i * 7e-3, 0.108, 16e-4, 25e-4);
    for (let i = 0; i < 6; i++) box("758b9b", X - 1e-3, -0.1516, 0.047 + i * 5e-3, 0.093, 23e-4, 13e-4);
    frame(0.393, 0.048, 0, 0, 0, -0.101, () => {
      panel(boot, 0, 0, 0.023, 0.174, 0.164, 0.046, 0.032, 0.08, 4e-3);
      panel(graphite, 0, 0, 0.047, 0.156, 0.147, 0.013, 0.03, 0.23);
      wire(charcoal, [[3e-3, 0.023, 0.048], [4e-3, 0.054, 0.123], [7e-3, 0.033, 0.215]], [0.023, 0.021, 0.027], 0.07, 14);
      frame(0, 2e-3, 0.204, 0.193, 0, 0, () => {
        roundedFace(charcoal, 0, 0.012, 0, 0.128, 0.107, 0.132, 0.029, 0.17, 3e-3);
        roundedFace(boot, 0, -0.037, 0, 0.123, 0.023, 0.126, 0.025, 0.12, 3e-3);
        roundedFace("362839", 0, -0.049, 0, 0.093, 6e-3, 0.087, 0.019, 2);
        roundedFace("d55243", 0, -0.053, 0, 0.067, 4e-3, 5e-3, 2e-3, 3, 2e-4);
      });
    });
    wire("273749", [[0.39, 0.12, 0.044], [0.349, 0.166, 0.019], [0.275, 0.164, 0.015], [0.221, 0.137, 0.011], [0.107, 0.136, 9e-3]], 4e-3, 0.03, 8);
    panel("214e76", -0.01, -0.482, 4e-3, 0.286, 0.016, 7e-3, 5e-3, 0.23);
    for (let k = -3; k <= 3; k++) panel("65dfd4", -0.01 + k * 0.034, -0.482, 86e-4, 0.027, 6e-3, 2e-3, 2e-3, 3);
  }
  function basket({ panel, box, roundedFace, wire, rim, seam, frame, label: label2 }) {
    const a = 0.477, b = 0.318, h = 0.164;
    panel(royal, 0, 0, 6e-3, a - 0.044, b - 0.042, 0.012, 0.023, 0, 2e-3);
    panel("123982", 0, 0, 0.012, a - 0.052, b - 0.053, 6e-3, 0.019);
    for (let i = -7; i < 8; i++) box(brand, i * 0.025, 0, 0.016, 6e-3, b - 0.071, 2e-3);
    for (const [x, y, heading, w, slots] of [[0, -b / 2, 0, a, 19], [0, b / 2, Math.PI, a, 19], [-a / 2, 0, -half, b, 12], [a / 2, 0, half, b, 12]]) {
      frame(x, y, 0, 0, 0, heading, () => {
        for (let i = 0; i <= slots; i++) {
          const cx = (i / slots - 0.5) * (w - 0.044);
          const px = cx * (1 - 0.038 / (w - 0.044));
          wire(i === 0 || i === slots ? royal : brand, [[px, 0.026, 0.011], [cx, 3e-3, h - 0.013]], 42e-4, 0.02, 7);
        }
        for (let j = 0; j < 4; j++) {
          let f = j / 4;
          box(j === 3 ? cobalt : brand, 0, 0.025 - f * 0.022, 0.016 + f * (h - 0.023), w - 0.075 + f * 0.053, 8e-3, j ? 8e-3 : 0.015);
        }
        for (const i of [-1, 1]) wire(brand, [[i * (w / 2 - 0.036), 0.031, 9e-3], [i * (w / 2 - 0.015), 0.013, h - 9e-3]], 0.012, 0.04, 8);
        if (w === a) {
          roundedFace(royal, 0, -5e-3, 0.098, 0.211, 0.01, 0.071, 7e-3);
          label2(0, -0.0108, 0.098, 0.198, 0.059);
          for (const i of [-1, 1]) {
            wire(steel, [[i * 0.078, 0, h - 6e-3], [i * 0.078, -0.014, h - 6e-3]], 9e-3, 0.45);
            wire(cobalt, [[i * 0.078, -0.012, h - 6e-3], [i * 0.078, -0.017, h - 6e-3]], 6e-3);
          }
        }
      });
    }
    for (const z of [h - 0.025, h - 2e-3]) {
      const rimPath = rim(0, 0, z, a, b, 0.022, 6);
      rimPath.push(rimPath[0]);
      wire(royal, rimPath, 65e-4, 0.08, 8);
    }
    const edge = rim(0, 0, h - 3e-3, a + 0.013, b + 0.013, 0.026, 6);
    seam(brand, edge, rim(0, 0, h - 0.028, a + 9e-3, b + 9e-3, 0.023, 6));
    const outside = rim(0, 0, h + 4e-3, a + 0.017, b + 0.017, 0.027, 6);
    const inside = rim(0, 0, h + 4e-3, a - 0.028, b - 0.028, 0.019, 6);
    seam(cobalt, edge, outside);
    seam(cobalt, outside, inside);
    seam(royal, inside, rim(0, 0, h - 0.02, a - 0.027, b - 0.027, 0.018, 6));
    for (const side of [-1, 1]) {
      const handle = [
        [-0.247, side * 0.035, 0.143],
        [-0.249, side * 0.129, 0.107],
        [-0.227, side * 0.17, 0.081],
        [-0.191, side * 0.171, 0.072],
        [0.191, side * 0.171, 0.072],
        [0.227, side * 0.17, 0.081],
        [0.249, side * 0.129, 0.107],
        [0.247, side * 0.035, 0.143]
      ];
      wire("061b37", handle, 72e-4, 0.1, 10);
      wire("29569b", [[-0.074, side * 0.171, 0.072], [0.074, side * 0.171, 0.072]], 0.01, 0.07, 12);
      for (const s of [-1, 1]) {
        wire(steel, [[s * 0.236, side * 0.035, 0.143], [s * 0.251, side * 0.035, 0.143]], 0.011, 0.52);
        wire("1c2e4c", [[s * 0.251, side * 0.035, 0.143], [s * 0.255, side * 0.035, 0.143]], 6e-3);
      }
    }
  }
  function packageBag({ box, facet, wire, quad, roundedFace, label: label2, panel }) {
    const w = 0.433, d = 0.301, h = 0.342, X = w / 2, Y = d / 2;
    box("c5b590", 0, 0, 3e-3, w, d, 6e-3);
    for (const sign of [-1, 1]) {
      const u = sign;
      facet("cbbb99", [u * X, -Y, 4e-3], [u * (X - 5e-3), -Y, h], [u * (X - 0.029), 0, h], [u * X, 0, 4e-3]);
      facet("dfd2ae", [u * (X - 0.029), 0, h], [u * (X - 6e-3), Y, h], [u * X, Y, 4e-3], [u * X, 0, 4e-3]);
      facet("b7a783", [u * (X - 0.024), 0, 0.03], [u * X, -Y, 4e-3], [u * X, Y, 4e-3], null);
      wire("baa27a", [[u * X, -Y, 5e-3], [u * (X - 5e-3), -Y, h]], 1e-3, 0, 6);
      const fy = -sign * Y;
      quad([-sign * X, fy, 4e-3], [sign * X, fy, 4e-3], [sign * (X - 5e-3), fy, h], [-sign * (X - 5e-3), fy, h]);
      box("d1bf97", 0, fy + sign * 2e-3, h - 0.021, w - 0.013, 2e-3, 0.04);
      box(paper, 0, fy, h - 2e-3, w - 0.011, 35e-4, 4e-3);
      const cord = [];
      for (let i = 0; i <= 28; i++) {
        const u2 = Math.PI * i / 28;
        cord.push([-0.093 * Math.cos(u2), fy + sign * (0.023 * Math.sin(u2) - 6e-3), h - 0.031 + 0.169 * Math.sin(u2)]);
      }
      wire(royal, cord, 46e-4, 0.05, 9);
      for (const r of [-1, 1]) {
        wire(copper, [[r * 0.093, fy + sign * 6e-3, h - 0.031], [r * 0.093, fy - sign * 6e-3, h - 0.031]], 9e-3, 0.63, 15);
        wire(royal, [[r * 0.093, fy + sign * 7e-3, h - 0.031], [r * 0.093, fy - sign * 7e-3, h - 0.031]], 53e-4, 0.05, 12);
      }
    }
  }
  function sheet({ quad, facet, box, frame }) {
    const w = 0.269, h = 0.384;
    function v(x, t) {
      return [x * w, -52e-4 * Math.sin(t * Math.PI) - 0.012 * Math.pow(1 - t, 5), h * (t - 0.5)];
    }
    for (let i = 0; i < 18; i++) {
      const a = i / 18, b = (i + 1) / 18;
      quad(v(-0.5, a), v(0.5, a), v(0.5, b), v(-0.5, b), 4, "ffffff", a, b);
    }
    for (let i = 0; i < 33; i++) {
      const j = i / 33 - 0.5;
      facet("f1e9d3", v(j, 0), v(j + 1 / 33, 0), v(j + 0.5 / 33, -65e-4), null);
    }
  }
  function token({ label: label2, roundedFace }) {
    roundedFace(steel, 0, 0, 0, 0.182, 4e-3, 0.112, 9e-3, 0.48);
    roundedFace(brand, 0, -2e-3, 0, 0.181, 15e-4, 0.111, 9e-3, 0.07);
    label2(0, -3e-3, 0, 0.173, 0.103);
  }
  function beacon({ roundedFace, label: label2, wire }) {
    roundedFace("142755", 0, 9e-3, 0, 0.741, 0.039, 0.184, 0.011, 0.21);
    roundedFace("b8d8ff", 0, -0.012, 0, 0.737, 0.013, 0.18, 8e-3, 3);
    label2(0, -0.019, 0, 0.722, 0.167, true);
    for (const x of [-0.238, 0.238]) wire("839cb4", [[x, 0.011, 0.084], [x, 0.011, 0.35]], 45e-4, 0.61, 8);
  }
  function fixtures(kit, scene) {
    const { model, ink: ink2, pool } = kit;
    let props = null, desk = null, paper2 = null;
    const visible = /* @__PURE__ */ new Set(), all = [];
    const place = (ob, m) => {
      ob.matrix.copy(m);
      ob.matrixWorldNeedsUpdate = true;
      ob.visible = true;
      visible.add(ob);
    };
    function add(ob) {
      scene.add(ob);
      all.push(ob);
      return ob;
    }
    function receipt() {
      if (!paper2) {
        const slip = ink2(820, 1170, slipArt, true);
        paper2 = { sheet: add(model("热敏纸 · 随身单据", sheet, slip)), slip };
      }
      return paper2;
    }
    function carry() {
      if (!props) {
        const bag = add(model("浦江来信 · 折边纸袋", packageBag, ink2(840, 900, bagArt)));
        props = {
          bag,
          basket: add(model("折叠提篮 · 05", basket, ink2(800, 240, crest))),
          get sheet() {
            return receipt().sheet;
          },
          get slip() {
            return receipt().slip;
          }
        };
      }
      return props;
    }
    function terminal() {
      if (desk) return desk;
      const display = ink2(1080, 640, tillInk, true);
      const beam = add(model("扫描光带", ({ box }) => {
        box("ff3753", 0, 0, 0, 0.344, 3e-3, 15e-4, 3);
        box("fff2d6", 0, 0, 1e-3, 0.34, 85e-5, 8e-4, 3);
      }));
      desk = {
        counter: add(model("收银 02 · 顾客屏", counter, display)),
        display,
        lamp: add(model("收银 02 · 灯牌", beacon, ink2(896, 208, littleSign))),
        shade: add(pool("终端阴影", 1.077, 0.526, 0.408)),
        trayShade: add(pool("读卡座阴影", 0.612, 0.43, 0.36)),
        beam,
        bagShade: add(pool("纸袋阴影", 0.636, 0.501, 0.358)),
        itemShade: add(pool("选品接触", 0.285, 0.213, 0.54)),
        card: add(model("浦江来信 · 纪念卡", token, ink2(768, 456, cardArt)))
      };
      return desk;
    }
    function off() {
      for (const ob of visible) ob.visible = false;
      visible.clear();
    }
    function clear() {
      off();
      for (const ob of all) ob.removeFromParent();
      kit.dispose();
      desk = props = paper2 = null;
    }
    return { carry, receipt, terminal, place, off, clear, count: () => [visible.size, all.length] };
  }

  // craft.mjs
  // 复用网格与材质。纸张折边和曲面由这里生成。
  var vertexShader = (
    /*glsl*/
    `
precision highp float;
in vec3 position,normal;
in vec2 uv;
in vec4 coat;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
out vec3 P,N;
out vec2 coord;
out vec4 pigment;
void main(){
 vec4 loc=modelMatrix*vec4(position,1.);
 mat3 b=mat3(modelMatrix);
 P=loc.xyz;N=b*(normal/max(vec3(.0000001),vec3(dot(b[0],b[0]),dot(b[1],b[1]),dot(b[2],b[2]))));
 pigment=coat;coord=uv;gl_Position=projectionMatrix*viewMatrix*loc;
}
`
  );
  var fragmentShader = (
    /*glsl*/
    `
precision highp float;
uniform vec3 cameraPosition;
uniform sampler2D label;
uniform float power;
in vec2 coord;
in vec4 pigment;
in vec3 P,N;
out vec4 outColor;
float sat(float x){return clamp(x,0.,1.);}
void main(){
 vec3 v=normalize(cameraPosition-P),n=normalize(N);
 if(dot(n,v)<0.) n=-n;
 vec3 R=reflect(-v,n);
 float mat=pigment.w;
 float metal=mat<1.5?sat(mat):0.;
 float coated=mat>1.55&&mat<2.45?1.:0.;
 float bright=mat>2.55&&mat<3.45?1.:0.;
 float lit=mat>4.5?1.:0.;
 vec3 diffuse=pigment.rgb;
 if(mat>3.5)diffuse*=texture(label,coord).rgb;
 float f=pow(1.-sat(dot(n,v)),4.);
 float a=sat(dot(n,normalize(vec3(.419,.58,.89))));
 float b=sat(dot(n,normalize(vec3(-.79,-.263,.73))));
 vec3 env=vec3(.777,.801,.827)+vec3(.166,.143,.129)*a+vec3(.13,.14,.15)*b;
 env+=n.z*vec3(.123,.12,.113);
 vec2 p=(R.xy+P.xy*.11)*vec2(1.,1.39);
 float fres=pow(sat(R.z*.5+.5),4.);
 float trim=pow(sat(dot(R,normalize(vec3(.397,-.364,.89)))),38.);
 float metalLight=.047+fres*.31+.51*trim+.142*pow(sat(1.-abs(p.y+.209)*2.),9.);
 float strip=(.39+.61*fres)*pow(sat(1.-abs(R.x*.194+R.z-.817)*2.3),14.);
 vec3 reflectance=vec3(.91,.956,1.)*((.014+.079*coated+.61*metal+.064*f)*strip
             +(.021+.063*coated+1.02*metal)*metalLight+f*(.157+.23*coated));
 vec3 c=diffuse*(env*(1.-.34*metal))+reflectance;
 if(mat>3.5)c=mix(diffuse*(.833+.045*n.z+.033*a)+.012*strip,diffuse*.962+vec3(.012,.017,.021)*strip,lit);
 c=mix(c,diffuse*power,bright);
 outColor=vec4(c,1.);
}

`
  );
  function workshop(T) {
    const o = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), n = new T.Vector3();
    const mat4 = new T.Matrix4(), q = new T.Quaternion(), euler = new T.Euler(), one = new T.Vector3(1, 1, 1);
    const neutral = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    neutral.needsUpdate = true;
    const resources = [];
    function ink2(w, h, draw, live = false) {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { alpha: false });
      const tex = new T.CanvasTexture(canvas);
      tex.minFilter = T.LinearMipmapLinearFilter;
      tex.magFilter = T.LinearFilter;
      tex.anisotropy = live ? 2 : 4;
      tex.generateMipmaps = true;
      const paint = (data) => {
        ctx.save();
        draw(ctx, w, h, data);
        ctx.restore();
        tex.needsUpdate = true;
      };
      resources.push(tex);
      if (!live) paint();
      return { tex, paint };
    }
    function model(name, draw, art = null) {
      const points = [], normals = [], materials = [], uvs = [], index = [];
      let current = new T.Matrix4();
      function point(p) {
        o.set(...p).applyMatrix4(current);
        points.push(o.x, o.y, o.z);
      }
      function facet(color, p0, p1, p2, p3, coat = 0, uv = null) {
        const pos = points.length / 3;
        const paint = typeof color === "number" ? color : parseInt(color, 16);
        const r = (paint >> 16 & 255) / 255, g = (paint >> 8 & 255) / 255, b1 = (paint & 255) / 255;
        a.set(...p1).sub(o.set(...p0));
        b.set(...p2).sub(o.set(...p0));
        n.crossVectors(a, b).normalize().transformDirection(current);
        const len = p3 ? 4 : 3;
        if (n.lengthSq() < 0.01) return;
        point(p0);
        point(p1);
        point(p2);
        if (p3) point(p3);
        for (let i = 0; i < len; i++) {
          materials.push(r, g, b1, coat);
          normals.push(n.x, n.y, n.z);
          uvs.push(uv ? uv[2 * i] : 0, uv ? uv[2 * i + 1] : 0);
        }
        index.push(pos, pos + 1, pos + 2);
        if (p3) index.push(pos, pos + 2, pos + 3);
      }
      function frame(x, y, z, rx, ry, rz, fn) {
        const old = current;
        current = old.clone().multiply(mat4.compose(o.set(x, y, z), q.setFromEuler(euler.set(rx, ry, rz, "ZYX")), one));
        fn();
        current = old;
      }
      function rim(cx, cy, z, w, d, r, count) {
        const list = [];
        r = Math.max(2e-5, Math.min(w / 2 - 1e-5, d / 2 - 1e-5, r));
        for (let i = 0; i < 4; i++) {
          const ax = (i === 1 || i === 2 ? -1 : 1) * (w / 2 - r), ay = (i >= 2 ? -1 : 1) * (d / 2 - r);
          for (let j = 0; j <= count; j++) {
            const theta = (i + j / count) * Math.PI / 2;
            list.push([cx + ax + r * Math.cos(theta), cy + ay + r * Math.sin(theta), z]);
          }
        }
        return list;
      }
      function seam(col, lower, upper, k = 0) {
        const len = upper.length;
        for (let i = 0; i < len; i++) {
          const j = (i + 1) % len;
          facet(col, lower[i], lower[j], upper[j], upper[i], k);
        }
      }
      function panel(col, x, y, z, w, d, h, rad = 2e-3, k = 0, cham = 65e-5) {
        const r = Math.min(rad, w * 0.499, d * 0.499), bevel = Math.min(cham, r * 0.817, h * 0.283);
        const steps = r > 0.011 ? 6 : r > 4e-3 ? 4 : r > 135e-5 ? 2 : 1;
        const face = (z2, inset = 0) => rim(x, y, z2, w - 2 * inset, d - 2 * inset, r - inset, steps);
        const bp = z - h / 2, tp = z + h / 2;
        const base = face(bp, bevel), top = face(tp, bevel);
        if (bevel > 1e-5) {
          const l = face(bp + bevel), u = face(tp - bevel);
          seam(col, base, l, k);
          seam(col, l, u, k);
          seam(col, u, top, k);
        } else seam(col, base, top, k);
        for (let i = 0; i < top.length; i++) {
          const j = (i + 1) % top.length;
          facet(col, [x, y, tp], top[i], top[j], null, k);
          facet(col, [x, y, bp], base[j], base[i], null, k);
        }
      }
      function box(col, x, y, z, w, d, h, k = 0) {
        const edge = (z2) => [[x - w / 2, y - d / 2, z2], [x + w / 2, y - d / 2, z2], [x + w / 2, y + d / 2, z2], [x - w / 2, y + d / 2, z2]];
        const t = edge(z + h / 2), u = edge(z - h / 2);
        seam(col, u, t, k);
        facet(col, ...t, k);
        facet(col, ...u, k);
      }
      function wire(col, path, r, k = 0, count = 10) {
        let side = new T.Vector3(), was = null;
        const z = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), tangent = new T.Vector3();
        for (let i = 0; i < path.length; i++) {
          const h = path[i], v0 = path[Math.max(i - 1, 0)], v1 = path[Math.min(i + 1, path.length - 1)];
          z.set(...v1).sub(tangent.set(...v0)).normalize();
          if (!i) {
            if (Math.abs(z.z) < 0.84) side.set(0, 0, 1);
            else side.set(1, 0, 0);
          }
          y.crossVectors(z, side).normalize();
          x.crossVectors(y, z).normalize();
          side.copy(x);
          const ring = [];
          for (let l = 0; l < count; l++) {
            const a2 = l * 2 * Math.PI / count, R = typeof r === "number" ? r : r[i];
            const p = tangent.set(...h).addScaledVector(x, Math.cos(a2) * R).addScaledVector(y, Math.sin(a2) * R);
            ring.push(p.toArray());
          }
          if (was) seam(col, was, ring, k);
          if (!i || i === path.length - 1) for (let j = 0; j < count; j++) facet(col, h, ring[j], ring[(j + 1) % count], null, k);
          was = ring;
        }
      }
      function quad(p0, p1, p2, p3, kind = 4, c = "ffffff", lo = 0, hi = 1) {
        facet(c, p0, p1, p2, p3, kind, [0, lo, 1, lo, 1, hi, 0, hi]);
      }
      function label2(x, y, z, w, h, light = false) {
        quad([x - w / 2, y, z - h / 2], [x + w / 2, y, z - h / 2], [x + w / 2, y, z + h / 2], [x - w / 2, y, z + h / 2], light ? 5 : 4);
      }
      function roundedFace(col, x, y, z, w, d, h, r, k = 0, b2 = 7e-4) {
        frame(x, y, z, Math.PI / 2, 0, 0, () => panel(col, 0, 0, 0, w, h, d, r, k, b2));
      }
      draw({ box, panel, frame, quad, label: label2, roundedFace, wire, facet, seam, rim });
      const shape = new T.BufferGeometry();
      for (const [name2, n2, arr] of [["position", 3, points], ["normal", 3, normals], ["uv", 2, uvs], ["coat", 4, materials]]) {
        shape.setAttribute(name2, new T.Float32BufferAttribute(arr, n2));
      }
      shape.setIndex(index);
      shape.computeBoundingSphere();
      const mat = new T.RawShaderMaterial({
        vertexShader,
        fragmentShader,
        glslVersion: T.GLSL3,
        side: T.DoubleSide,
        uniforms: { label: { value: art?.tex || neutral }, power: { value: 1 } }
      });
      const ob = new T.Mesh(shape, mat);
      ob.name = name;
      ob.matrixAutoUpdate = false;
      ob.frustumCulled = false;
      ob.visible = false;
      resources.push(shape, mat);
      return ob;
    }
    function pool(name, w, d, dark2 = 0.32) {
      const shape = new T.PlaneGeometry(w, d);
      const mat = new T.RawShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: `
    precision highp float;in vec2 uv;in vec3 position;out vec2 v;
    uniform mat4 modelViewMatrix,projectionMatrix;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;uniform float darkness;in vec2 v;out vec4 color;
    void main(){vec2 p=abs(v*2.-1.);float r=length(max(vec2(0.),p-vec2(.46,.391)));
     color=vec4(.037,.061,.103,(1.-smoothstep(.0,.532,r))*darkness);}`,
        uniforms: { darkness: { value: dark2 } },
        depthWrite: false,
        transparent: true,
        side: T.DoubleSide
      });
      const ob = new T.Mesh(shape, mat);
      ob.matrixAutoUpdate = false;
      ob.visible = false;
      ob.frustumCulled = false;
      ob.name = name;
      resources.push(shape, mat);
      return ob;
    }
    return { model, ink: ink2, pool, dispose() {
      for (const thing of resources) thing.dispose();
      resources.length = 0;
      neutral.dispose();
    } };
  }

  // shop.mjs
  // 屏幕前的实物运动。将商品从货架送到手中、扫描面板和袋口。
  var sat = (v) => Math.min(1, Math.max(0, v));
  var ease = (v) => {
    const a = sat(v);
    return a * a * (3 - 2 * a);
  };
  var PI = Math.PI;
  function shopFloor(T, scene, settings, handling, stats) {
    const order = makeOrder(window.PJBooks.shop), stock = cargo(T, order);
    const at = new T.Matrix4().makeRotationZ(PI).setPosition(dock.x, dock.y, dock.z);
    const vec = () => new T.Vector3(), quat = () => new T.Quaternion();
    const projection = new T.Matrix4(), framing = new T.Box3();
    let aim = null;
    const v = vec(), r = quat(), s = vec(), e = new T.Euler(), from = vec(), to = vec(), ra = quat(), rb = quat(), sa = vec(), sb = vec();
    const axis = new T.Vector3(0, 0, -1), eye = quat(), tmp = quat(), forward = vec();
    const pool = [];
    let cursor = 0;
    const next = () => {
      if (!pool[cursor]) pool.push(new T.Matrix4());
      return pool[cursor++];
    };
    const rel = (parent, x, y, z, scale = 1, rx = 0, ry = 0, rz = 0) => {
      const m = next().compose(v.set(x, y, z), r.setFromEuler(e.set(rx, ry, rz, "ZYX")), s.setScalar(scale));
      return parent ? m.premultiply(parent) : m;
    };
    function mix(a, b, k, arc = 0) {
      if (k <= 0) return a;
      if (k >= 1) return b;
      a.decompose(from, ra, sa);
      b.decompose(to, rb, sb);
      from.lerp(to, k);
      from.z += 4 * k * (1 - k) * arc;
      return next().compose(from, ra.slerp(rb, k), sa.lerp(sb, k));
    }
    let camera, aspect, tan, fit, kit, sceneProps, screen = "", stamp = "", blur = 0, roll = 0, pitch = 0, zoom = 1;
    let walking = 0, canShow = true, counterVisible = false, carried = 0;
    const info = stats.trial09 = { assets: 0, draws: 0, faces: 0, updates: 0, slip: 0 };
    const props = () => {
      if (!sceneProps) {
        kit = workshop(T);
        sceneProps = fixtures(kit, scene);
      }
      return sceneProps;
    };
    function clear() {
      sceneProps?.clear();
      sceneProps = kit = null;
      stamp = screen = "";
      info.assets = 0;
    }
    const reset = () => {
      roll = 0;
      pitch = 0;
      zoom = 1;
    };
    function turn(x, y) {
      roll += x * 2.12;
      pitch = Math.max(-1.03, Math.min(1.12, pitch + y * 1.67));
    }
    function magnify(amount2) {
      zoom = Math.min(1.18, Math.max(0.65, zoom * Math.exp(-Math.min(140, Math.max(-140, amount2)) * 159e-5)));
    }
    function place(ob, m) {
      props().place(ob, m);
      info.draws++;
      info.faces += ob.geometry.index.count / 3;
    }
    function hand(x, y, dist, size, tilt = 0, spin = 0, bank = 0, aim2 = true) {
      const px = x * aspect * tan, py = y * tan;
      v.set(px * dist, py * dist, -dist).applyMatrix4(camera.matrixWorld);
      r.copy(eye);
      if (aim2) r.multiply(tmp.setFromUnitVectors(axis, forward.set(px, py, -1).normalize()));
      r.multiply(tmp.setFromEuler(e.set(-PI / 2 + tilt, bank, spin, "XYZ")));
      return next().compose(v, r, s.setScalar(dist * tan * size));
    }
    function slot(base, i, item, bag = false) {
      const { x, y, z } = item.size;
      const scale = Math.min(1, (bag ? 0.161 : 0.188) / x, (bag ? 0.11 : 0.114) / y, (bag ? 0.304 : 0.286) / z);
      return rel(base, (i % 2 ? 1 : -1) * (bag ? 0.089 : 0.101), (i > 1 ? 1 : -1) * (bag ? 0.061 : 0.064), bag ? 9e-3 : 0.018, scale, 0, 0, i % 2 ? -0.016 : 0.016);
    }
    function packed(bag, ids) {
      for (let i = 0; i < ids.length; i++) {
        const part = stock.entry(ids[i]);
        if (part) stock.place(ids[i], slot(bag, i, part, true));
      }
    }
    function paper2(props2, receipt) {
      const tag = [+receipt, order.revision, order.selected].join("/");
      if (tag !== stamp) {
        props2.slip.paint({ o: order, receipt });
        stamp = tag;
        info.slip++;
      }
      return props2.sheet;
    }
    function ticketPrint() {
      if (order.mode !== "receipt" || order.waiting || !order.ticket) return false;
      const source = props().receipt();
      paper2(source, true);
      const link = document.createElement("a");
      link.download = "浦江来信-试购纪念-" + String(order.ticket.number).padStart(4, "0") + ".png";
      link.href = source.slip.tex.image.toDataURL("image/png");
      link.click();
      return true;
    }
    function overlay(ready) {
      const c = ready && stock.attached ? props().carry() : props().receipt(), receipt = order.mode === "receipt";
      const ids = order.ids, selected = ids[order.selected];
      const item = ready && stock.entry(selected);
      const p = ease(order.time / 0.246);
      blur = p;
      const nx = fit / aspect;
      const sheet2 = hand(item ? 0.583 * nx : 0, 0.041 - (1 - p) * 0.759, 0.365, 3.68 * fit, -0.016, 0.036, -0.041, false);
      place(paper2(c, receipt), sheet2);
      if (!item) return;
      const tray = hand(-0.548 * nx, -0.64 - (1 - p) * 0.41, 0.401, (receipt ? 0.985 : 1.54) * fit, receipt ? 0.078 : 0.444, -0.19, 9e-3);
      place(receipt ? c.bag : c.basket, tray);
      for (let i = 0; i < ids.length; i++) {
        const pid = ids[i], part = stock.entry(pid);
        if (!part) continue;
        const base = slot(tray, i, part, receipt);
        if (pid !== selected) {
          stock.place(pid, base);
          continue;
        }
        const dims = part.size;
        const mag = 0.677 * fit * zoom / Math.max(0.054, dims.z, dims.x * 0.93, dims.y * 0.95);
        const pos = hand(-0.525 * nx, 0.326, 0.333, mag, 0.103 + pitch, roll - 0.126, -0.015);
        pos.multiply(next().makeTranslation(0, 0, -dims.z * 0.5));
        stock.place(pid, mix(base, pos, p, 0.047));
      }
    }
    function hip(carry = false, lower = 0) {
      const angle = walking && settings.bob ? walking * 7.63 : 0;
      const sway = Math.sin(angle) * 9e-3, wave = Math.sin(angle * 0.5) * 0.011;
      const edge = Math.min(1, aspect / 1.32);
      return hand(0.759 + wave, -1.016 + sway - lower, 0.302, (carry ? 0.924 : 1.574) * edge, 0.524, -0.113, 0.033);
    }
    function travelling() {
      if (handling.held || !canShow) return;
      if (!order.cart.length) {
        if (carried && order.ticket?.number === carried && order.time < 3.94 && order.mode === "walk") {
          const bag = hip(true, ease((order.time - 3.11) / 0.83) * 0.742);
          place(props().carry().bag, bag);
          packed(bag, order.ticket.ids);
        } else carried = 0;
        return;
      }
      carried = 0;
      const c = props().carry();
      const transition = order.mode === "drop" ? ease(order.time / timings.drop) : 1;
      const basket2 = hip();
      place(c.basket, basket2);
      for (let i = 0; i < order.cart.length; i++) {
        const id = order.cart[i], item = stock.entry(id);
        if (!item) continue;
        let t = slot(basket2, i, item);
        if (transition < 1 && stock.held?.id === id) {
          const above = rel(t, 0, 0, 0.211);
          t = transition < 0.73 ? mix(stock.held.matrix, above, transition / 0.73, 0.12) : mix(above, t, ease((transition - 0.73) / 0.27));
        }
        stock.place(id, t);
      }
    }
    function register() {
      const d = props().terminal();
      const { mode, time } = order;
      place(d.counter, at);
      place(d.lamp, rel(at, -5e-3, -0.369, 1.286));
      place(d.shade, rel(at, -0.026, 0.011, 12e-4));
      place(d.trayShade, rel(at, -9e-3, -0.304, 15e-4));
      const state = [order.revision, mode, order.scanned, +order.waiting].join("/");
      if (state !== screen) {
        d.display.paint(order);
        screen = state;
        info.updates++;
      }
      if (!order.desk) return;
      const c = props().carry();
      const pick = mode === "carry" ? ease(time / timings.carry) : 0;
      const base = rel(at, bagX, bagY, 3e-3, 1, 0, 0, -0.09);
      const bag = mix(base, hip(true), pick, 0.145);
      if (pick < 0.22) place(d.bagShade, rel(at, bagX, bagY, 2e-3, 1 - pick * 4));
      place(c.bag, bag);
      if (mode !== "scan") packed(bag, order.ids);
      if (mode === "scan") {
        const opening = ease(time / timings.opening);
        const path = Math.max(0, (time - timings.opening) / timings.scan);
        const target = rel(at, 0.851, -0.079, 1e-3, 1, 0, 0, -0.029);
        const tray = mix(hip(), target, opening, 0.077);
        place(c.basket, tray);
        for (let i = 0; i < order.cart.length; i++) {
          const id = order.cart[i], item = stock.entry(id), t = sat(path - i);
          if (!item) continue;
          if (t >= 1) {
            stock.place(id, slot(bag, i, item, true));
            continue;
          }
          const home = slot(tray, i, item);
          if (t === 0) {
            stock.place(id, home);
            continue;
          }
          const h = item.size, mag = Math.min(1, 0.257 / h.z, 0.195 / h.x, 0.174 / h.y);
          const mid = rel(at, -8e-3, -0.31, 0.064, mag, 0, 0, 0.074);
          const rim = rel(base, -0.015, 0, 0.503, mag, 0, 0.078, -0.028);
          let pose;
          if (t < 0.36) pose = mix(home, mid, ease(t / 0.36), 0.423);
          else if (t < 0.546) pose = mid;
          else if (t < 0.822) pose = mix(mid, rim, ease((t - 0.546) / 0.276), 0.111);
          else pose = mix(rim, slot(base, i, item, true), ease((t - 0.822) / 0.178));
          stock.place(id, pose);
          if (t > 0.293 && t < 0.612) {
            place(d.itemShade, rel(at, -8e-3, -0.31, 0.0405, 0.72));
            place(d.beam, rel(at, -8e-3, -0.418, 0.065 + mag * h.z * ease((t - 0.325) / 0.237), Math.min(0.94, mag * h.x * 3.8 + 0.1)));
          }
        }
      }
      if (mode === "tap") {
        const t = time / timings.tap, k = ease(t / 0.367) * (1 - ease((t - 0.724) / 0.276));
        const pad2 = rel(at, -0.011, -0.303, 0.063, 1, -PI / 2, 0, -0.118);
        const wrist = hand(0.392, -1.318, 0.464, 3.68, 0.078, -0.11, 0.139);
        place(d.card, mix(wrist, pad2, k, 0.023));
        if (k > 0.82) place(d.itemShade, rel(at, -0.01, -0.303, 0.0408));
      }
      if (order.paid) {
        const feed = mode === "feed" ? ease(time / timings.feed) : 1;
        const start = rel(at, -0.379, -0.077 - 0.014 * feed, 0.196 + 0.095 * feed, 0.505, 0.144, 0, 0);
        start.scale(s.set(1, 1, Math.max(1e-3, feed)));
        const slide = ease(time / timings.carry * 1.892);
        const end = rel(bag, 0, -0.036, 0.217, 0.52, -0.055, 0.044, 0.06);
        if (mode !== "carry" || slide < 1) place(paper2(c, true), mix(start, end, mode === "carry" ? slide : 0, 0.175));
        if (mode === "carry") carried = order.ticket.number;
      }
    }
    function station(body) {
      return body.f === 5 && body.z > 14.14 && body.z < 19.93 && Math.hypot(body.x - dock.x, body.y - dock.y) < 15.7;
    }
    function draw(cam, body, secondary, ready) {
      sceneProps?.off();
      if (secondary) return;
      aim = null;
      if (ready && order.mode === "walk" && canShow && handling.bounds09) {
        projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        framing.copy(handling.bounds09).applyMatrix4(projection);
        const a = framing.min, b = framing.max;
        if (a.z > -1 && b.z < 1 && b.x - a.x < 1.52 && b.y - a.y < 1.64) aim = framing;
      }
      if (ready) stock.begin();
      counterVisible = station(body);
      cursor = 0;
      info.draws = info.faces = blur = 0;
      if (counterVisible || canShow && (order.handling || ready && (order.cart.length || carried))) {
        camera = cam;
        cam.getWorldQuaternion(eye);
        aspect = cam.aspect;
        tan = 1 / cam.projectionMatrix.elements[5];
        fit = Math.min(1, aspect / 1.168);
        if (counterVisible) register();
        if (!order.desk && canShow) {
          if (order.handling) {
            carried = 0;
            overlay(ready);
          } else if (ready) travelling();
        }
        info.assets = sceneProps?.count()[1] || 0;
        stats.objects += info.draws;
        stats.triangles += info.faces;
      } else if (sceneProps && !ready && !order.handling) clear();
      if (ready) stock.finish();
    }
    return {
      order,
      cargo: stock,
      station,
      draw,
      turn,
      magnify,
      reset,
      clear,
      ticketPrint,
      update(walk, on) {
        walking = walk;
        canShow = on;
      },
      get blur() {
        return blur;
      },
      get counter() {
        return counterVisible;
      },
      get frame() {
        return aim;
      }
    };
  }

  // counter-controls.mjs
  // 接收键鼠与按钮操作，安排步行、结算和取货，返回原来的漫游。
  var pi = Math.PI;
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var cartIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 9h20M3.6 9l1.55 9.2a1.6 1.6 0 0 0 1.6 1.3h10.5a1.6 1.6 0 0 0 1.6-1.3L20.4 9M6.7 9l3.2-5m7.4 5-3.2-5M9 13v3m6-3v3"/></svg>';
  var paperIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 21V3l3 1.5L12 3l4 1.5L19 3v18l-3-1.5-4 1.5-4-1.5zM8.5 8.5h7M8.5 12h7M8.5 15.5h3"/></svg>';
  var keycap = (v) => "<kbd>" + v + "</kbd>";
  var action = (code, key, text, cls = "") => '<button type="button" class="' + cls + '" data-buy="' + code + '">' + (key ? keycap(key) : "") + text + "</button>";
  var label = (name, price) => '<span class="good09"><b>' + name + "</b>" + (price ? "<em>¥" + price + "</em>" : "") + "</span>";
  var amount = (n) => "¥" + n;
  var canvasFocus = (el) => el.focus({ preventScroll: true });
  function contents(box, html) {
    if (box._html === html) return;
    box._html = html;
    box.innerHTML = html;
    box.hidden = !html;
  }
  function shopping(o, stop, settling, refresh) {
    const { $, nav, view, snd, flags, say, esc } = o, cam = nav.body, shop = view.shop, order = shop.order, hand = view.sample08;
    const hud = $("hud"), surface = $("street"), row = $("cash09"), tab = $("tab09"), hint = $("hint"), toast = $("toast");
    const station = o.model.hot.find((h) => h.id === "BOOK-COUNTER");
    const pin = { ...nav.actTarget(station), name: "收银台 02", p: [dock.x, 3.37], yaw: pi, pitch: -0.275 };
    const item = () => order.stock.get(view.stats.sample08.focus);
    const linked = () => view.stats.merchandise.on && shop.cargo.attached;
    const cover = $("crossing");
    const changing = () => !!view.stats.retarget09 || !!cover && !cover.hidden;
    const corners = $("aim09");
    let boxCSS = "";
    function mark() {
      const b = shop.frame;
      if (!b || !allowed() || queue || order.mode !== "walk" || hand.held) {
        if (!corners.hidden) corners.hidden = true;
        return;
      }
      const pct = (k) => Math.round(k * 5e3) / 100 + "%";
      const css = "left:" + pct(1 + b.min.x) + ";top:" + pct(1 - b.max.y) + ";width:" + pct(b.max.x - b.min.x) + ";height:" + pct(b.max.y - b.min.y);
      if (boxCSS !== css) {
        boxCSS = css;
        corners.style.cssText = css;
      }
      if (corners.hidden) corners.hidden = false;
    }
    let queue = false;
    function allowed() {
      return flags.entered && !flags.session && !flags.rest && !flags.clean && !changing() && !o.active() && !nav.busy() && !o.machine.live && !o.film?.reel?.active && !o.addon?.rec?.current && !o.studio?.travel;
    }
    function counter2() {
      if (cam.f !== 5 || cam.y < 2.613) return false;
      const dx = dock.x - cam.x, dy = dock.y - cam.y, d = Math.hypot(dx, dy);
      return d <= 2.28 && dx * Math.sin(cam.yaw) + dy * Math.cos(cam.yaw) > 0.789 * d && cam.pitch < 0.341;
    }
    const exact = () => cam.f === 5 && Math.hypot(cam.x - pin.p[0], cam.y - pin.p[1]) < 0.14 && Math.cos(cam.yaw) < -0.992 && Math.abs(cam.pitch - pin.pitch) < 0.078;
    function hush() {
      hint.hidden = toast.hidden = true;
      stop();
      hand.cancel();
    }
    function interrupt() {
      queue = false;
      corners.hidden = true;
      if (order.mode !== "walk") {
        order.interrupted();
        shop.reset();
      }
      shop.update(0, false);
      contents(row, "");
      contents(tab, "");
      hud.classList.remove("shop09", "hands09");
    }
    function ring() {
      if (!counter2() || !allowed() || order.mode !== "walk" || !linked() && !order.waiting) return false;
      hush();
      view.settings.zoom = 1;
      o.saveStamp(o.sf(station.zone), true);
      return order.ring();
    }
    function checkout() {
      if (!(order.cart.length || order.waiting) || !["walk", "basket"].includes(order.mode)) return false;
      hush();
      order.cancel();
      view.settings.zoom = 1;
      if (exact() && !settling()) {
        if (!ring()) say("货架正在准备中，稍后按 E 再试");
      } else {
        o.go({ ...pin, onArrival() {
          queue = true;
          toast.hidden = true;
        } }, "去收银台");
      }
      return true;
    }
    function add() {
      const it = item();
      if (order.waiting || !hand.available || !it || !linked() || order.mode !== "walk") return false;
      if (shop.cargo.select(it.pid) && order.push(it.pid)) hush();
      return true;
    }
    function open(paper2) {
      if (!paper2 && !order.cart.length && !order.ticket) {
        say("对准五楼货架上的商品，按 E 放入购物篮");
        return true;
      }
      if (paper2 && !order.ticket) return false;
      hush();
      shop.reset();
      order.see(paper2);
      return true;
    }
    function act(code) {
      if (!allowed()) return false;
      const m = order.mode;
      let used = true;
      if (queue) {
        if (["Escape", "KeyX"].includes(code)) queue = false;
      } else if (order.animating) {
        if (m === "scan" && (code === "Escape" || code === "KeyX")) order.cancel();
      } else if (m === "due") {
        if (code === "KeyE") order.accept();
        else if (code === "Escape" || code === "KeyX") order.cancel();
      } else if (m === "ready") {
        if (code === "KeyE" || code === "Escape") order.take();
      } else if (order.handling) {
        if (code === "KeyQ" || code === "Escape" || m === "receipt" && code === "KeyI") order.cancel();
        else if (code === "KeyI" && order.ticket) open(true);
        else if (code === "ArrowLeft" || code === "ArrowUp") {
          shop.reset();
          order.shift(-1);
        } else if (code === "ArrowRight" || code === "ArrowDown") {
          shop.reset();
          order.shift(1);
        } else if (m === "basket" && code === "KeyX") {
          shop.reset();
          order.putBack();
        } else if (m === "basket" && code === "Enter") checkout();
        else if (order.waiting && code === "KeyE") order.take();
        else if (code === "KeyP" && shop.ticketPrint()) say("已生成纪念小票", 1400);
      } else if (code === "KeyQ") used = open(false);
      else if (code === "KeyI") used = open(true);
      else if (code === "Enter") used = checkout();
      else if (code === "KeyE") {
        if (counter2() && (order.cart.length || order.waiting)) used = checkout();
        else if (order.waiting && item()) used = open(true);
        else used = add();
      } else used = false;
      if (used) {
        canvasFocus(surface);
        o.refresh();
        refresh();
      }
      return used;
    }
    const limited = () => queue || order.mode !== "walk";
    const hasShop = () => order.cart.length || order.ticket || cam.f === 5;
    function key(e) {
      if (!flags.session && changing() && ["KeyX", "KeyE", "KeyI", "KeyQ", "Enter", "NumpadEnter"].includes(e.code)) {
        return !e.target?.closest?.("button") || e.code.startsWith("Key");
      }
      if (!allowed() || !hasShop()) return false;
      let code = e.code;
      if (code === "NumpadEnter") code = "Enter";
      if ((code === "Enter" || code === "Space") && e.target?.closest?.("button")) return false;
      if (code === "KeyV" || code === "Tab") return false;
      if (!limited() && !["KeyQ", "KeyI", "KeyE", "Enter"].includes(code)) return false;
      if (e.repeat) return limited() || !["KeyE", "Enter"].includes(code) || !!item() || !!order.cart.length;
      return act(code);
    }
    function tap() {
      if (!flags.session && changing()) return true;
      if (!allowed()) return false;
      if (limited()) {
        if (order.mode === "ready") act("KeyE");
        return true;
      }
      if (counter2() && (order.cart.length || order.waiting)) {
        act("KeyE");
        return true;
      }
      return false;
    }
    function pan(x, y) {
      if (!limited()) return false;
      if (order.handling) {
        shop.turn(x, y);
        o.refresh();
      }
      return true;
    }
    function wheel(y) {
      if (!limited()) return false;
      if (order.handling) {
        shop.magnify(y);
        o.refresh();
      }
      return true;
    }
    function click(e) {
      const k = e.target.closest("[data-buy]")?.dataset.buy;
      if (!k || !allowed()) return;
      e.stopPropagation();
      e.preventDefault();
      if (k === "inspect" && !limited()) $("touch08").click();
      else act(k);
    }
    row.addEventListener("click", click);
    tab.addEventListener("click", click);
    function advance(dt) {
      if (changing()) return;
      const m = order.mode, phase = order.phase;
      if (queue && !settling() && !o.active()) {
        queue = false;
        if (!ring()) say("对准 02 号机，按 E 开始扫码");
        o.refresh();
      }
      order.tick(dt, reduced);
      if (m !== order.mode || phase !== order.phase) {
        o.refresh();
        refresh();
      }
      shop.update(nav.moving ? nav.walking : 0, !flags.clean && !o.machine.live && !o.film?.reel?.active && !o.addon?.rec?.current && !o.studio?.travel);
    }
    function info(hot, eligible) {
      const m = order.mode, lock = limited(), on = eligible && allowed() && hasShop(), basket2 = order.cart;
      const n = basket2.length, sum = order.addUp(basket2), active = order.handling;
      const ready = counter2(), look = hand.available && item();
      let actions = "", top = "";
      if (on) {
        if (queue) actions = label("正在走近收银台") + action("Escape", "Esc", "停下");
        else if (active) {
          const ids = order.ids, goods = order.stock.get(ids[order.selected]);
          if (ids.length > 1) actions += action("ArrowLeft", "←", "上一件");
          actions += label(esc(goods.name), goods.price);
          if (ids.length > 1) actions += action("ArrowRight", "→", "下一件");
          if (m === "basket") actions += action("KeyX", "X", "放回") + action("Enter", "回车", "去收银", "buy09");
          if (m === "receipt") actions += order.waiting ? action("KeyE", "E", "提走纸袋", "buy09") : action("KeyP", "P", "保存小票", "buy09");
          actions += action("KeyQ", "Q", "收起");
        } else if (m === "drop") {
          const it = order.stock.get(basket2[n - 1]);
          actions = label(esc(it.name), it.price) + '<span class="ok09">已放入篮中</span>';
        } else if (m === "scan") actions = label("正在扫码　" + order.scanned + " / " + n) + action("KeyX", "X", "取消");
        else if (m === "due") actions = action("KeyX", "X", "取消") + action("KeyE", "E", "确认试购　" + amount(sum), "buy09") + '<span class="fine09">不扣款</span>';
        else if (m === "tap") actions = label("纪念卡感应中");
        else if (m === "feed") actions = label("正在打印小票");
        else if (m === "ready") actions = label("试购完成") + action("KeyE", "E", "提走纸袋", "buy09");
        else if (m === "carry") actions = label("已取货　·　I 查看小票");
        else {
          if (n) {
            top = action("KeyQ", "Q", cartIcon + n + " / " + limit + "　" + amount(sum)) + action("Enter", "回车", "去收银", "walk09");
          } else if (order.ticket) {
            top = action("KeyI", "I", paperIcon + (order.waiting ? "领取纸袋" : "我的小票"));
          }
          if (ready && (n || order.waiting)) actions = action("KeyE", "E", order.waiting ? "领取纸袋" : "开始扫码", "buy09");
          else if (look) {
            actions = label(esc(look.name), look.price) + action("inspect", "X", hand.held ? "放回货架" : "拿起看看");
            if (order.waiting) actions += action("KeyI", "I", "先取纸袋", "buy09");
            else if (n >= limit) actions += action("KeyQ", "Q", "篮满了", "buy09");
            else actions += action("KeyE", "E", "放进篮子", "buy09");
            if (hand.held) actions += '<span class="fine09">鼠标旋转 · 滚轮缩放</span>';
          }
        }
        if (!order.saved && (top || actions)) top += '<span class="fine09">仅本次保存</span>';
      }
      contents(tab, top);
      contents(row, actions);
      if (actions) hint.hidden = true;
      const replace = !!actions;
      hud.classList.toggle("shop09", replace);
      hud.classList.toggle("hands09", on && lock);
      if (replace) $("touch08").hidden = true;
      return replace;
    }
    order.listen((event, id) => {
      const note = (freq, amp, wait, len, timbre) => snd.note(freq, amp, wait, len, timbre);
      if (event === "full") say("篮子最多放四件，按 Q 可以整理", 1690);
      if (event === "drop") {
        note(278, 0.031, 0, 0.063, "triangle");
        note(551, 0.033, 0.047, 0.153);
      }
      if (event === "open") note(580, 0.032, 0, 0.17);
      if (event === "turn") note(461, 0.034, 0, 0.078, "triangle");
      if (event === "return") {
        note(418, 0.047, 0, 0.122);
        note(312, 0.026, 0.049, 0.124);
        say("已放回 " + order.stock.get(id).shelf + " 货架", 1390);
      }
      if (event === "begin") note(529, 0.056, 0, 0.098);
      if (event === "beep") {
        note(1616, 0.054, 0, 0.098);
        note(3263, 6e-3, 7e-3, 0.06);
      }
      if (event === "tap") note(674, 0.046, 0.153, 0.11);
      if (event === "paid") {
        note(698, 0.061, 0, 0.21);
        note(1046, 0.054, 0.114, 0.32);
        note(1319, 0.033, 0.197, 0.36);
      }
      if (event === "printed") note(280, 0.029, 0, 0.109, "triangle");
      if (event === "take") {
        note(704, 0.054, 0, 0.16);
        note(881, 0.045, 0.076, 0.224);
        say("按 I 可以再看小票和买到的商品", 2400);
      }
    });
    return {
      key,
      advance,
      tap,
      pan,
      wheel,
      info,
      mark,
      interrupt,
      checkout,
      get changing() {
        return changing();
      },
      get locked() {
        return limited();
      },
      get animating() {
        return queue || order.animating || order.handling && order.time < 0.278;
      }
    };
  }
  return __toCommonJS(counter_exports);
})();

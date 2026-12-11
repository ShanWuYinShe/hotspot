// 浏览器侧：压图文字的「懒加载预热」。
//
// 为什么需要：门禁要测的是**真实照片**上的文字，但应用的路由滚动 owner 是内容列元素，
// 不是 window —— 旧版门禁执行 window.scrollTo(0, document.body.scrollHeight) 对只读 body 无效
// （实测 body.scrollHeight 恒等于视口高度），折叠区图片永远不会进视口、不会加载，
// 探针随后把它们的压图文字记为 skip=no-image（**假阴性**：看起来「页面没有压图文字」）。
//
// 做法：找到真正的滚动容器，按视口 3/4 步长扫到底（每步 120ms 让 IntersectionObserver 反应），
// 再轮询等候选卡片里的 <img> 收敛（naturalWidth>0，最多 4.5s），最后回到顶部。
// 返回：{ scroller, height, imgs, loaded } 供日志核对。
(async () => {
  var out = { scroller: null, height: 0, imgs: 0, loaded: 0, error: null };
  try {
    var cands = [];
    var all = document.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var cs = getComputedStyle(el);
      if (!/(auto|scroll)/.test(cs.overflowY)) continue;
      if (el.scrollHeight > el.clientHeight + 40) cands.push(el);
    }
    if (cands.length) {
      cands.sort(function (a, b) { return b.scrollHeight - a.scrollHeight; });
    }
    var sc = cands.length ? cands[0] : (document.scrollingElement || document.documentElement);
    out.scroller = sc.tagName + (sc.id ? '#' + sc.id : '') + (typeof sc.className === 'string' ? '.' + sc.className.split(' ')[0] : '');
    out.height = sc.scrollHeight;
    var step = Math.max(200, Math.round(sc.clientHeight * 0.75));
    for (var y = 0; y <= out.height; y += step) {
      sc.scrollTop = y;
      await new Promise(function (r) { setTimeout(r, 120); });
    }
    var collect = function () {
      var host = document.querySelectorAll('[data-overlay-text]');
      var set = [];
      for (var k = 0; k < host.length; k++) {
        var art = host[k].closest ? host[k].closest('article') : null;
        if (!art) continue;
        var list = art.querySelectorAll('img');
        for (var q = 0; q < list.length; q++) if (set.indexOf(list[q]) < 0) set.push(list[q]);
      }
      return set;
    };
    var t0 = Date.now();
    while (Date.now() - t0 < 4500) {
      var list = collect();
      var pending = 0;
      for (var p = 0; p < list.length; p++) if (!list[p].complete || !list[p].naturalWidth) pending++;
      if (!pending) break;
      await new Promise(function (r) { setTimeout(r, 200); });
    }
    sc.scrollTop = 0;
    await new Promise(function (r) { setTimeout(r, 300); });
    var finalList = collect();
    out.imgs = finalList.length;
    out.loaded = finalList.filter(function (img) { return img.naturalWidth > 0; }).length;
    return JSON.stringify(out);
  } catch (err) {
    out.error = String(err && err.message ? err.message : err);
    return JSON.stringify(out);
  }
})()

/* Cảnh báo khoảng cách tới ô tô phía trước. Mọi xử lý hình ảnh chạy ngay trên máy. */
(function () {
  "use strict";

  // Bề ngang xe GIẢ ĐỊNH (m), dùng chung cho cả ba loại: bộ nhận dạng hay nhầm xe con ở xa
  // thành xe tải. Với xe tải thật (rộng hơn) số đo sẽ NGẮN hơn thật, tức cảnh báo sớm.
  var RONG_XE = { car: 1.8, truck: 1.8, bus: 1.8 };
  var MAX_TUOI_DO = 1200;   // ms: quá hạn này số đo bị xoá
  var MAX_TUOI_GPS = 3000;  // ms
  var DIEM_TOI_THIEU = 0.45;

  /* ---------- Phần tính toán thuần (kiểm thử được) ---------- */
  function nguongTheoToc(kmh, ng) {
    var v = Math.round(kmh);
    if (v < ng.tocDoTu) return null;
    for (var i = 0; i < ng.bang.length; i++) if (v <= ng.bang[i].den) return ng.bang[i].m;
    return null;
  }
  // fRel = tiêu cự (pixel) / bề ngang khung hình
  function khoangCach(rongXe, wPx, rongKhung, fRel) { return fRel * rongKhung * rongXe / wPx; }
  function tinhFRel(dThat, rongXe, wPx, rongKhung) { return dThat * wPx / (rongXe * rongKhung); }
  // Xe cùng làn: tâm khung nằm ở giữa hình; chọn xe to nhất (gần nhất).
  function chonXe(ds, rongKhung) {
    var chon = null;
    ds.forEach(function (o) {
      if (!RONG_XE[o.cls] || o.score < DIEM_TOI_THIEU) return;
      var tam = (o.x + o.w / 2) / rongKhung;
      if (tam < 0.36 || tam > 0.64) return;
      if (!chon || o.w > chon.w) chon = o;
    });
    return chon;
  }
  function trungVi(a) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    var g = Math.floor(s.length / 2);
    return s.length % 2 ? s[g] : (s[g - 1] + s[g]) / 2;
  }
  /* Quyết định nội dung màn hình từ trạng thái đo. */
  function danhGia(tt, ng) {
    if (tt.loi) return { muc: "khong", so: null, chu: tt.loi };
    if (!tt.fRel) return { muc: "khong", so: null, chu: "Chưa hiệu chỉnh" };
    if (tt.ratGan) return { muc: tt.kmh === null || tt.kmh >= 5 ? "nguy" : "khong", so: null, chu: "XE RẤT GẦN" };
    if (tt.d === null) return { muc: "khong", so: null, chu: "Không thấy xe phía trước" };
    if (tt.kmh === null) return { muc: "khong", so: tt.d, chu: "Mất GPS – không cảnh báo được" };
    var n = nguongTheoToc(tt.kmh, ng);
    if (n === null) {
      return { muc: "thuong", so: tt.d, chu: Math.round(tt.kmh) < ng.tocDoTu ?
        "Dưới " + ng.tocDoTu + " km/h: không có mức quy định" : "Ngoài bảng quy định" };
    }
    if (tt.d < n) return { muc: "nguy", so: tt.d, chu: "QUÁ GẦN – tối thiểu " + n + " m" };
    return { muc: "thuong", so: tt.d, chu: "Tối thiểu " + n + " m" };
  }

  var LOI = { nguongTheoToc: nguongTheoToc, khoangCach: khoangCach, tinhFRel: tinhFRel,
    chonXe: chonXe, trungVi: trungVi, danhGia: danhGia, RONG_XE: RONG_XE };
  if (typeof module !== "undefined") { module.exports = LOI; return; }

  /* ---------- Phần chạy trên máy ---------- */
  var $ = function (id) { return document.getElementById(id); };
  var video = $("video");
  var thuNghiem = /[?&]thu=1/.test(location.search);
  var model = null, stream = null, am = null, khoa = null, dangChay = false;
  var fRel = null;
  try { fRel = parseFloat(localStorage.getItem("fRel")) || null; } catch (e) {}
  var mau = [], lucThayXe = 0, lucDo = 0, xeCuoi = null, ratGan = false;
  var gpsKmh = null, lucGps = 0, lanCat = 0, lucKeu = 0, loiCamera = null;
  var cv = document.createElement("canvas");

  function hienTrangThai(s) { $("trangthai").textContent = s; }

  function napModel() {
    if (model) return Promise.resolve();
    if (!window.cocoSsd) return Promise.reject(new Error("Không tải được thư viện (kiểm tra mạng)"));
    hienTrangThai("Đang tải bộ nhận dạng…");
    return cocoSsd.load({ base: "lite_mobilenet_v2" }).then(function (m) { model = m; hienTrangThai(""); });
  }

  function moCamera() {
    if (thuNghiem && video.src) return video.play();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
      return Promise.reject(new Error("Trang này không được dùng camera (cần HTTPS)"));
    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }
    }).then(function (s) {
      stream = s; loiCamera = null;
      s.getVideoTracks()[0].addEventListener("ended", function () { loiCamera = "Camera đã ngắt"; });
      video.srcObject = s;
      return video.play();
    });
  }

  function batGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.watchPosition(function (p) {
      var v = p.coords.speed;
      if (v === null || isNaN(v) || v < 0 || p.coords.accuracy > 50) { gpsKmh = null; return; }
      gpsKmh = v * 3.6; lucGps = Date.now();
    }, function () { gpsKmh = null; }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 });
  }

  function batAm() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !am) am = new AC();
    if (am && am.state !== "running") am.resume();
  }
  function keu() {
    if (!am || Date.now() - lucKeu < 1200) return;
    lucKeu = Date.now();
    [0, 0.25, 0.5].forEach(function (t) {
      var o = am.createOscillator(), g = am.createGain();
      o.type = "square"; o.frequency.value = 1200; g.gain.value = 0.35;
      o.connect(g); g.connect(am.destination);
      o.start(am.currentTime + t); o.stop(am.currentTime + t + 0.15);
    });
  }

  function giuManHinh() {
    if (!navigator.wakeLock) { $("canhbaoman").hidden = false; return; }
    navigator.wakeLock.request("screen").then(function (k) { khoa = k; })
      .catch(function () { $("canhbaoman").hidden = false; });
  }

  // Lần lượt nhận dạng cả khung rồi các vùng giữa nhỏ dần để thấy được xe ở xa.
  function nhanDang() {
    var W = video.videoWidth, H = video.videoHeight;
    var ti = [1, 0.5, 0.25, 0.15][lanCat++ % 4];
    var sw = W * ti, sh = H * ti, sx = (W - sw) / 2, sy = (H - sh) / 2;
    cv.width = Math.min(640, Math.round(sw)); cv.height = Math.round(cv.width * sh / sw);
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    var toi = ti === 1 && doSang(ctx) < 45;
    var k = sw / cv.width;
    return model.detect(cv, 10, DIEM_TOI_THIEU).then(function (ds) {
      var xe = chonXe(ds.map(function (o) {
        var b = o.bbox;
        // Khung chạm mép vùng cắt là xe bị cắt cụt, bề ngang không đúng.
        var cut = b[0] <= 2 || b[0] + b[2] >= cv.width - 2;
        return { cls: o.class, score: o.score, x: sx + b[0] * k, y: sy + b[1] * k,
                 w: b[2] * k, h: b[3] * k, cut: cut };
      }).filter(function (o) { return !(o.cut && ti < 1); }), W);
      return { xe: xe, ti: ti, W: W, toi: toi };
    });
  }

  function doSang(ctx) {
    var d = ctx.getImageData(0, 0, cv.width, cv.height).data, s = 0, n = 0;
    for (var i = 0; i < d.length; i += 4 * 97) { s += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; n++; }
    return s / n;
  }

  var troiToi = false;
  function vongDo() {
    if (!dangChay) return;
    if (!video.videoWidth || document.hidden) return setTimeout(vongDo, 200);
    nhanDang().then(function (r) {
      lucDo = Date.now();
      if (r.ti === 1) troiToi = r.toi;
      var x = r.xe;
      if (x) {
        lucThayXe = lucDo; xeCuoi = x;
        ratGan = x.cut || x.w > 0.85 * r.W;
        if (ratGan) mau = [];
        else if (fRel) {
          // Theo cạnh dài của khung: xoay dọc hay ngang vẫn đúng.
          mau.push(khoangCach(RONG_XE[x.cls], x.w, Math.max(video.videoWidth, video.videoHeight), fRel));
          if (mau.length > 5) mau.shift();
        }
      }
      setTimeout(vongDo, 30);
    }).catch(function () { loiCamera = "Lỗi nhận dạng"; setTimeout(vongDo, 500); });
  }

  function veManHinh() {
    if (!dangChay) return;
    var t = Date.now();
    if (t - lucThayXe > MAX_TUOI_DO) { mau = []; xeCuoi = null; ratGan = false; }
    var kmh = t - lucGps <= MAX_TUOI_GPS ? gpsKmh : null;
    if (thuNghiem && $("tocthu").value !== "") kmh = parseFloat($("tocthu").value);
    var loi = loiCamera || (t - lucDo > MAX_TUOI_DO ? "Camera lỗi hoặc đang chậm" : null) ||
      (troiToi ? "Trời tối" : null) || ($("mua").checked ? "Trời mưa / đường trơn" : null);
    var kq = danhGia({ loi: loi, fRel: fRel, ratGan: ratGan, kmh: kmh,
                       d: mau.length >= 2 ? trungVi(mau) : null }, NGUONG);
    $("do").className = "man " + kq.muc;
    $("so").textContent = kq.so === null ? "--" : "≈" + Math.round(kq.so);
    $("chu").textContent = kq.muc === "khong" ? "KHÔNG ĐO ĐƯỢC · " + kq.chu : kq.chu;
    $("toc").textContent = kmh === null ? "GPS: --" : Math.round(kmh) + " km/h";
    if (kq.muc === "nguy") keu();
  }

  function batDau() {
    $("loi").textContent = "";
    batAm();
    $("batdau").disabled = true;
    napModel().then(moCamera).then(function () {
      dangChay = true; lucDo = Date.now();
      $("mo").hidden = true; $("do").hidden = false;
      batGps(); giuManHinh(); vongDo(); setInterval(veManHinh, 200);
    }).catch(function (e) {
      $("loi").textContent = e.name === "NotAllowedError" ?
        "Chưa được cấp quyền camera. Vào Cài đặt > Safari > Camera, chọn Cho phép." : e.message;
      hienTrangThai("");
      $("batdau").disabled = false;
    });
  }

  /* Hiệu chỉnh: xe đang đỗ, biết khoảng cách từ camera tới đuôi xe trước. */
  function hieuChinh() {
    var d = parseFloat($("cly").value), r = parseFloat($("rong").value);
    if (!(d >= 3 && d <= 50) || !(r >= 1.2 && r <= 2.6))
      return ($("kqhc").textContent = "Nhập cự ly 3–50 m và bề ngang xe 1,2–2,6 m.");
    if (!xeCuoi || ratGan || Date.now() - lucThayXe > MAX_TUOI_DO)
      return ($("kqhc").textContent = "Chưa thấy trọn xe ở giữa khung hình. Chỉnh lại rồi bấm lần nữa.");
    fRel = tinhFRel(d, r, xeCuoi.w, Math.max(video.videoWidth, video.videoHeight));
    mau = [];
    try { localStorage.setItem("fRel", fRel); } catch (e) {}
    $("kqhc").textContent = "Đã hiệu chỉnh.";
  }

  $("batdau").addEventListener("click", batDau);
  $("mohc").addEventListener("click", function () { $("hc").hidden = !$("hc").hidden; });
  $("luu").addEventListener("click", hieuChinh);
  $("do").addEventListener("click", batAm);
  document.addEventListener("visibilitychange", function () {
    mau = []; lucThayXe = 0;
    if (!document.hidden && dangChay) { giuManHinh(); batAm(); video.play(); }
  });
  if (thuNghiem) {
    $("thu").hidden = false;
    $("tep").addEventListener("change", function (e) {
      if (e.target.files[0]) video.src = URL.createObjectURL(e.target.files[0]);
    });
  }
})();

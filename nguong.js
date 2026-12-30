/* Ngưỡng khoảng cách an toàn tối thiểu - sửa file này khi quy định đổi.
 * Căn cứ: Thông tư 38/2024/TT-BGTVT ngày 15/11/2024, Điều 11 khoản 2 điểm a, Bảng 3
 * (mặt đường khô ráo, không sương mù, không trơn trượt, địa hình bằng phẳng,
 * đường thẳng, tầm nhìn bảo đảm). Văn bản hợp nhất: 74/2026/VBHN-TT-BXD ngày 15/09/2026.
 * Đã đối chiếu ngày 29/12/2026 với PDF trên moc.gov.vn, trang 7-8: khớp.
 * File: TAM/do_khoang_cach_xe/van_ban/BXD_74-2026-VBHN-TT-BXD_15092026.pdf
 */
var NGUONG = {
  daDoiChieuBanChinhThuc: true,
  nguon: "Thông tư 38/2024/TT-BGTVT, Điều 11 khoản 2",
  // Dưới tocDoTu (km/h) quy định không nêu số mét cố định.
  tocDoTu: 60,
  // Mỗi dòng: tốc độ đến (km/h, tính cả) và cự ly tối thiểu (m).
  bang: [
    { den: 60, m: 35 },
    { den: 80, m: 55 },
    { den: 100, m: 70 },
    { den: 120, m: 100 }
  ]
};
if (typeof module !== "undefined") module.exports = NGUONG;

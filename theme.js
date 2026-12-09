/* Giao diện: Tối (mặc định), Sáng, Hồng. Chạy trong <head> TRƯỚC khi trang hiện ra để không bị chớp nền tối khi
   bạn dùng giao diện Sáng / Hồng. Lựa chọn lưu trong localStorage (gd_theme). Màu của từng giao diện nằm ở cuối style.css. */
(function () {
  var THEMES = { dark: '#101014', light: '#f6f6f9', pink: '#fff5f8' };   // màu thanh trạng thái (theme-color)
  function applyTheme(name) {
    if (!Object.prototype.hasOwnProperty.call(THEMES, name)) name = 'dark';
    var h = document.documentElement;
    if (name === 'dark') h.removeAttribute('data-theme'); else h.setAttribute('data-theme', name);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', THEMES[name]);
    return name;
  }
  var saved = null;
  try { saved = localStorage.getItem('gd_theme'); } catch (e) {}
  window.THEME = applyTheme(saved);
  window.applyTheme = function (name) {
    window.THEME = applyTheme(name);
    try { localStorage.setItem('gd_theme', window.THEME); } catch (e) {}
    try { window.dispatchEvent(new Event('gd-theme')); } catch (e) {}
    return window.THEME;
  };
})();

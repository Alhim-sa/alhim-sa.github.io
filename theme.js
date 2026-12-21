// يُحمَّل في <head> قبل أي رسم كي لا يومض الوضع الخاطئ. (سكربت خارجي لأن سياسة CSP تمنع السكربت المضمَّن.)
(function () {
  try {
    var saved = localStorage.getItem('alhim-theme');
    var dark = saved ? saved === 'dark' : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
  // وقت اليوم عند الزائر (للموقع العام: واجهة الصفحة الرئيسية تتبدّل بين فجر وصباح وظهر وعصر وغروب وليل). اللوحة لا تستعمله.
  var h = new Date().getHours();
  document.documentElement.setAttribute('data-tod', h >= 4 && h < 6 ? 'dawn' : h >= 6 && h < 11 ? 'morning' : h >= 11 && h < 15 ? 'noon' : h >= 15 && h < 17 ? 'afternoon' : h >= 17 && h < 19 ? 'sunset' : 'night');
})();

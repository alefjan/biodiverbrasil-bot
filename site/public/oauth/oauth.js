// Só lê a URL no navegador: nada é enviado a lugar nenhum.
(function () {
  var p = new URLSearchParams(location.search);
  var code = document.getElementById('code');
  if (p.get('code')) code.textContent = p.get('code');
  if (p.get('error')) {
    document.getElementById('msg').textContent = 'O Pinterest devolveu um erro:';
    code.textContent = p.get('error') + ' ' + (p.get('error_description') || '');
  }
})();

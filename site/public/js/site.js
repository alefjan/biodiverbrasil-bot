// Biodiversidade do Brasil: o pouco de JavaScript do site (filtros, compartilhar, imprimir).
// Tudo funciona sem ele; só ganha conforto.
(function () {
  'use strict';

  // Filtros da lista de espécies (bioma, grupo, só ameaçadas). Lê ?bioma= e ?grupo= da URL.
  var form = document.querySelector('[data-filtros]');
  var lista = document.querySelector('[data-lista]');
  if (form && lista) {
    form.hidden = false;
    var estado = { bioma: '', grupo: '', ameacada: '' };
    var params = new URLSearchParams(location.search);
    ['bioma', 'grupo'].forEach(function (k) { if (params.get(k)) estado[k] = params.get(k); });
    var vazio = document.querySelector('[data-vazio]');
    var aplicar = function () {
      var n = 0;
      lista.querySelectorAll('.cartao').forEach(function (c) {
        var ok = (!estado.bioma || (' ' + c.dataset.biomas + ' ').indexOf(' ' + estado.bioma + ' ') >= 0)
          && (!estado.grupo || c.dataset.grupo === estado.grupo)
          && (!estado.ameacada || c.dataset.ameacada === '1');
        c.hidden = !ok;
        if (ok) n++;
      });
      if (vazio) vazio.hidden = n > 0;
      form.querySelectorAll('[data-filtro]').forEach(function (b) {
        b.setAttribute('aria-pressed', String(estado[b.dataset.filtro] === b.dataset.valor));
      });
      var u = new URL(location.href);
      ['bioma', 'grupo'].forEach(function (k) { if (estado[k]) u.searchParams.set(k, estado[k]); else u.searchParams.delete(k); });
      history.replaceState(null, '', u);
    };
    form.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-filtro]');
      if (!b) return;
      var k = b.dataset.filtro;
      estado[k] = (k === 'ameacada' && estado[k] === b.dataset.valor) ? '' : b.dataset.valor;
      aplicar();
    });
    aplicar();
  }

  // Compartilhar: copiar link e o menu de compartilhar do celular.
  document.querySelectorAll('[data-partilha]').forEach(function (p) {
    var url = p.dataset.url, texto = p.dataset.texto, titulo = p.dataset.titulo;
    var copiar = p.querySelector('[data-copiar]');
    if (copiar && navigator.clipboard) {
      copiar.hidden = false;
      copiar.addEventListener('click', function () {
        navigator.clipboard.writeText(url).then(function () {
          var antes = copiar.textContent;
          copiar.textContent = '✅ ' + copiar.dataset.ok;
          setTimeout(function () { copiar.textContent = antes; }, 2200);
        });
      });
    }
    var nativo = p.querySelector('[data-nativo]');
    if (nativo && navigator.share) {
      nativo.hidden = false;
      nativo.addEventListener('click', function () {
        navigator.share({ title: titulo, text: texto, url: url }).catch(function () {});
      });
    }
  });

  // Imprimir: botão e "Conheça mais"/perguntas abertos no papel.
  document.querySelectorAll('[data-imprimir]').forEach(function (b) {
    b.hidden = false;
    b.addEventListener('click', function () { window.print(); });
  });
  var abertos = [];
  window.addEventListener('beforeprint', function () {
    document.querySelectorAll('details:not([open])').forEach(function (d) {
      if (d.classList.contains('menu-celular')) return;
      d.open = true; abertos.push(d);
    });
  });
  window.addEventListener('afterprint', function () {
    abertos.forEach(function (d) { d.open = false; });
    abertos = [];
  });
})();

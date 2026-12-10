// D15: um feed geral ("novidades do site": espécie nova ou fato novo), com página para leigos (rss.xsl).
import rss from '@astrojs/rss';
import { novidades, localizar } from './dados.mjs';
import { T, rota, cap } from '../i18n/textos.mjs';

export function feed(lang, site) {
  const t = T[lang];
  return rss({
    title: t.site,
    description: t.sub,
    site,
    stylesheet: '/rss.xsl',
    customData: `<language>${t.lang}</language>`,
    items: novidades(50).map(({ especie, fato, data }) => {
      const e = localizar(lang, especie);
      const f = e.fatosPublicados.find((x) => x.id === fato.id) || fato;
      return {
        title: `${cap(e.nome)} ${e.emoji}`,
        link: rota(lang, 'especies', e.id),
        pubDate: new Date(data),
        description: f.curto,
      };
    }),
  });
}

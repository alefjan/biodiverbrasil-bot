// Valida as espécies e grava em cada fato os posts prontos de cada rede (fato.posts).
//
//   node src/montar.mjs onca-pintada lobo-guara   só essas espécies
//   node src/montar.mjs --todas                   o banco inteiro
//   node src/montar.mjs --todas --so-validar      confere sem gravar
import { carregarEspecie, carregarEspecies, montarPosts, salvarEspecie, validarEspecie } from './lib.mjs';

const args = process.argv.slice(2);
const soValidar = args.includes('--so-validar');
const ids = args.filter((a) => !a.startsWith('--'));
const especies = args.includes('--todas') ? await carregarEspecies() : await Promise.all(ids.map(carregarEspecie));

if (!especies.length) {
  console.log('Diga quais espécies (ids) ou use --todas.');
  process.exitCode = 1;
}

let totalErros = 0;
let totalFatos = 0;
for (const e of especies) {
  const { erros, avisos } = validarEspecie(e);
  totalErros += erros.length;
  totalFatos += e.fatos?.length || 0;
  const status = erros.length ? '❌' : '✅';
  console.log(`${status} ${e.id}: ${e.fatos?.length || 0} fatos, ${e.fotos?.length || 0} fotos`);
  for (const x of erros) console.log(`   ERRO: ${x}`);
  for (const x of avisos) console.log(`   aviso: ${x}`);
  if (!erros.length && !soValidar) {
    e.fatos.forEach((f, i) => { f.posts = montarPosts(e, f, i); });
    await salvarEspecie(e);
  }
}
console.log(`\n${especies.length} espécies, ${totalFatos} fatos, ${totalErros} erros.${soValidar ? ' (nada gravado)' : ''}`);
if (totalErros) process.exitCode = 1;

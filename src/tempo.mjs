// Datas no fuso do projeto. Tudo é gravado em UTC (ISO 8601); a hora local é derivada daqui.
export const FUSO = 'America/Sao_Paulo';
export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
});
const SEMANA = { Sun: 'dom', Mon: 'seg', Tue: 'ter', Wed: 'qua', Thu: 'qui', Fri: 'sex', Sat: 'sab' };

// { data: '2026-12-04', hora: 10, minuto: 31, hhmm: '10:31', minutosDoDia: 631, diaSemana: 'sex', mes: '2026-12' }
export function local(quando = new Date()) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(quando)).map((x) => [x.type, x.value]));
  const hora = Number(p.hour);
  const minuto = Number(p.minute);
  return {
    data: `${p.year}-${p.month}-${p.day}`,
    mes: `${p.year}-${p.month}`,
    hora, minuto,
    hhmm: `${p.hour}:${p.minute}`,
    minutosDoDia: hora * 60 + minuto,
    diaSemana: SEMANA[p.weekday],
  };
}

export const minutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

// Semana ISO (ex.: '2026-W49'), para agrupar relatórios.
export function semanaIso(data) {
  const d = new Date(`${data}T12:00:00Z`);
  const dia = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dia + 3);
  const ano = d.getUTCFullYear();
  const primeira = new Date(Date.UTC(ano, 0, 4));
  const n = 1 + Math.round(((d - primeira) / 86400000 - 3 + ((primeira.getUTCDay() + 6) % 7)) / 7);
  return `${ano}-W${String(n).padStart(2, '0')}`;
}

// Fechas clave de marketing (España + internacionales), calculadas para cualquier año.

export interface KeyDate {
  date: Date;
  name: string;
  tip: string;
}

function easter(year: number) {
  // Algoritmo de Meeus/Jones/Butcher (calendario gregoriano).
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** n-ésimo día de la semana (0=domingo) de un mes; n=-1 para el último. */
function nthWeekday(year: number, month: number, weekday: number, n: number) {
  if (n > 0) {
    const d = new Date(year, month, 1);
    d.setDate(1 + ((weekday - d.getDay() + 7) % 7) + (n - 1) * 7);
    return d;
  }
  const d = new Date(year, month + 1, 0);
  d.setDate(d.getDate() - ((d.getDay() - weekday + 7) % 7));
  return d;
}

export function keyDatesForYear(y: number): KeyDate[] {
  const e = easter(y);
  const add = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const blackFriday = add(nthWeekday(y, 10, 4, 4), 1); // viernes tras el 4º jueves de noviembre
  return [
    { date: new Date(y, 0, 1), name: 'Año Nuevo', tip: 'Propósitos, resumen del año, retos de 30 días.' },
    { date: new Date(y, 0, 6), name: 'Reyes Magos', tip: 'Regalos de última hora, roscón, ilusión.' },
    { date: new Date(y, 0, 7), name: 'Rebajas de invierno', tip: 'Ofertas, comparativas, "lo que sí merece la pena".' },
    { date: nthWeekday(y, 0, 1, 3), name: 'Blue Monday', tip: 'Contenido positivo, humor, bienestar.' },
    { date: new Date(y, 1, 14), name: 'San Valentín', tip: 'Planes, regalos, amor propio, anti-San Valentín.' },
    { date: new Date(y, 2, 8), name: 'Día de la Mujer', tip: 'Referentes femeninas de tu sector (con respeto y datos).' },
    { date: new Date(y, 2, 19), name: 'Día del Padre', tip: 'Ideas de regalo, historias familiares.' },
    { date: add(e, -3), name: 'Semana Santa', tip: 'Escapadas, recetas típicas, planes de puente.' },
    { date: new Date(y, 3, 23), name: 'Día del Libro', tip: 'Recomendaciones, listas, sorteos.' },
    { date: new Date(y, 4, 1), name: 'Día del Trabajo', tip: 'Productividad, vida laboral, detrás de cámaras.' },
    { date: nthWeekday(y, 4, 0, 1), name: 'Día de la Madre', tip: 'Homenajes, regalos, historias.' },
    { date: new Date(y, 4, 17), name: 'Día de Internet', tip: 'Herramientas, trucos digitales, curiosidades.' },
    { date: new Date(y, 5, 21), name: 'Inicio del verano', tip: 'Planes, listas de verano, cambios de rutina.' },
    { date: new Date(y, 5, 30), name: 'Día de las Redes Sociales', tip: 'Tu historia como creador, agradecimientos.' },
    { date: new Date(y, 6, 1), name: 'Rebajas de verano', tip: 'Chollos, comparativas.' },
    { date: new Date(y, 7, 15), name: 'Puente de agosto', tip: 'Contenido ligero y de entretenimiento.' },
    { date: new Date(y, 8, 1), name: 'Vuelta al cole / rutina', tip: 'Organización, propósitos de septiembre, plantillas.' },
    { date: new Date(y, 9, 31), name: 'Halloween', tip: 'Disfraces, terror de tu sector, humor.' },
    { date: new Date(y, 10, 11), name: 'Singles Day (11.11)', tip: 'Ofertas anticipadas, autorregalos.' },
    { date: blackFriday, name: 'Black Friday', tip: 'Ofertas, guías de compra, cuenta atrás.' },
    { date: add(blackFriday, 3), name: 'Cyber Monday', tip: 'Últimas ofertas, tecnología.' },
    { date: new Date(y, 11, 1), name: 'Inicio de Navidad', tip: 'Calendario de adviento, guías de regalos.' },
    { date: new Date(y, 11, 25), name: 'Navidad', tip: 'Felicitaciones, tradiciones, resumen del año.' },
    { date: new Date(y, 11, 31), name: 'Nochevieja', tip: 'Resumen del año, lo mejor, propósitos.' },
  ];
}

export function upcomingKeyDates(days = 60, from = new Date()) {
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  return [...keyDatesForYear(start.getFullYear()), ...keyDatesForYear(start.getFullYear() + 1)]
    .filter((d) => d.date >= start && d.date <= end)
    .sort((a, b) => +a.date - +b.date);
}

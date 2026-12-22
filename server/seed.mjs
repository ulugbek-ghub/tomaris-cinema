/**
 * The house programme, taken from the cinema's printed schedule:
 * "To'maris Cinema" — расписание с 11 по 16 декабря, тел. 94-311-66-77,
 * Telegram @tomariscinema, Instagram Tomaris_nur_kinoteatr.
 *
 *  10:00  Знакомство с Факерами: Новая глава   комедия              40 000  16+
 *  11:50  Призрачный солдат                    боевик               50 000  18+
 *  13:30  Жестокая ночь 2                      боевик, комедия      50 000  18+
 *  15:30  Женщина в черном. Восставшая         ужасы                50 000  18+
 *  17:10  Жестокая ночь 2                      боевик, комедия      50 000  18+
 *  19:10  Призрачный солдат                    боевик               60 000  18+
 *  20:45  Жестокая ночь 2                      боевик, комедия      60 000  18+
 *
 * Children: under 3 free, 3–7 years 40 000 in daytime, evening sessions from
 * 18:00 at full price.
 *
 * The template below is applied to each new day as it rolls into view, so the
 * site always opens on today's programme rather than on a fixed, expired week.
 */

export const FILMS = [
  {
    id: 'fakerlar',
    title: 'Знакомство с Факерами: Новая глава',
    // Focker In-Law (Universal Pictures, 2026), dir. John Hamburg.
    genres: ['Komediya'],
    ageRating: '16+',
    durationMin: 95,
    posterUrl: '/posters/fakerlar.jpg',
    posterFrom: '#8a5a1c',
    posterTo: '#150c05',
    minGroupSize: 1,
    director: 'John Hamburg',
    cast: ['Robert De Niro', 'Ben Stiller', 'Ariana Grande'],
  },
  {
    id: 'prizrachnyy-soldat',
    title: 'Призрачный солдат',
    // Ghost Soldier (Columbia Pictures, 2026), dir. William Eubank.
    genres: ['Boʻyevik'],
    ageRating: '18+',
    durationMin: 95,
    posterUrl: '/posters/soldat.jpg',
    posterFrom: '#3b5a7a',
    posterTo: '#070c14',
    minGroupSize: 1,
    director: 'William Eubank',
    cast: ['Jim Caviezel', 'Olivia Thirlby', 'Garret Dillahunt'],
  },
  {
    id: 'zhestokaya-noch-2',
    title: 'Жестокая ночь 2',
    // Violent Night 2 (Universal Pictures, 2026), dir. Tommy Wirkola.
    genres: ['Boʻyevik', 'Komediya'],
    ageRating: '18+',
    durationMin: 95,
    posterUrl: '/posters/noch2.jpg',
    posterFrom: '#7a1220',
    posterTo: '#12060a',
    minGroupSize: 1,
    director: 'Tommy Wirkola',
    cast: ['David Harbour', 'Kristen Bell', 'Jared Harris'],
  },
  {
    id: 'zhenshchina-v-chernom',
    title: 'Женщина в черном. Восставшая',
    // Tenung (MD Pictures, 2025) — Russian release title, dir. Rizal Mantovani.
    genres: ['Ujas'],
    ageRating: '18+',
    durationMin: 95,
    posterUrl: '/posters/tenung.jpg',
    posterFrom: '#2f4a22',
    posterTo: '#080d0a',
    minGroupSize: 1,
    director: 'Rizal Mantovani',
    cast: ['Aisyah Aqilah', 'Emir Mahira', 'Sonia Alyssa'],
  },
]

/** One day of the printed schedule. */
export const SESSION_TEMPLATE = [
  { time: '10:00', filmId: 'fakerlar', priceUzs: 40_000 },
  { time: '11:50', filmId: 'prizrachnyy-soldat', priceUzs: 50_000 },
  { time: '13:30', filmId: 'zhestokaya-noch-2', priceUzs: 50_000 },
  { time: '15:30', filmId: 'zhenshchina-v-chernom', priceUzs: 50_000 },
  { time: '17:10', filmId: 'zhestokaya-noch-2', priceUzs: 50_000 },
  { time: '19:10', filmId: 'prizrachnyy-soldat', priceUzs: 60_000 },
  { time: '20:45', filmId: 'zhestokaya-noch-2', priceUzs: 60_000 },
]

export const CINEMA = {
  name: "To'maris Cinema",
  phone: '94-311-66-77',
  phoneHref: 'tel:+998943116677',
  telegram: '@tomariscinema',
  telegramUrl: 'https://t.me/tomariscinema',
  instagram: 'Tomaris_nur_kinoteatr',
  instagramUrl: 'https://instagram.com/tomaris_nur_kinoteatr',
}

/** How many days ahead the rolling programme always covers. */
export const ROLLING_DAYS = 7

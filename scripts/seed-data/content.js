// Jailoo — seed content (data only).
// English is the source language; Russian and Kyrgyz are full translations.
// Spellings of place names follow the `glossary` export below.

// ---------------------------------------------------------------------------
// 1. Regions
// ---------------------------------------------------------------------------
export const regions = [
  {
    slug: 'chuy',
    lat: 42.75,
    lon: 74.6,
    sort_order: 1,
    i18n: {
      en: { name: 'Bishkek & Chuy' },
      ru: { name: 'Бишкек и Чуй' },
      ky: { name: 'Бишкек жана Чүй' },
    },
  },
  {
    slug: 'issyk-kul',
    lat: 42.3,
    lon: 77.9,
    sort_order: 2,
    i18n: {
      en: { name: 'Issyk-Kul' },
      ru: { name: 'Иссык-Куль' },
      ky: { name: 'Ысык-Көл' },
    },
  },
  {
    slug: 'naryn',
    lat: 41.3,
    lon: 75.5,
    sort_order: 3,
    i18n: {
      en: { name: 'Naryn' },
      ru: { name: 'Нарын' },
      ky: { name: 'Нарын' },
    },
  },
];

// ---------------------------------------------------------------------------
// 2. Places for the schematic map
// ---------------------------------------------------------------------------
export const places = [
  {
    key: 'bishkek',
    lat: 42.8746,
    lon: 74.5698,
    kind: 'city',
    i18n: { en: { name: 'Bishkek' }, ru: { name: 'Бишкек' }, ky: { name: 'Бишкек' } },
  },
  {
    key: 'karakol',
    lat: 42.4907,
    lon: 78.3936,
    kind: 'town',
    i18n: { en: { name: 'Karakol' }, ru: { name: 'Каракол' }, ky: { name: 'Каракол' } },
  },
  {
    key: 'kochkor',
    lat: 42.2167,
    lon: 75.7553,
    kind: 'town',
    i18n: { en: { name: 'Kochkor' }, ru: { name: 'Кочкор' }, ky: { name: 'Кочкор' } },
  },
  {
    key: 'naryn',
    lat: 41.4287,
    lon: 75.9911,
    kind: 'town',
    i18n: { en: { name: 'Naryn' }, ru: { name: 'Нарын' }, ky: { name: 'Нарын' } },
  },
  {
    key: 'jyrgalan',
    lat: 42.6097,
    lon: 78.9372,
    kind: 'town',
    i18n: { en: { name: 'Jyrgalan' }, ru: { name: 'Джыргалан' }, ky: { name: 'Жыргалаң' } },
  },
  {
    key: 'issyk-kul',
    lat: 42.45,
    lon: 77.25,
    kind: 'lake',
    i18n: { en: { name: 'Issyk-Kul' }, ru: { name: 'Иссык-Куль' }, ky: { name: 'Ысык-Көл' } },
  },
  {
    key: 'song-kul',
    lat: 41.83,
    lon: 75.13,
    kind: 'lake',
    i18n: { en: { name: 'Song-Kul' }, ru: { name: 'Сон-Куль' }, ky: { name: 'Соң-Көл' } },
  },
  {
    key: 'kel-suu',
    lat: 40.6389,
    lon: 76.4056,
    kind: 'lake',
    i18n: { en: { name: 'Kel-Suu' }, ru: { name: 'Кель-Суу' }, ky: { name: 'Көл-Суу' } },
  },
  {
    key: 'ala-kul',
    lat: 42.305,
    lon: 78.525,
    kind: 'lake',
    i18n: { en: { name: 'Ala-Kul' }, ru: { name: 'Ала-Куль' }, ky: { name: 'Ала-Көл' } },
  },
  {
    key: 'tash-rabat',
    lat: 40.8233,
    lon: 75.2889,
    kind: 'site',
    i18n: { en: { name: 'Tash-Rabat' }, ru: { name: 'Таш-Рабат' }, ky: { name: 'Таш-Рабат' } },
  },
];

// ---------------------------------------------------------------------------
// 3. Experiences (add-ons)
// ---------------------------------------------------------------------------
export const experiences = [
  {
    slug: 'horse-riding',
    region: 'naryn',
    duration_minutes: 180,
    from_price_usd: 45,
    addable_to_tours: ['song-kul-nomad-circuit', 'kel-suu-frontier-lake'],
    icon: 'horse',
    sort_order: 1,
    i18n: {
      en: {
        title: 'Horse ride on the pastures',
        description:
          'Ride out from a yurt camp on the shore of Song-Kul with a local horseman, at a pace suited to your experience. Horses are chosen for your level and belong to the family that leads the ride.',
      },
      ru: {
        title: 'Прогулка верхом по джайлоо',
        description:
          'Выезд верхом из юрточного лагеря на берегу Сон-Куля вместе с местным табунщиком, в темпе, подходящем вашему опыту. Лошадей подбирают под уровень всадника, и принадлежат они семье, которая ведёт прогулку.',
      },
      ky: {
        title: 'Жайлоодо ат минүү',
        description:
          'Соң-Көлдүн жээгиндеги боз үй лагеринен жергиликтүү жылкычы менен ат минип чыгасыз, жүрүштүн ылдамдыгы тажрыйбаңызга жараша болот. Аттар чабандестин деңгээлине карап тандалат жана сейилдикти жетектеген үй-бүлөгө таандык.',
      },
    },
  },
  {
    slug: 'yurt-stay',
    region: 'naryn',
    duration_minutes: 960,
    from_price_usd: 55,
    addable_to_tours: ['song-kul-nomad-circuit', 'kel-suu-frontier-lake', 'issyk-kul-grand-loop'],
    icon: 'tent',
    sort_order: 2,
    i18n: {
      en: {
        title: 'A night in a family yurt',
        description:
          'Spend a night with a herding family on the jailoo, sleeping on thick mattresses in a felt yurt, with dinner and breakfast from the family kitchen. Facilities are simple, with an outdoor toilet and limited water for washing.',
      },
      ru: {
        title: 'Ночь в семейной юрте',
        description:
          'Ночь у семьи чабанов на джайлоо: толстые матрасы в войлочной юрте, ужин и завтрак с семейной кухни. Условия простые — туалет на улице и ограниченный запас воды для умывания.',
      },
      ky: {
        title: 'Үй-бүлөлүк боз үйдө түнөө',
        description:
          'Жайлоодо мал баккан үй-бүлөнүн боз үйүндө калың төшөктө түнөп, кечки жана эртең мененки тамакты алардын дасторконунан жейсиз. Шарттар жөнөкөй: даараткана сыртта, жуунууга суу чектелүү.',
      },
    },
  },
  {
    slug: 'nomad-kitchen',
    region: 'chuy',
    duration_minutes: 180,
    from_price_usd: 40,
    addable_to_tours: [
      'ala-kul-pass-trek',
      'song-kul-nomad-circuit',
      'issyk-kul-grand-loop',
      'jyrgalan-valleys',
      'kel-suu-frontier-lake',
    ],
    icon: 'utensils',
    sort_order: 3,
    i18n: {
      en: {
        title: 'Nomad kitchen',
        description:
          'Cook with a family in a village outside Bishkek: knead and fry boorsok, prepare a simple kuurdak and drink tea with fresh kaimak. Everything you make is shared at the family table.',
      },
      ru: {
        title: 'Кочевая кухня',
        description:
          'Готовим вместе с семьёй в селе под Бишкеком: замешиваем тесто и жарим боорсоки, готовим простой куурдак и пьём чай со свежим каймаком. Всё приготовленное едим вместе за семейным дастарханом.',
      },
      ky: {
        title: 'Көчмөн ашканасы',
        description:
          'Бишкектин четиндеги айылда үй-бүлө менен бирге тамак жасайсыз: камыр жууруп боорсок бышырып, жөнөкөй куурдак даярдап, жаңы каймак менен чай ичесиз. Даярдаганыңыздын баарын үй-бүлөлүк дасторкондо чогуу жейсиз.',
      },
    },
  },
  {
    slug: 'jeti-oguz-day-trek',
    region: 'issyk-kul',
    duration_minutes: 420,
    from_price_usd: 65,
    addable_to_tours: ['issyk-kul-grand-loop', 'jyrgalan-valleys', 'ala-kul-pass-trek'],
    icon: 'mountain',
    sort_order: 4,
    i18n: {
      en: {
        title: 'Day trek in Jeti-Oguz',
        description:
          'Walk from the red sandstone cliffs of Jeti-Oguz into the spruce forest and meadows of the valley, with a local guide and a packed lunch. The path climbs gently and suits anyone used to walking five to six hours.',
      },
      ru: {
        title: 'Поход в ущелье Джети-Огуз',
        description:
          'Маршрут от красных скал Джети-Огуза вглубь ущелья, к еловому лесу и лугам, с местным гидом и обедом с собой. Тропа набирает высоту плавно и подойдёт тем, кто привык ходить пять–шесть часов.',
      },
      ky: {
        title: 'Жети-Өгүзгө бир күндүк жүрүш',
        description:
          'Жети-Өгүздүн кызыл аскаларынан капчыгайдын ичине, карагай токою менен шалбааларга жергиликтүү гид менен басасыз, түшкү тамак өзүңүз менен. Чыйыр акырындап көтөрүлөт жана беш-алты саат басууга көнгөн адамга ылайыктуу.',
      },
    },
  },
  {
    slug: 'eagle-hunter-family',
    region: 'issyk-kul',
    duration_minutes: 120,
    from_price_usd: 50,
    addable_to_tours: ['issyk-kul-grand-loop', 'song-kul-nomad-circuit'],
    icon: 'bird',
    sort_order: 5,
    i18n: {
      en: {
        title: 'Meet an eagle-hunting family',
        description:
          'Visit a family near Bokonbaevo on the south shore of Issyk-Kul that keeps the burkutchu tradition of hunting with golden eagles. Over tea they explain how the bond between bird and hunter is built, and, when the eagle is settled, you may see it fly with its handler.',
      },
      ru: {
        title: 'В гостях у семьи беркутчи',
        description:
          'Встреча с семьёй под Боконбаево на южном берегу Иссык-Куля, которая хранит традицию охоты с беркутом — искусство беркутчи. За чаем хозяева рассказывают, как складывается связь между птицей и охотником, и, если беркут спокоен, вы сможете увидеть его в полёте.',
      },
      ky: {
        title: 'Бүркүтчүнүн үйүндө конокто',
        description:
          'Ысык-Көлдүн түштүк жээгинде, Бөкөнбаевдин жанында бүркүт салуу салтын сактап келе жаткан үй-бүлө менен таанышасыз. Чай үстүндө ээлери куш менен мүнүшкердин ортосундагы байланыш кантип түзүлөрүн айтып беришет, ал эми бүркүт тынч болсо, анын учканын көрө аласыз.',
      },
    },
  },
  {
    slug: 'shyrdak-workshop',
    region: 'naryn',
    duration_minutes: 180,
    from_price_usd: 35,
    addable_to_tours: ['song-kul-nomad-circuit', 'kel-suu-frontier-lake'],
    icon: 'scissors',
    sort_order: 6,
    i18n: {
      en: {
        title: 'Shyrdak felt workshop',
        description:
          'In Kochkor, spend an afternoon with artisans who make shyrdak, the stitched felt carpets of Kyrgyz homes, and see how wool is washed, felted and cut into mirrored patterns. You make a small felt piece of your own to take home.',
      },
      ru: {
        title: 'Мастерская шырдака',
        description:
          'Полдня в Кочкоре с мастерицами, которые делают шырдак — стёганый войлочный ковёр кыргызского дома: вы увидите, как моют и валяют шерсть и вырезают зеркальный узор. Небольшое изделие из войлока вы сделаете сами и заберёте с собой.',
      },
      ky: {
        title: 'Шырдак жасоо устаканасы',
        description:
          'Кочкордо кыргыз үйүнүн сайма кийиз килеми — шырдак жасаган чеберлер менен жарым күн өткөрүп, жүндү кантип жууп, кийиз басып, андан оюу кесерин көрөсүз. Кичинекей кийиз буюмду өзүңүз жасап, үйүңүзгө ала кетесиз.',
      },
    },
  },
];

// ---------------------------------------------------------------------------
// 6. Glossary — canonical spellings used throughout this file
// ---------------------------------------------------------------------------
export const glossary = [
  { key: 'issyk-kul', i18n: { en: { term: 'Issyk-Kul' }, ru: { term: 'Иссык-Куль' }, ky: { term: 'Ысык-Көл' } } },
  { key: 'song-kul', i18n: { en: { term: 'Song-Kul' }, ru: { term: 'Сон-Куль' }, ky: { term: 'Соң-Көл' } } },
  { key: 'ala-kul', i18n: { en: { term: 'Ala-Kul' }, ru: { term: 'Ала-Куль' }, ky: { term: 'Ала-Көл' } } },
  { key: 'karakol', i18n: { en: { term: 'Karakol' }, ru: { term: 'Каракол' }, ky: { term: 'Каракол' } } },
  { key: 'kel-suu', i18n: { en: { term: 'Kel-Suu' }, ru: { term: 'Кель-Суу' }, ky: { term: 'Көл-Суу' } } },
  { key: 'naryn', i18n: { en: { term: 'Naryn' }, ru: { term: 'Нарын' }, ky: { term: 'Нарын' } } },
  { key: 'kochkor', i18n: { en: { term: 'Kochkor' }, ru: { term: 'Кочкор' }, ky: { term: 'Кочкор' } } },
  { key: 'jyrgalan', i18n: { en: { term: 'Jyrgalan' }, ru: { term: 'Джыргалан' }, ky: { term: 'Жыргалаң' } } },
  { key: 'altyn-arashan', i18n: { en: { term: 'Altyn-Arashan' }, ru: { term: 'Алтын-Арашан' }, ky: { term: 'Алтын-Арашан' } } },
  { key: 'jeti-oguz', i18n: { en: { term: 'Jeti-Oguz' }, ru: { term: 'Джети-Огуз' }, ky: { term: 'Жети-Өгүз' } } },
  { key: 'cholpon-ata', i18n: { en: { term: 'Cholpon-Ata' }, ru: { term: 'Чолпон-Ата' }, ky: { term: 'Чолпон-Ата' } } },
  { key: 'bishkek', i18n: { en: { term: 'Bishkek' }, ru: { term: 'Бишкек' }, ky: { term: 'Бишкек' } } },
  { key: 'tash-rabat', i18n: { en: { term: 'Tash-Rabat' }, ru: { term: 'Таш-Рабат' }, ky: { term: 'Таш-Рабат' } } },
  { key: 'at-bashy', i18n: { en: { term: 'At-Bashy' }, ru: { term: 'Ат-Баши' }, ky: { term: 'Ат-Башы' } } },
  { key: 'tian-shan', i18n: { en: { term: 'Tian Shan' }, ru: { term: 'Тянь-Шань' }, ky: { term: 'Теңир-Тоо' } } },
  { key: 'jailoo', i18n: { en: { term: 'jailoo' }, ru: { term: 'джайлоо' }, ky: { term: 'жайлоо' } } },
  { key: 'yurt', i18n: { en: { term: 'yurt' }, ru: { term: 'юрта' }, ky: { term: 'боз үй' } } },
  { key: 'shyrdak', i18n: { en: { term: 'shyrdak' }, ru: { term: 'шырдак' }, ky: { term: 'шырдак' } } },
];

// ---------------------------------------------------------------------------
// 7. Sample testimonials — clearly labelled samples, stored as drafts only
// ---------------------------------------------------------------------------
export const sampleTestimonials = [
  {
    author_name: 'Sample reviewer',
    author_country: 'DE',
    rating: 5,
    review_date: '2026-09-01',
    tour_slug: 'song-kul-nomad-circuit',
    source: 'sample',
    i18n: {
      en: {
        quote:
          'An unhurried pace, and a guide who knew the families we stayed with. Song-Kul at dawn was worth the long drive.',
      },
      ru: {
        quote:
          'Спокойный темп и гид, который знал семьи, у которых мы жили. Рассвет на Сон-Куле стоил долгой дороги.',
      },
      ky: {
        quote:
          'Шашылбай саякаттадык, гид биз токтогон үй-бүлөлөрдү жакшы тааныйт экен. Соң-Көлдөгү таң узак жолго татыктуу болду.',
      },
    },
  },
  {
    author_name: 'Sample reviewer',
    author_country: 'GB',
    rating: 5,
    review_date: '2026-09-01',
    tour_slug: 'ala-kul-pass-trek',
    source: 'sample',
    i18n: {
      en: {
        quote:
          'Well organised and honest about how hard the pass would be. Our guide turned us back once for weather, which was the right call.',
      },
      ru: {
        quote:
          'Хорошая организация и честный рассказ о том, насколько тяжёлым будет перевал. Однажды гид развернул нас из-за погоды — и правильно сделал.',
      },
      ky: {
        quote:
          'Жакшы уюштурулган, ашуу канчалык оор болорун ачык айтышты. Бир жолу гид аба ырайынан улам бизди артка кайтарды — туура чечим болду.',
      },
    },
  },
];

// ---------------------------------------------------------------------------
// 4. FAQ
// ---------------------------------------------------------------------------
export const faq = [
  // --- visas ---------------------------------------------------------------
  {
    group: 'visas',
    sort_order: 1,
    i18n: {
      en: {
        question: 'Do I need a visa for Kyrgyzstan?',
        answer:
          'Citizens of many countries, including the EU, the UK, the US, Canada and Australia, can currently visit Kyrgyzstan visa-free for up to 60 days. Rules change and depend on your passport, so please check the official e-visa portal of the Kyrgyz Republic or the nearest Kyrgyz embassy before you book flights. If you need a visa, we can tell you what the application usually asks for.',
      },
      ru: {
        question: 'Нужна ли виза в Кыргызстан?',
        answer:
          'Граждане многих стран, в том числе ЕС, Великобритании, США, Канады и Австралии, сейчас могут находиться в Кыргызстане без визы до 60 дней. Правила меняются и зависят от вашего паспорта, поэтому перед покупкой билетов проверьте информацию на официальном портале электронных виз Кыргызской Республики или в ближайшем посольстве. Если виза нужна, мы подскажем, какие документы обычно запрашивают.',
      },
      ky: {
        question: 'Кыргызстанга виза керекпи?',
        answer:
          'Көптөгөн өлкөлөрдүн, анын ичинде ЕБ, Улуу Британия, АКШ, Канада жана Австралиянын жарандары азыркы учурда Кыргызстанда визасыз 60 күнгө чейин боло алышат. Эрежелер өзгөрүп турат жана паспортуңузга жараша болот, ошондуктан билет алардан мурун Кыргыз Республикасынын расмий электрондук виза порталынан же жакынкы элчиликтен текшериңиз. Виза керек болсо, адатта кандай документтер суралаарын айтып беребиз.',
      },
    },
  },
  {
    group: 'visas',
    sort_order: 2,
    i18n: {
      en: {
        question: 'What is a border-zone permit and when do I need one?',
        answer:
          'Some areas near the Chinese border, such as Kel-Suu and parts of At-Bashy district, can only be visited with a border-zone permit. We apply for it on your behalf with a copy of your passport, and it usually takes about 30 days, so these tours need to be confirmed well in advance. Permit rules and processing times are set by the authorities and can change.',
      },
      ru: {
        question: 'Что такое пропуск в погранзону?',
        answer:
          'Некоторые районы у границы с Китаем, например Кель-Суу и часть Ат-Башинского района, можно посетить только с пропуском в пограничную зону. Мы оформляем его за вас по копии паспорта; обычно это занимает около 30 дней, поэтому такие туры нужно подтверждать заранее. Правила и сроки оформления устанавливают государственные органы, и они могут меняться.',
      },
      ky: {
        question: 'Чек ара аймагына уруксат деген эмне?',
        answer:
          'Кытай менен чек арага жакын айрым жерлерге, мисалы Көл-Суу жана Ат-Башы районунун бир бөлүгүнө, чек ара аймагына уруксат кагаз менен гана барууга болот. Аны паспортуңуздун көчүрмөсү менен биз тариздейбиз; адатта болжол менен 30 күн талап кылынат, ошондуктан мындай турларды алдын ала ырастоо керек. Эрежелерди жана мөөнөттөрдү мамлекеттик органдар белгилейт, алар өзгөрүшү мүмкүн.',
      },
    },
  },
  {
    group: 'visas',
    sort_order: 3,
    i18n: {
      en: {
        question: 'How long must my passport be valid?',
        answer:
          'Requirements depend on your nationality and can change. As a safe rule, travel with a passport valid for at least six months after your planned departure and with a free page for stamps, and confirm the current rule with the embassy or your airline.',
      },
      ru: {
        question: 'Каким должен быть срок действия паспорта?',
        answer:
          'Требования зависят от гражданства и могут меняться. Надёжнее всего ехать с паспортом, который действует не менее шести месяцев после даты выезда и имеет свободную страницу для штампов, а актуальное правило уточнить в посольстве или у авиакомпании.',
      },
      ky: {
        question: 'Паспорттун мөөнөтү канча болушу керек?',
        answer:
          'Талаптар жарандыгыңызга жараша болот жана өзгөрүшү мүмкүн. Эң ишенимдүүсү — чыгып кетүү күнүнөн кийин дагы жок дегенде алты ай жарактуу жана мөөр басууга бош барагы бар паспорт менен келиңиз, азыркы эрежени элчиликтен же авиакомпаниядан тактаңыз.',
      },
    },
  },

  // --- season --------------------------------------------------------------
  {
    group: 'season',
    sort_order: 4,
    i18n: {
      en: {
        question: 'When is the best time to travel?',
        answer:
          'For treks and the high lakes, July to September is the most reliable window: passes are usually clear of snow and families are up on the jailoo. The Issyk-Kul shore is pleasant from May to October. Mountain weather is changeable in any month, so we plan routes with spare time.',
      },
      ru: {
        question: 'Когда лучше всего ехать?',
        answer:
          'Для походов и высокогорных озёр самое надёжное время — с июля по сентябрь: перевалы обычно свободны от снега, а семьи уже откочевали на джайлоо. Берег Иссык-Куля хорош с мая по октябрь. Погода в горах переменчива в любой месяц, поэтому мы закладываем в маршрут запас времени.',
      },
      ky: {
        question: 'Качан саякаттаган жакшы?',
        answer:
          'Тоо жүрүштөрү жана бийик көлдөр үчүн эң ишенимдүү убакыт — июлдан сентябрга чейин: ашуулар адатта кардан ачылып, үй-бүлөлөр жайлоого чыгып калышат. Ысык-Көлдүн жээги майдан октябрга чейин жагымдуу. Тоодо аба ырайы ар кайсы айда өзгөрүп турат, ошондуктан маршрутка кошумча убакыт калтырабыз.',
      },
    },
  },
  {
    group: 'season',
    sort_order: 5,
    i18n: {
      en: {
        question: 'How cold does it get at night?',
        answer:
          'At Song-Kul and other lakes above 3,000 m, nights can drop close to freezing even in midsummer, and snow is possible in any month. Bring warm layers, a hat and gloves; yurts have stoves and heavy blankets. We send a packing list with your proposal.',
      },
      ru: {
        question: 'Насколько холодно ночью?',
        answer:
          'На Сон-Куле и других озёрах выше 3000 м ночью даже в разгар лета бывает около нуля, а снег возможен в любой месяц. Возьмите тёплые слои одежды, шапку и перчатки; в юртах есть печка и тяжёлые одеяла. Список вещей мы присылаем вместе с предложением.',
      },
      ky: {
        question: 'Түнкүсүн канчалык суук болот?',
        answer:
          'Соң-Көлдө жана 3000 метрден бийик башка көлдөрдө жайдын ортосунда да түнкүсүн нөлгө жакын суук болот, кар каалаган айда жаашы мүмкүн. Жылуу кийим, баш кийим жана мээлей алып келиңиз; боз үйлөрдө меш жана калың жууркан бар. Керектүү буюмдардын тизмесин сунуш менен кошо жөнөтөбүз.',
      },
    },
  },

  // --- altitude ------------------------------------------------------------
  {
    group: 'altitude',
    sort_order: 6,
    i18n: {
      en: {
        question: 'How high do the tours go?',
        answer:
          'Most nights are spent between 1,600 m and 3,500 m, and some trekking passes reach about 3,900 m. Each tour page states the highest point and the highest overnight stay, so you can judge before you enquire.',
      },
      ru: {
        question: 'На какую высоту поднимаются туры?',
        answer:
          'Большинство ночёвок проходит на высоте от 1600 до 3500 м, а некоторые перевалы на треккинговых маршрутах достигают примерно 3900 м. На странице каждого тура указаны самая высокая точка и самая высокая ночёвка, чтобы вы могли оценить маршрут заранее.',
      },
      ky: {
        question: 'Турлар канчалык бийиктикке чыгат?',
        answer:
          'Түнөөлөрдүн көбү 1600–3500 метр бийиктикте болот, ал эми айрым жөө жүрүштөрдөгү ашуулар болжол менен 3900 метрге жетет. Ар бир турдун барагында эң бийик чекит жана эң бийик түнөө жери көрсөтүлгөн, ошондуктан алдын ала баалай аласыз.',
      },
    },
  },
  {
    group: 'altitude',
    sort_order: 7,
    i18n: {
      en: {
        question: 'How do you handle acclimatisation?',
        answer:
          'Routes gain height gradually and include easier days before the highest sections. Common early signs of altitude sickness are headache, nausea, poor sleep and unusual tiredness; tell your guide as soon as you notice them. If you have heart, lung or blood-pressure conditions, please ask your doctor before booking.',
      },
      ru: {
        question: 'Как проходит акклиматизация?',
        answer:
          'Маршруты набирают высоту постепенно, а перед самыми высокими участками есть более лёгкие дни. Частые первые признаки горной болезни — головная боль, тошнота, плохой сон и необычная усталость; сообщите гиду, как только их заметите. Если у вас есть заболевания сердца, лёгких или проблемы с давлением, проконсультируйтесь с врачом до бронирования.',
      },
      ky: {
        question: 'Бийиктикке кантип көнүгөбүз?',
        answer:
          'Маршруттар бийиктикти акырындап алат, эң бийик бөлүктөрдүн алдында жеңилирээк күндөр бар. Тоо оорусунун алгачкы белгилери көбүнчө баш оору, жүрөк айлануу, начар уйку жана адаттан тыш чарчоо; аларды байкаар замат гидге айтыңыз. Жүрөк, өпкө же кан басым боюнча көйгөйүңүз болсо, брондоодон мурун дарыгер менен кеңешиңиз.',
      },
    },
  },
  {
    group: 'altitude',
    sort_order: 8,
    i18n: {
      en: {
        question: 'What happens if someone feels unwell at altitude?',
        answer:
          'Our guides carry a first-aid kit and know the routes down from each camp. If symptoms do not improve with rest, the person descends with a member of the team, which is the most effective treatment for altitude sickness. The rest of the group continues only when everyone is safe.',
      },
      ru: {
        question: 'Что, если на высоте станет плохо?',
        answer:
          'У гидов есть аптечка, и они знают пути спуска от каждой стоянки. Если симптомы не проходят после отдыха, человек спускается вниз вместе с сотрудником команды — это самое действенное средство при горной болезни. Остальная группа продолжает маршрут, только когда все в безопасности.',
      },
      ky: {
        question: 'Бийиктикте ооруп калсак эмне болот?',
        answer:
          'Гиддерде дары-дармек кутусу бар жана алар ар бир токтоочу жайдан ылдый түшүүчү жолдорду билишет. Эс алгандан кийин да белгилер басылбаса, ал адам команданын кызматкери менен төмөн түшөт — бул тоо оорусунда эң натыйжалуу жол. Калган топ баары коопсуз болгондо гана жолун улантат.',
      },
    },
  },

  // --- payment -------------------------------------------------------------
  {
    group: 'payment',
    sort_order: 9,
    i18n: {
      en: {
        question: 'Can I pay on the website?',
        answer:
          'No. The website does not take payments, and we will never ask for card details through a form. After you send an enquiry, our team confirms availability and the final price in a written proposal, together with how and when to pay.',
      },
      ru: {
        question: 'Можно ли оплатить на сайте?',
        answer:
          'Нет. Сайт не принимает оплату, и мы никогда не запрашиваем данные карты через форму. После вашего запроса команда подтверждает наличие мест и итоговую стоимость в письменном предложении, а также сообщает, как и когда оплатить.',
      },
      ky: {
        question: 'Сайттан төлөсө болобу?',
        answer:
          'Жок. Сайт төлөм кабыл албайт жана биз эч качан форма аркылуу карта маалыматын сурабайбыз. Сурам жөнөткөндөн кийин командабыз орун бар-жогун жана акыркы баасын жазуу жүзүндөгү сунушта ырастап, кантип жана качан төлөөнү билдирет.',
      },
    },
  },
  {
    group: 'payment',
    sort_order: 10,
    i18n: {
      en: {
        question: 'Are the prices on the site final?',
        answer:
          'Prices shown are "from" prices per person for the stated group size and season. The final price depends on dates, group size, room type and any add-on experiences, and is fixed only in your written proposal.',
      },
      ru: {
        question: 'Цены на сайте окончательные?',
        answer:
          'На сайте указаны цены «от» на человека для указанного размера группы и сезона. Итоговая стоимость зависит от дат, размера группы, типа размещения и дополнительных впечатлений и фиксируется только в письменном предложении.',
      },
      ky: {
        question: 'Сайттагы баалар акыркыбы?',
        answer:
          'Сайтта көрсөтүлгөн топтун өлчөмү жана мезгил үчүн бир адамга «баштап» баалар берилген. Акыркы баа даталарга, топтун өлчөмүнө, жатакананын түрүнө жана кошумча тажрыйбаларга жараша болуп, жазуу жүзүндөгү сунушта гана бекитилет.',
      },
    },
  },

  // --- cancellation --------------------------------------------------------
  {
    group: 'cancellation',
    sort_order: 11,
    i18n: {
      en: {
        question: 'What if I need to cancel?',
        answer:
          'Our general approach to cancellations is described on the Terms page. The exact deposit and cancellation terms for your trip are always stated in your written proposal, and those are the terms that apply.',
      },
      ru: {
        question: 'Что, если придётся отменить поездку?',
        answer:
          'Общие правила отмены описаны на странице «Условия». Точные условия предоплаты и отмены для вашей поездки всегда указываются в письменном предложении — именно они и действуют.',
      },
      ky: {
        question: 'Сапарды жокко чыгарсам эмне болот?',
        answer:
          'Жокко чыгаруунун жалпы тартиби «Шарттар» барагында жазылган. Сиздин сапарыңыз үчүн алдын ала төлөмдүн жана жокко чыгаруунун так шарттары ар дайым жазуу жүзүндөгү сунушта көрсөтүлөт, жана дал ошолор колдонулат.',
      },
    },
  },
  {
    group: 'cancellation',
    sort_order: 12,
    i18n: {
      en: {
        question: 'What if weather or roads change the plan?',
        answer:
          'In the mountains, snow, rivers or road closures sometimes make part of a route unsafe. In that case your guide chooses a safe alternative, and we explain any difference in cost. How such changes are handled is set out in the Terms and in your proposal.',
      },
      ru: {
        question: 'Что, если погода или дороги изменят план?',
        answer:
          'В горах снег, реки или закрытые дороги иногда делают часть маршрута небезопасной. Тогда гид выбирает безопасный вариант, а мы объясняем возможную разницу в стоимости. Порядок таких изменений описан в «Условиях» и в вашем предложении.',
      },
      ky: {
        question: 'Аба ырайы же жол планды өзгөртсөчү?',
        answer:
          'Тоодо кар, дарыялар же жабылган жолдор кээде маршруттун бир бөлүгүн кооптуу кылат. Мындай учурда гид коопсуз вариантты тандайт, ал эми биз баадагы айырманы түшүндүрөбүз. Мындай өзгөртүүлөрдүн тартиби «Шарттарда» жана сунушуңузда жазылган.',
      },
    },
  },

  // --- safety --------------------------------------------------------------
  {
    group: 'safety',
    sort_order: 13,
    i18n: {
      en: {
        question: 'Do I need travel insurance?',
        answer:
          'Yes. Travel insurance that covers trekking up to 4,000 m, medical treatment and emergency evacuation is required for all our tours. We ask for your policy details before the trip starts.',
      },
      ru: {
        question: 'Нужна ли туристическая страховка?',
        answer:
          'Да. Для всех наших туров обязательна страховка, покрывающая треккинг до высоты 4000 м, медицинскую помощь и экстренную эвакуацию. Данные полиса мы просим прислать до начала поездки.',
      },
      ky: {
        question: 'Саякат камсыздандыруусу керекпи?',
        answer:
          'Ооба. Бардык турлар үчүн 4000 метрге чейинки тоо жүрүшүн, медициналык жардамды жана шашылыш эвакуацияны камтыган камсыздандыруу милдеттүү. Полистин маалыматын сапар башталганга чейин жөнөтүүнү суранабыз.',
      },
    },
  },
  {
    group: 'safety',
    sort_order: 14,
    i18n: {
      en: {
        question: 'How do you keep groups safe in remote areas?',
        answer:
          'Groups are small and always travel with a guide from the region. Guides carry a first-aid kit and a means of communication where there is coverage, and they have the final say on whether a section goes ahead in bad weather. Before each tour our operations team checks the route, transport and accommodation.',
      },
      ru: {
        question: 'Как вы обеспечиваете безопасность вдали от городов?',
        answer:
          'Группы небольшие и всегда идут с гидом из этого региона. У гидов есть аптечка и средства связи там, где есть покрытие, и именно они решают, продолжать ли маршрут в плохую погоду. Перед каждым туром наша операционная команда проверяет маршрут, транспорт и размещение.',
      },
      ky: {
        question: 'Алыскы жерлерде коопсуздук кантип камсыз болот?',
        answer:
          'Топтор чакан жана ар дайым ошол аймактан чыккан гид менен жүрөт. Гиддерде дары-дармек кутусу жана байланыш бар жерде байланыш каражаты болот, ал эми жаман аба ырайында жолду улантуу же токтотуу чечимин алар кабыл алышат. Ар бир турдун алдында биздин операциялык команда маршрутту, транспортту жана жатаканаларды текшерет.',
      },
    },
  },
];

// ---------------------------------------------------------------------------
// 5. Pages
// ---------------------------------------------------------------------------
const home = {
  en: {
    seo_title: 'Jailoo — Highland journeys in Kyrgyzstan',
    seo_description:
      'Small-group journeys to the lakes, valleys and summer pastures of Kyrgyzstan with local guides. Clear prices and a personal reply to every enquiry.',
    hero_title: 'Summer on the high pastures',
    hero_lead: 'Small-group journeys through the Kyrgyz highlands, led by people who live there.',
    tours_title: 'Journeys',
    tours_lead:
      'Treks, lake circuits and slow overland routes from Bishkek, each with a clear outline, level and price.',
    proof_title: 'How we travel',
    proof_1_title: 'Groups of twelve or fewer',
    proof_1_text:
      'No group is larger than twelve travellers, so yurt camps, guesthouses and mountain paths are never crowded on our account.',
    proof_2_title: 'Guides from the regions',
    proof_2_text:
      'Your guides and hosts come from the valleys you travel through, and they speak the language of the families you meet.',
    proof_3_title: 'Clear before you enquire',
    proof_3_text:
      'Every tour shows its route, level, highest point and starting price, and each fact is checked by our operations team before it is published.',
    experiences_title: 'Add a day to remember',
    experiences_lead:
      'Short experiences with local families and craftspeople that you can add to most journeys.',
    map_title: 'Where we travel',
    map_lead: 'From Bishkek to the shores of Issyk-Kul and the high lakes of Naryn.',
    reviews_title: 'From our travellers',
    partner_teaser_title: 'Work with us',
    partner_teaser_text:
      'Do you run a guesthouse or yurt camp, guide in the mountains or keep a craft alive? We are looking for long-term local partners.',
    cta_title: 'Plan your journey',
    cta_text:
      'Tell us your dates and interests. A member of our team will reply personally with a proposal.',
  },
  ru: {
    seo_title: 'Jailoo — путешествия по горам Кыргызстана',
    seo_description:
      'Путешествия малыми группами к озёрам, долинам и летним пастбищам Кыргызстана с гидами из этих мест. Понятные цены и личный ответ на каждый запрос.',
    hero_title: 'Лето на высокогорных пастбищах',
    hero_lead: 'Путешествия малыми группами по горам Кыргызстана с теми, кто здесь живёт.',
    tours_title: 'Маршруты',
    tours_lead:
      'Походы, кольцевые маршруты вокруг озёр и неспешные переезды из Бишкека — у каждого понятная программа, уровень и цена.',
    proof_title: 'Как мы путешествуем',
    proof_1_title: 'Не больше двенадцати человек',
    proof_1_text:
      'В группе не больше двенадцати путешественников, поэтому юрточные лагеря, гостевые дома и горные тропы не переполняются из-за нас.',
    proof_2_title: 'Гиды из этих регионов',
    proof_2_text:
      'Ваши гиды и хозяева родом из тех долин, по которым вы путешествуете, и говорят на языке семей, с которыми вы встретитесь.',
    proof_3_title: 'Всё понятно до запроса',
    proof_3_text:
      'У каждого тура указаны маршрут, уровень сложности, высшая точка и начальная цена, и каждый факт проверяет наша операционная команда перед публикацией.',
    experiences_title: 'Добавьте особенный день',
    experiences_lead:
      'Короткие впечатления с местными семьями и мастерами, которые можно добавить к большинству маршрутов.',
    map_title: 'Где мы путешествуем',
    map_lead: 'От Бишкека до берегов Иссык-Куля и высокогорных озёр Нарына.',
    reviews_title: 'Отзывы путешественников',
    partner_teaser_title: 'Сотрудничество',
    partner_teaser_text:
      'У вас гостевой дом или юрточный лагерь, вы водите группы в горах или храните ремесло? Мы ищем местных партнёров для долгой совместной работы.',
    cta_title: 'Спланируйте путешествие',
    cta_text:
      'Расскажите о датах и интересах. Сотрудник нашей команды лично ответит вам и пришлёт предложение.',
  },
  ky: {
    seo_title: 'Jailoo — Кыргызстандын тоолоруна саякат',
    seo_description:
      'Кыргызстандын көлдөрүнө, өрөөндөрүнө жана жайлоолоруна ошол жердин гиддери менен чакан топто саякат. Түшүнүктүү баалар жана ар бир сурамга жеке жооп.',
    hero_title: 'Бийик жайлоодогу жай',
    hero_lead: 'Кыргыз тоолору боюнча ошол жерде жашагандар жетектеген чакан топтук саякаттар.',
    tours_title: 'Саякаттар',
    tours_lead:
      'Бишкектен башталган жөө жүрүштөр, көлдөрдү айланган маршруттар жана шашылбаган жол сапарлары — ар биринин программасы, деңгээли жана баасы так.',
    proof_title: 'Биз кантип саякаттайбыз',
    proof_1_title: 'Он экиден ашпаган топ',
    proof_1_text:
      'Топто он эки саякатчыдан ашпайт, ошондуктан боз үй лагерлери, конок үйлөр жана тоо чыйырлары биз үчүн толуп кетпейт.',
    proof_2_title: 'Ошол аймактын гиддери',
    proof_2_text:
      'Гиддериңиз жана үй ээлери сиз саякаттаган өрөөндөрдөн чыккан жана жолуккан үй-бүлөлөр менен өз тилинде сүйлөшөт.',
    proof_3_title: 'Сурамга чейин баары ачык',
    proof_3_text:
      'Ар бир турдун маршруту, деңгээли, эң бийик чекити жана баштапкы баасы көрсөтүлгөн, ар бир маалыматты жарыяланганга чейин операциялык командабыз текшерет.',
    experiences_title: 'Эсте кала турган күн',
    experiences_lead:
      'Көпчүлүк саякаттарга кошууга боло турган жергиликтүү үй-бүлөлөр жана чеберлер менен кыска тажрыйбалар.',
    map_title: 'Биз кайда саякаттайбыз',
    map_lead: 'Бишкектен Ысык-Көлдүн жээгине жана Нарындын бийик көлдөрүнө чейин.',
    reviews_title: 'Саякатчылардын пикирлери',
    partner_teaser_title: 'Биз менен иштешиңиз',
    partner_teaser_text:
      'Конок үйүңүз же боз үй лагериңиз барбы, тоодо гид болуп иштейсизби же кол өнөрдү сактап жүрөсүзбү? Биз узак мөөнөттүү жергиликтүү өнөктөштөрдү издеп жатабыз.',
    cta_title: 'Саякатыңызды пландаңыз',
    cta_text:
      'Даталарыңыз жана кызыгууларыңыз тууралуу жазыңыз. Командабыздын кызматкери өзү жооп берип, сунуш жөнөтөт.',
  },
};

const tours = {
  en: {
    seo_title: 'Tours in Kyrgyzstan — Jailoo',
    seo_description:
      'Treks, lake circuits and overland journeys in Issyk-Kul and Naryn for groups of up to twelve. Routes, levels, highest points and starting prices.',
    title: 'Journeys',
    lead:
      'Each journey lists its route day by day, its level, the highest point and a starting price. Choose one as it is, or ask us to adapt it.',
  },
  ru: {
    seo_title: 'Туры по Кыргызстану — Jailoo',
    seo_description:
      'Походы, маршруты вокруг озёр и путешествия по Иссык-Кулю и Нарыну для групп до двенадцати человек. Маршруты, уровни, высоты и цены.',
    title: 'Маршруты',
    lead:
      'Для каждого маршрута указаны программа по дням, уровень, высшая точка и начальная цена. Выберите готовый вариант или попросите нас адаптировать его.',
  },
  ky: {
    seo_title: 'Кыргызстан боюнча турлар — Jailoo',
    seo_description:
      'Он экиге чейинки адамдан турган топтор үчүн Ысык-Көл жана Нарын боюнча жөө жүрүштөр жана көл маршруттары. Маршрут, деңгээл, бийиктик жана баа.',
    title: 'Саякаттар',
    lead:
      'Ар бир саякаттын күнүмдүк программасы, деңгээли, эң бийик чекити жана баштапкы баасы көрсөтүлгөн. Даяр вариантты тандаңыз же аны ылайыкташтырып берүүнү сураныңыз.',
  },
};

const experiencesPage = {
  en: {
    seo_title: 'Experiences with local hosts — Jailoo',
    seo_description:
      'Horse rides, yurt stays, cooking, day treks, a visit to an eagle-hunting family and a shyrdak felt workshop, to add to your journey in Kyrgyzstan.',
    title: 'Experiences',
    lead:
      'Half-day and overnight experiences hosted by families and craftspeople. Most can be added to a journey; some work on their own from Bishkek or Karakol.',
  },
  ru: {
    seo_title: 'Впечатления с местными хозяевами — Jailoo',
    seo_description:
      'Конные прогулки, ночь в юрте, кухня, походы, встреча с семьёй беркутчи и мастер-класс по шырдаку — дополнения к путешествию по Кыргызстану.',
    title: 'Впечатления',
    lead:
      'Впечатления на полдня или с ночёвкой у местных семей и мастеров. Большинство можно добавить к маршруту, а некоторые подходят и как отдельная поездка из Бишкека или Каракола.',
  },
  ky: {
    seo_title: 'Жергиликтүү үй ээлери менен тажрыйба — Jailoo',
    seo_description:
      'Ат минүү, боз үйдө түнөө, улуттук тамак, жөө жүрүш, бүркүтчүнүн үйүнө конок болуу жана шырдак жасоо — Кыргызстандагы саякатыңызга кошумча.',
    title: 'Тажрыйбалар',
    lead:
      'Үй-бүлөлөр жана чеберлер өткөргөн жарым күндүк же түнөмө тажрыйбалар. Көбүн саякатка кошууга болот, кээ бирлери Бишкектен же Караколдон өзүнчө да ылайыктуу.',
  },
};

const partners = {
  en: {
    seo_title: 'Become a local partner — Jailoo',
    seo_description:
      'Guesthouses, guides, horse teams, yurt camps and artisans in Kyrgyzstan: work with Jailoo on fair, clear terms. Tell us about yourself.',
    title: 'Partner with Jailoo',
    lead:
      'Our journeys depend on the people who host, guide and feed our travellers. We are looking for partners who want to work together season after season.',
    who_title: 'Who we work with',
    who_text:
      'Family guesthouses in villages and towns\nMountain and trekking guides\nHorse teams and horsemen\nYurt camps on the jailoo\nArtisans: felt, shyrdak, woodwork and textiles',
    standards_title: 'What we commit to',
    standard_safety:
      'Safety first: clear routes, realistic group sizes, and guides who can turn back when conditions demand it.',
    standard_pay:
      'Fair, agreed rates confirmed in writing before the season, and payment on the terms we agree.',
    standard_environment:
      'Respect for the land: no rubbish left behind, care with water and grazing, and small groups only.',
    steps_title: 'How it works',
    step_1: 'Send us a short message about what you offer and where.',
    step_2: 'We call or visit, and agree on services, standards and rates.',
    step_3: 'We confirm in writing and start with a first group.',
    form_title: 'Tell us about yourself',
    form_lead:
      'A few lines are enough. We reply to every partner message, in Kyrgyz, Russian or English.',
  },
  ru: {
    seo_title: 'Станьте нашим партнёром — Jailoo',
    seo_description:
      'Гостевые дома, гиды, конные команды, юрточные лагеря и мастера Кыргызстана: работайте с Jailoo на честных и понятных условиях.',
    title: 'Партнёрство с Jailoo',
    lead:
      'Наши путешествия держатся на людях, которые принимают, сопровождают и кормят путешественников. Мы ищем партнёров, готовых работать вместе из сезона в сезон.',
    who_title: 'С кем мы работаем',
    who_text:
      'Семейные гостевые дома в сёлах и городах\nГорные и треккинговые гиды\nКонные команды и табунщики\nЮрточные лагеря на джайлоо\nМастера: войлок, шырдак, дерево и текстиль',
    standards_title: 'Наши обязательства',
    standard_safety:
      'Безопасность прежде всего: понятные маршруты, разумный размер групп и гиды, которые могут повернуть назад, если этого требуют условия.',
    standard_pay:
      'Честные согласованные расценки, закреплённые письменно до начала сезона, и оплата на оговорённых условиях.',
    standard_environment:
      'Бережное отношение к земле: никакого мусора, аккуратность с водой и пастбищами, только малые группы.',
    steps_title: 'Как это устроено',
    step_1: 'Напишите нам коротко, что вы предлагаете и где.',
    step_2: 'Мы созваниваемся или приезжаем и согласовываем услуги, стандарты и расценки.',
    step_3: 'Подтверждаем договорённости письменно и начинаем с первой группы.',
    form_title: 'Расскажите о себе',
    form_lead:
      'Достаточно нескольких строк. Мы отвечаем на каждое сообщение от партнёров — на кыргызском, русском или английском.',
  },
  ky: {
    seo_title: 'Биздин өнөктөш болуңуз — Jailoo',
    seo_description:
      'Кыргызстандагы конок үйлөр, гиддер, атчандар, боз үй лагерлери жана чеберлер: Jailoo менен адилет жана ачык шарттарда иштешиңиз.',
    title: 'Jailoo менен өнөктөштүк',
    lead:
      'Биздин саякаттар конокторду тосуп алган, жол көрсөткөн жана тамактандырган адамдарга таянат. Мезгил сайын чогуу иштөөгө даяр өнөктөштөрдү издейбиз.',
    who_title: 'Биз кимдер менен иштейбиз',
    who_text:
      'Айыл жана шаардагы үй-бүлөлүк конок үйлөр\nТоо жана жөө жүрүш гиддери\nАтчан топтор жана жылкычылар\nЖайлоодогу боз үй лагерлери\nЧеберлер: кийиз, шырдак, жыгач жана токума',
    standards_title: 'Биздин милдеттенмелер',
    standard_safety:
      'Коопсуздук биринчи орунда: так маршруттар, акылга сыярлык топтун өлчөмү жана шарт талап кылганда артка кайта алган гиддер.',
    standard_pay:
      'Мезгил башталганга чейин жазуу жүзүндө бекитилген адилет баалар жана макулдашылган шарттарда төлөм.',
    standard_environment:
      'Жерге аяр мамиле: таштанды калтырбайбыз, суу менен жайыттарды сактайбыз, топтор чакан гана.',
    steps_title: 'Бул кантип иштейт',
    step_1: 'Эмне сунуштап жатканыңызды жана кайда экениңизди кыскача жазыңыз.',
    step_2: 'Биз чалабыз же барабыз, кызматтарды, талаптарды жана бааларды макулдашабыз.',
    step_3: 'Жазуу жүзүндө ырастап, биринчи топтон баштайбыз.',
    form_title: 'Өзүңүз жөнүндө жазыңыз',
    form_lead:
      'Бир нече сап жетиштүү. Өнөктөштөрдүн ар бир катына кыргызча, орусча же англисче жооп беребиз.',
  },
};

const about = {
  en: {
    seo_title: 'About Jailoo — Highland journeys from Bishkek',
    seo_description:
      'Jailoo is a Bishkek-based team running small-group journeys in the Kyrgyz highlands with local guides, family hosts and fair, clear terms.',
    title: 'About Jailoo',
    lead:
      'We are a small team in Bishkek planning journeys to the lakes, valleys and summer pastures of Kyrgyzstan with the families who live there.',
    meaning_title: 'What jailoo means',
    meaning_text:
      'In Kyrgyz, a jailoo is a high summer pasture. Each year, once the snow retreats from the mountains, herding families move their horses, sheep and yaks up from the valleys and set up their yurts on these open meadows, often above 2,500 m, for the summer months.\n\nThe seasonal move has shaped Kyrgyz life for centuries: the felt yurt, the food, the horse culture and the habit of welcoming a traveller with tea. Travelling to the jailoo means following that rhythm, arriving when families are there and leaving the pasture as we found it.',
    team_title: 'Our team',
    team_text:
      'Our office in Bishkek plans each journey, and our guides come from the regions we travel through. Guide profiles, with the languages they speak and their certifications, are listed here once they have been confirmed.',
    responsible_title: 'How we travel responsibly',
    responsible_text:
      'Fair, agreed pay for every host, guide and horseman\nSmall groups of no more than twelve travellers\nLeave no trace: we carry out what we carry in\nLocal suppliers for food, transport and lodging\nRespect for local customs, dress and hospitality',
    licences_title: 'Registration and insurance',
    licences_text:
      'Our company registration, tour-operator licence and insurance details are listed in the footer of this site and are available on request.',
  },
  ru: {
    seo_title: 'О Jailoo — путешествия по горам из Бишкека',
    seo_description:
      'Jailoo — команда из Бишкека, которая проводит путешествия малыми группами по горам Кыргызстана с местными гидами и хозяевами на честных условиях.',
    title: 'О Jailoo',
    lead:
      'Мы небольшая команда в Бишкеке и планируем путешествия к озёрам, долинам и летним пастбищам Кыргызстана вместе с семьями, которые там живут.',
    meaning_title: 'Что значит джайлоо',
    meaning_text:
      'По-кыргызски джайлоо — это высокогорное летнее пастбище. Каждый год, когда снег отступает с гор, семьи чабанов перегоняют лошадей, овец и яков из долин наверх и ставят юрты на открытых лугах, часто выше 2500 м, на все летние месяцы.\n\nЭта сезонная кочёвка веками определяла кыргызскую жизнь: войлочная юрта, еда, конная культура и обычай встречать путника чаем. Путешествовать на джайлоо — значит следовать этому ритму: приезжать, когда семьи там, и оставлять пастбище таким, каким мы его нашли.',
    team_title: 'Наша команда',
    team_text:
      'Наш офис в Бишкеке планирует каждое путешествие, а гиды родом из тех регионов, по которым мы ездим. Профили гидов с языками, на которых они говорят, и их сертификатами появятся здесь после подтверждения.',
    responsible_title: 'Ответственный подход',
    responsible_text:
      'Честная согласованная оплата каждому хозяину, гиду и табунщику\nМалые группы — не больше двенадцати человек\nНикаких следов: всё, что принесли, уносим с собой\nМестные поставщики еды, транспорта и жилья\nУважение к местным обычаям, одежде и гостеприимству',
    licences_title: 'Регистрация и страхование',
    licences_text:
      'Данные о регистрации компании, лицензии туроператора и страховании указаны в нижней части сайта и предоставляются по запросу.',
  },
  ky: {
    seo_title: 'Jailoo жөнүндө — Бишкектен тоолорго саякат',
    seo_description:
      'Jailoo — Бишкектеги команда, Кыргызстандын тоолоруна жергиликтүү гиддер жана үй ээлери менен адилет шарттарда чакан топтук саякаттарды уюштурат.',
    title: 'Jailoo жөнүндө',
    lead:
      'Биз Бишкектеги чакан командабыз жана Кыргызстандын көлдөрүнө, өрөөндөрүнө жана жайлоолоруна саякаттарды ошол жерде жашаган үй-бүлөлөр менен бирге пландайбыз.',
    meaning_title: 'Жайлоо деген эмне',
    meaning_text:
      'Кыргызча жайлоо — бул бийик тоодогу жайкы жайыт. Жыл сайын тоодон кар кеткенде малчы үй-бүлөлөр жылкысын, коюн жана топозун өрөөндөн жогору айдап чыгып, көбүнчө 2500 метрден бийик ачык шалбааларга жай бою боз үйлөрүн тигишет.\n\nБул мезгилдик көч кылымдар бою кыргыз турмушун калыптандырып келген: кийиз боз үй, тамак-аш, ат маданияты жана жолоочуну чай менен тосуу салты. Жайлоого саякаттоо — ошол ыргакты ээрчүү: үй-бүлөлөр ошол жерде турганда келип, жайытты кандай тапсак, ошондой калтыруу.',
    team_title: 'Биздин команда',
    team_text:
      'Бишкектеги кеңсебиз ар бир саякатты пландайт, ал эми гиддерибиз биз саякаттаган аймактардан чыккан. Гиддердин профилдери, алар сүйлөгөн тилдер жана сертификаттары ырасталгандан кийин ушул жерде жарыяланат.',
    responsible_title: 'Жоопкерчиликтүү саякат',
    responsible_text:
      'Ар бир үй ээсине, гидге жана жылкычыга адилет, макулдашылган акы\nОн экиден ашпаган чакан топтор\nИз калтырбайбыз: алып келгенибиздин баарын алып кетебиз\nТамак, транспорт жана жатакана үчүн жергиликтүү жеткирүүчүлөр\nЖергиликтүү салттарды, кийим маданиятын жана меймандостукту урматтоо',
    licences_title: 'Каттоо жана камсыздандыруу',
    licences_text:
      'Компаниянын каттоосу, туроператордук лицензиясы жана камсыздандыруусу тууралуу маалымат сайттын төмөнкү бөлүгүндө көрсөтүлгөн жана суралганда берилет.',
  },
};

const plan = {
  en: {
    seo_title: 'Plan your journey — Jailoo',
    seo_description:
      'Send us your dates, group size and interests. Our team in Bishkek replies personally with a proposal and a confirmed price. No payment on the site.',
    title: 'Plan your journey',
    lead:
      'Tell us when you would like to travel, who is coming and what interests you. There is no payment at this stage, only a conversation.',
    channels_title: 'Prefer to message us',
    channels_text:
      'You can also write to us by email, Telegram or WhatsApp. Please mention your dates and the journey you are interested in.',
    response_promise: 'We reply within one working day, Monday to Friday, Bishkek time.',
  },
  ru: {
    seo_title: 'Спланировать путешествие — Jailoo',
    seo_description:
      'Сообщите даты, размер группы и интересы. Наша команда в Бишкеке лично ответит с предложением и подтверждённой ценой. Оплаты на сайте нет.',
    title: 'Спланируйте путешествие',
    lead:
      'Расскажите, когда вы хотели бы поехать, кто едет и что вам интересно. На этом этапе ничего платить не нужно — это просто разговор.',
    channels_title: 'Удобнее написать',
    channels_text:
      'Вы также можете написать нам по электронной почте, в Telegram или WhatsApp. Пожалуйста, укажите даты и интересующий маршрут.',
    response_promise: 'Мы отвечаем в течение одного рабочего дня, с понедельника по пятницу, по времени Бишкека.',
  },
  ky: {
    seo_title: 'Саякатты пландоо — Jailoo',
    seo_description:
      'Даталарды, топтун өлчөмүн жана кызыгууларыңызды жазыңыз. Бишкектеги командабыз сунуш жана ырасталган баа менен жооп берет. Сайтта төлөм жок.',
    title: 'Саякатыңызды пландаңыз',
    lead:
      'Качан саякаттагыңыз келерин, ким барарын жана эмне кызыктырарын жазыңыз. Бул этапта эч нерсе төлөөнүн кереги жок — жөн гана сүйлөшүү.',
    channels_title: 'Жазуу ыңгайлуубу',
    channels_text:
      'Бизге электрондук почта, Telegram же WhatsApp аркылуу да жаза аласыз. Даталарды жана кызыккан маршрутуңузду көрсөтүңүз.',
    response_promise: 'Бишкек убактысы боюнча дүйшөмбүдөн жумага чейин бир иш күнүнүн ичинде жооп беребиз.',
  },
};

const thank_you = {
  en: {
    title: 'Thank you, we have your enquiry',
    lead: 'A member of our team in Bishkek will read it and reply personally within one working day.',
    next_steps:
      'We check availability, guides and permits for your dates.\nWe send you a written proposal with the itinerary and final price.\nYou ask questions, adjust the plan, and confirm when you are ready.',
  },
  ru: {
    title: 'Спасибо, запрос получен',
    lead: 'Сотрудник нашей команды в Бишкеке прочитает его и лично ответит в течение одного рабочего дня.',
    next_steps:
      'Мы проверяем наличие мест, гидов и пропусков на ваши даты.\nПрисылаем письменное предложение с программой и итоговой ценой.\nВы задаёте вопросы, уточняете план и подтверждаете, когда будете готовы.',
  },
  ky: {
    title: 'Рахмат, сурамыңыз келди',
    lead: 'Бишкектеги командабыздын кызматкери аны окуп, бир иш күнүнүн ичинде өзү жооп берет.',
    next_steps:
      'Даталарыңызга орундарды, гиддерди жана уруксат кагаздарды текшеребиз.\nПрограмма жана акыркы баа жазылган сунушту жөнөтөбүз.\nСуроо берип, планды тактап, даяр болгондо ырастайсыз.',
  },
};

const faqPage = {
  en: {
    seo_title: 'Questions about travel in Kyrgyzstan — Jailoo',
    seo_description:
      'Visas and border permits, the best season, altitude, payment, cancellation and insurance for journeys in the Kyrgyz highlands.',
    title: 'Questions and answers',
    lead:
      'Practical answers on visas, seasons, altitude, payment and safety. If your question is not here, write to us.',
  },
  ru: {
    seo_title: 'Вопросы о поездке в Кыргызстан — Jailoo',
    seo_description:
      'Визы и пропуска в погранзону, лучший сезон, высота, оплата, отмена и страхование для путешествий по горам Кыргызстана.',
    title: 'Вопросы и ответы',
    lead:
      'Практичные ответы о визах, сезонах, высоте, оплате и безопасности. Если вашего вопроса здесь нет, напишите нам.',
  },
  ky: {
    seo_title: 'Кыргызстанга сапар тууралуу суроолор — Jailoo',
    seo_description:
      'Виза жана чек ара уруксаты, ылайыктуу мезгил, бийиктик, төлөм, жокко чыгаруу жана камсыздандыруу — Кыргызстандын тоолоруна саякат үчүн.',
    title: 'Суроолор жана жооптор',
    lead:
      'Виза, мезгил, бийиктик, төлөм жана коопсуздук боюнча практикалык жооптор. Сурооңуз бул жерде жок болсо, бизге жазыңыз.',
  },
};

// --- Legal drafts ----------------------------------------------------------
// Bodies are simple markdown. Internal links are root-relative (/privacy,
// /terms, /cookies); the app may prefix them with the locale.

const privacy = {
  version: '1.0',
  effective_date: '2026-11-04',
  en: {
    seo_title: 'Privacy Policy — Jailoo',
    seo_description:
      'How Jailoo collects, uses and protects the personal information you send us when you make an enquiry.',
    title: 'Privacy Policy',
    body: [
      '**Draft for legal review — not yet in force.**',
      '',
      'This policy explains what personal information we collect through this website, why we collect it and what rights you have. Version 1.0, effective 4 November 2026.',
      '',
      '## Who we are',
      '',
      'The controller of your personal information is [Company legal name], registration number [Registration number], [Address], Bishkek, Kyrgyz Republic ("Jailoo", "we", "us"). You can contact us about privacy at [email].',
      '',
      '## What we collect',
      '',
      'When you send an enquiry or a partner application, we collect:',
      '',
      '- your name;',
      '- your email address;',
      '- your phone or WhatsApp number, if you give it;',
      '- the details of your enquiry: preferred dates, group size, tours or experiences of interest and your message;',
      '- the time you gave consent and the version of this policy you agreed to;',
      '- the campaign source of your visit (UTM parameters), if the link you followed contained them.',
      '',
      'Our servers also keep short technical logs (IP address, browser type, time and page requested) to keep the site secure and working.',
      '',
      'We do not ask for payment card details on this website and we do not collect special categories of data through it. If health information becomes relevant to your trip, we will ask for it separately and only with your consent.',
      '',
      '## Why we use it and on what legal basis',
      '',
      '- **Replying to your enquiry** and preparing a proposal: your consent, and steps taken at your request before entering into a contract.',
      '- **Keeping a record of your consent**: our obligation to be able to show that consent was given.',
      '- **Security and preventing abuse** of the enquiry form: our legitimate interest in protecting the site.',
      '- **Understanding which channels bring visitors**, using cookieless, aggregated analytics: our legitimate interest in improving the site.',
      '',
      'We do not use your information for automated decision-making, and we do not sell it. We send marketing messages only if you have separately asked to receive them.',
      '',
      '## Who processes data for us',
      '',
      'We use a small number of service providers who process data on our behalf and under our instructions:',
      '',
      '- **Render** — website and database hosting, EU region (Frankfurt, Germany);',
      '- **Cloudflare** — content delivery and protection against bots and abuse;',
      '- **our email provider** — [Email provider], for sending and receiving email;',
      '- **Telegram** — internal alerts to our staff that a new enquiry has arrived;',
      '- **our analytics provider** — [Analytics provider], cookieless, aggregated statistics.',
      '',
      'When we organise your trip, we share the details needed with the guides, hosts and transport providers involved, and with the authorities where a border-zone permit is required.',
      '',
      'Some of these providers may process data outside the Kyrgyz Republic and outside Europe. Where the GDPR or UK GDPR applies, we rely on appropriate safeguards such as standard contractual clauses.',
      '',
      '## How long we keep it',
      '',
      '- Enquiries and related correspondence: anonymised **24 months after our last contact** with you, unless you become a client, in which case we keep booking records for as long as the law requires.',
      '- Messages identified as spam: deleted after **30 days**.',
      '- Technical server logs: deleted after **30 days**.',
      '',
      '## Your rights',
      '',
      'You have the right to:',
      '',
      '- access the personal information we hold about you;',
      '- have it corrected if it is inaccurate;',
      '- have it deleted;',
      '- object to or restrict its use, and withdraw your consent at any time;',
      '- receive your data in a portable format, where the GDPR or UK GDPR applies.',
      '',
      'To make a request, write to [email]. We answer within **30 days**. Withdrawing consent does not affect the lawfulness of what we did before.',
      '',
      '## Applicable law and complaints',
      '',
      'We process personal information in accordance with the Law of the Kyrgyz Republic "On personal information". For visitors in the European Union, the European Economic Area and the United Kingdom, we also apply the GDPR and the UK GDPR. You may lodge a complaint with the data protection authority in the Kyrgyz Republic or in the country where you live, but we would welcome the chance to resolve any concern first.',
      '',
      '## Cookies',
      '',
      'This site uses one functional cookie to remember your language. See our [Cookie Policy](/cookies).',
      '',
      '## Changes',
      '',
      'If we change this policy, we will publish the new version here with a new version number and date. Each enquiry records the version in force when it was sent.',
    ].join('\n'),
  },
  ru: {
    seo_title: 'Политика конфиденциальности — Jailoo',
    seo_description:
      'Как Jailoo собирает, использует и защищает персональные данные, которые вы отправляете вместе с запросом.',
    title: 'Политика конфиденциальности',
    body: [
      '**Проект для юридической проверки — пока не действует.**',
      '',
      'В этой политике объясняется, какие персональные данные мы собираем через этот сайт, зачем и какие у вас есть права. Версия 1.0, действует с 4 ноября 2026 г.',
      '',
      '## Кто мы',
      '',
      'Оператором (контролёром) ваших персональных данных является [Company legal name], регистрационный номер [Registration number], [Address], Бишкек, Кыргызская Республика («Jailoo», «мы»). По вопросам конфиденциальности пишите на [email].',
      '',
      '## Какие данные мы собираем',
      '',
      'Когда вы отправляете запрос или заявку партнёра, мы получаем:',
      '',
      '- ваше имя;',
      '- адрес электронной почты;',
      '- номер телефона или WhatsApp, если вы его указали;',
      '- детали запроса: желаемые даты, размер группы, интересующие туры или впечатления и ваше сообщение;',
      '- время, когда вы дали согласие, и версию политики, с которой вы согласились;',
      '- источник перехода на сайт (UTM-метки), если они были в ссылке.',
      '',
      'Кроме того, наши серверы ведут краткие технические журналы (IP-адрес, тип браузера, время и запрошенная страница) для безопасности и работы сайта.',
      '',
      'Мы не запрашиваем данные платёжных карт на сайте и не собираем через него специальные категории данных. Если для поездки понадобится информация о здоровье, мы попросим её отдельно и только с вашего согласия.',
      '',
      '## Цели и правовые основания',
      '',
      '- **Ответ на запрос** и подготовка предложения: ваше согласие и действия по вашему запросу до заключения договора.',
      '- **Хранение записи о согласии**: наша обязанность подтвердить, что согласие было дано.',
      '- **Безопасность и защита формы от злоупотреблений**: наш законный интерес в защите сайта.',
      '- **Понимание, откуда приходят посетители**, с помощью обезличенной аналитики без cookie: наш законный интерес в улучшении сайта.',
      '',
      'Мы не принимаем автоматизированных решений на основе ваших данных и не продаём их. Рекламные сообщения отправляем, только если вы отдельно попросили об этом.',
      '',
      '## Кто обрабатывает данные по нашему поручению',
      '',
      'Мы пользуемся услугами небольшого числа поставщиков, которые обрабатывают данные по нашему поручению и по нашим инструкциям:',
      '',
      '- **Render** — хостинг сайта и базы данных, регион ЕС (Франкфурт, Германия);',
      '- **Cloudflare** — доставка контента и защита от ботов и злоупотреблений;',
      '- **почтовый сервис** — [Email provider], отправка и получение писем;',
      '- **Telegram** — внутренние уведомления сотрудникам о новом запросе;',
      '- **сервис аналитики** — [Analytics provider], обезличенная статистика без cookie.',
      '',
      'При организации поездки мы передаём необходимые сведения гидам, хозяевам и перевозчикам, а также государственным органам, если нужен пропуск в пограничную зону.',
      '',
      'Некоторые поставщики могут обрабатывать данные за пределами Кыргызской Республики и Европы. Если применяются GDPR или UK GDPR, мы опираемся на надлежащие гарантии, например стандартные договорные условия.',
      '',
      '## Сроки хранения',
      '',
      '- Запросы и связанная переписка: обезличиваются **через 24 месяца после последнего контакта**, если только вы не стали нашим клиентом — тогда документы о поездке хранятся столько, сколько требует закон.',
      '- Сообщения, признанные спамом: удаляются через **30 дней**.',
      '- Технические журналы серверов: удаляются через **30 дней**.',
      '',
      '## Ваши права',
      '',
      'Вы имеете право:',
      '',
      '- получить доступ к своим персональным данным;',
      '- исправить их, если они неточны;',
      '- потребовать их удаления;',
      '- возразить против обработки или ограничить её и в любой момент отозвать согласие;',
      '- получить свои данные в переносимом формате, если применяются GDPR или UK GDPR.',
      '',
      'Чтобы направить запрос, напишите на [email]. Мы отвечаем в течение **30 дней**. Отзыв согласия не влияет на законность обработки, проведённой до него.',
      '',
      '## Применимое право и жалобы',
      '',
      'Мы обрабатываем персональные данные в соответствии с Законом Кыргызской Республики «Об информации персонального характера». Для посетителей из Европейского союза, Европейской экономической зоны и Великобритании мы также применяем GDPR и UK GDPR. Вы можете подать жалобу в уполномоченный орган по защите персональных данных Кыргызской Республики или страны вашего проживания, но мы будем рады сначала решить вопрос напрямую.',
      '',
      '## Cookie',
      '',
      'Сайт использует один функциональный cookie, чтобы запомнить ваш язык. Подробнее — в [Политике cookie](/cookies).',
      '',
      '## Изменения',
      '',
      'Если мы изменим политику, новая версия будет опубликована здесь с новым номером и датой. В каждом запросе фиксируется версия, действовавшая в момент отправки.',
    ].join('\n'),
  },
  ky: {
    seo_title: 'Купуялык саясаты — Jailoo',
    seo_description:
      'Jailoo сурам менен жөнөткөн жеке маалыматыңызды кантип чогултат, колдонот жана коргойт.',
    title: 'Купуялык саясаты',
    body: [
      '**Юридикалык текшерүү үчүн долбоор — азырынча күчүнө кире элек.**',
      '',
      'Бул саясатта биз ушул сайт аркылуу кандай жеке маалыматтарды чогултарыбыз, эмне үчүн чогултарыбыз жана сиздин кандай укуктарыңыз бар экени түшүндүрүлөт. 1.0 версиясы, 2026-жылдын 4-ноябрынан тартып.',
      '',
      '## Биз кимбиз',
      '',
      'Жеке маалыматыңыздын ээси (контролёру) — [Company legal name], каттоо номери [Registration number], [Address], Бишкек, Кыргыз Республикасы («Jailoo», «биз»). Купуялык маселелери боюнча [email] дарегине жазыңыз.',
      '',
      '## Кандай маалымат чогултабыз',
      '',
      'Сиз сурам же өнөктөштүк арызын жөнөткөндө биз төмөнкүлөрдү алабыз:',
      '',
      '- атыңыз;',
      '- электрондук почтаңыздын дареги;',
      '- көрсөткөн болсоңуз, телефон же WhatsApp номериңиз;',
      '- сурамдын чоо-жайы: каалаган даталар, топтун өлчөмү, кызыккан турлар же тажрыйбалар жана билдирүүңүз;',
      '- макулдук берген убактыңыз жана сиз макул болгон саясаттын версиясы;',
      '- шилтемеде болсо, сайтка кайдан келгениңиз (UTM белгилери).',
      '',
      'Мындан тышкары, серверлерибиз сайттын коопсуздугу жана иштеши үчүн кыскача техникалык журналдарды (IP дарек, браузердин түрү, убакыт жана ачылган барак) жүргүзөт.',
      '',
      'Биз сайтта төлөм картасынын маалыматын сурабайбыз жана ал аркылуу өзгөчө категориядагы маалыматтарды чогултпайбыз. Сапар үчүн ден соолук тууралуу маалымат керек болсо, аны өзүнчө жана сиздин макулдугуңуз менен гана сурайбыз.',
      '',
      '## Максаттар жана укуктук негиздер',
      '',
      '- **Сурамга жооп берүү** жана сунуш даярдоо: сиздин макулдугуңуз жана келишим түзүлгөнгө чейин сиздин өтүнүчүңүз боюнча жасалган аракеттер.',
      '- **Макулдуктун жазуусун сактоо**: макулдук берилгенин көрсөтүү милдетибиз.',
      '- **Коопсуздук жана форманы кыянаттыктан коргоо**: сайтты коргоодогу мыйзамдуу кызыкчылыгыбыз.',
      '- **Конокторубуз кайдан келерин түшүнүү** — cookie колдонбогон, жалпыланган аналитика аркылуу: сайтты жакшыртуудагы мыйзамдуу кызыкчылыгыбыз.',
      '',
      'Маалыматыңыздын негизинде автоматтык чечим кабыл албайбыз жана аны сатпайбыз. Жарнамалык билдирүүлөрдү өзүнчө сураган учурда гана жөнөтөбүз.',
      '',
      '## Маалыматты биздин тапшырма менен ким иштетет',
      '',
      'Биз маалыматты биздин тапшырмабыз жана көрсөтмөбүз боюнча иштеткен бир нече кызмат көрсөтүүчүнү колдонобуз:',
      '',
      '- **Render** — сайт жана маалымат базасы үчүн хостинг, ЕБ аймагы (Франкфурт, Германия);',
      '- **Cloudflare** — мазмунду жеткирүү жана боттордон, кыянаттыктан коргоо;',
      '- **почта кызматы** — [Email provider], каттарды жөнөтүү жана алуу;',
      '- **Telegram** — кызматкерлерге жаңы сурам келгени тууралуу ички билдирүүлөр;',
      '- **аналитика кызматы** — [Analytics provider], cookie колдонбогон жалпыланган статистика.',
      '',
      'Сапарыңызды уюштурганда керектүү маалыматты тиешелүү гиддерге, үй ээлерине жана ташуучуларга, ошондой эле чек ара аймагына уруксат керек болсо мамлекеттик органдарга беребиз.',
      '',
      'Айрым кызмат көрсөтүүчүлөр маалыматты Кыргыз Республикасынан жана Европадан тышкары иштетиши мүмкүн. GDPR же UK GDPR колдонулган учурда биз стандарттык келишим шарттары сыяктуу тийиштүү кепилдиктерге таянабыз.',
      '',
      '## Сактоо мөөнөттөрү',
      '',
      '- Сурамдар жана ага байланыштуу кат алышуу: **акыркы байланыштан 24 ай өткөндөн кийин** жашырын маалыматка айландырылат; эгер сиз кардарыбыз болуп калсаңыз, сапар документтери мыйзам талап кылган мөөнөткө сакталат.',
      '- Спам деп табылган билдирүүлөр: **30 күндөн** кийин өчүрүлөт.',
      '- Сервердин техникалык журналдары: **30 күндөн** кийин өчүрүлөт.',
      '',
      '## Сиздин укуктарыңыз',
      '',
      'Сиз төмөнкүлөргө укуктуусуз:',
      '',
      '- биз сактаган жеке маалыматыңыз менен таанышуу;',
      '- туура эмес болсо, аны оңдотуу;',
      '- аны өчүртүү;',
      '- аны иштетүүгө каршы чыгуу же чектөө жана макулдугуңузду каалаган убакта кайтарып алуу;',
      '- GDPR же UK GDPR колдонулса, маалыматыңызды көчүрүүгө ыңгайлуу форматта алуу.',
      '',
      'Өтүнүч жөнөтүү үчүн [email] дарегине жазыңыз. Биз **30 күндүн** ичинде жооп беребиз. Макулдукту кайтарып алуу ага чейинки иштетүүнүн мыйзамдуулугуна таасир этпейт.',
      '',
      '## Колдонулуучу мыйзам жана даттануулар',
      '',
      'Биз жеке маалыматтарды Кыргыз Республикасынын «Жеке мүнөздөгү маалымат жөнүндө» мыйзамына ылайык иштетебиз. Европа Биримдигинен, Европа экономикалык аймагынан жана Улуу Британиядан келген конокторго карата GDPR жана UK GDPR да колдонулат. Кыргыз Республикасынын же өзүңүз жашаган өлкөнүн жеке маалыматтарды коргоо боюнча ыйгарым укуктуу органына даттанууга укуктуусуз, бирок адегенде маселени түз чечүүгө даярбыз.',
      '',
      '## Cookie файлдары',
      '',
      'Сайт тилиңизди эстеп калуу үчүн бир гана функционалдык cookie колдонот. Толугураак — [Cookie саясатында](/cookies).',
      '',
      '## Өзгөртүүлөр',
      '',
      'Саясатты өзгөртсөк, жаңы версиясы жаңы номер жана дата менен ушул жерде жарыяланат. Ар бир сурамда ал жөнөтүлгөн учурда күчүндө болгон версия белгиленет.',
    ].join('\n'),
  },
};

const terms = {
  version: '1.0',
  effective_date: '2026-11-04',
  en: {
    seo_title: 'Terms of Travel — Jailoo',
    seo_description:
      'How estimates, proposals, deposits and cancellations work for Jailoo journeys, and the responsibilities of the operator and the traveller.',
    title: 'Terms of Travel',
    body: [
      '**Draft for legal review — not yet in force.**',
      '',
      'These terms describe how we prepare, confirm and run journeys with [Company legal name], registration number [Registration number], [Address], Bishkek, Kyrgyz Republic ("Jailoo", "we", "us"). Version 1.0, effective 4 November 2026.',
      '',
      '## Prices and estimates on the website',
      '',
      'Prices on this website are "from" prices per person and are given for information only. Estimates shown on the site or sent before a proposal are **not binding** and do not reserve a place. The website does not take payments.',
      '',
      '## How a booking is confirmed',
      '',
      'After you send an enquiry, we prepare a **written proposal** with the itinerary, inclusions, the final price, the deposit and payment schedule, and the cancellation terms for your trip. A booking is confirmed only when you have accepted the proposal in writing and we have confirmed receipt of the deposit. If anything in the proposal differs from these general terms, the proposal applies.',
      '',
      '## Deposit and payment',
      '',
      'The amount of the deposit, the due date of the balance and the accepted payment methods are stated in your proposal. We never ask for card details through this website.',
      '',
      '## Cancellation by you',
      '',
      'Please tell us in writing if you need to cancel. The exact cancellation terms are stated in your proposal. As a general guide, we expect to use the following schedule (**draft, subject to legal review**):',
      '',
      '- more than 60 days before the start: the deposit is retained, any further payments are refunded;',
      '- 59 to 30 days before the start: 50% of the total price;',
      '- 29 to 15 days before the start: 75% of the total price;',
      '- fewer than 15 days before the start, or no-show: 100% of the total price.',
      '',
      'Costs already paid to third parties on your behalf, such as border-zone permit fees, may not be refundable. We strongly recommend travel insurance that covers cancellation.',
      '',
      '## Changes and cancellation by us',
      '',
      'Mountain conditions change. Your guide may alter the route, order of days or accommodation for safety reasons, because of weather, road or river conditions, or decisions of the authorities. We will offer a comparable alternative where possible and explain any difference in cost.',
      '',
      'If we must cancel a confirmed journey for reasons within our control, we refund all payments you have made to us. If a journey does not reach the minimum group size stated in the proposal, we will tell you no later than the date stated there and offer other dates or a full refund.',
      '',
      '## Our responsibilities',
      '',
      '- to provide the services described in your proposal with reasonable skill and care;',
      '- to work with guides, drivers and hosts we have checked, and to keep group sizes as stated;',
      '- to give you accurate pre-departure information, including level, altitude and kit list;',
      '- to help you promptly if something goes wrong during the journey.',
      '',
      '## Your responsibilities',
      '',
      '- to hold valid travel insurance covering medical treatment, trekking up to 4,000 m and emergency evacuation, and to send us the policy details before departure;',
      '- to make sure your fitness and health are suitable for the level of the journey, and to tell us about any condition that may affect your safety or that of the group;',
      '- to hold a valid passport and any visa needed for your nationality;',
      '- to follow your guide\'s safety instructions, including decisions to turn back;',
      '- to respect local laws, customs and the hosts and communities you visit.',
      '',
      '## Border-zone permits',
      '',
      'Some areas, including Kel-Suu and parts of At-Bashy district, require a border-zone permit. We apply for it on your behalf using a copy of your passport; processing usually takes about 30 days. Permits are issued by the authorities, and we cannot guarantee their issue or timing. If a permit is refused or delayed, we will offer an alternative route.',
      '',
      '## Force majeure',
      '',
      'We are not liable for failure to perform or for delay caused by events beyond our reasonable control, such as natural disasters, extreme weather, epidemics, border closures, unrest or government action. In such cases we will work with you to find an alternative or, where services cannot be provided, refund the costs we are able to recover.',
      '',
      '## Liability',
      '',
      'Nothing in these terms limits liability that cannot be limited by law. Otherwise, our liability is limited to the total price of your journey.',
      '',
      '## Complaints and applicable law',
      '',
      'If you have a concern during the journey, please tell your guide straight away so we can try to resolve it. After the journey, write to [email]. These terms are governed by the law of the Kyrgyz Republic, without prejudice to any mandatory consumer protections in your country of residence.',
      '',
      'How we use your personal information is described in our [Privacy Policy](/privacy).',
    ].join('\n'),
  },
  ru: {
    seo_title: 'Условия путешествий — Jailoo',
    seo_description:
      'Как работают предварительные расчёты, предложения, предоплата и отмена в путешествиях Jailoo, а также обязанности туроператора и путешественника.',
    title: 'Условия путешествий',
    body: [
      '**Проект для юридической проверки — пока не действует.**',
      '',
      'Эти условия описывают, как [Company legal name], регистрационный номер [Registration number], [Address], Бишкек, Кыргызская Республика («Jailoo», «мы»), готовит, подтверждает и проводит путешествия. Версия 1.0, действует с 4 ноября 2026 г.',
      '',
      '## Цены и предварительные расчёты на сайте',
      '',
      'Цены на сайте указаны «от» на человека и носят информационный характер. Предварительные расчёты на сайте или до отправки предложения **не являются обязательными** и не бронируют место. Сайт не принимает оплату.',
      '',
      '## Как подтверждается бронирование',
      '',
      'После вашего запроса мы готовим **письменное предложение** с программой, перечнем включённых услуг, итоговой ценой, размером и сроками предоплаты и условиями отмены для вашей поездки. Бронирование считается подтверждённым только после того, как вы письменно приняли предложение, а мы подтвердили получение предоплаты. Если предложение расходится с этими общими условиями, действует предложение.',
      '',
      '## Предоплата и оплата',
      '',
      'Размер предоплаты, срок оплаты остатка и способы оплаты указываются в вашем предложении. Мы никогда не запрашиваем данные карты через этот сайт.',
      '',
      '## Отмена с вашей стороны',
      '',
      'Если вам нужно отменить поездку, сообщите нам письменно. Точные условия отмены указаны в вашем предложении. В качестве общего ориентира мы предполагаем следующий порядок (**проект, требует юридической проверки**):',
      '',
      '- более чем за 60 дней до начала: предоплата удерживается, остальные платежи возвращаются;',
      '- за 59–30 дней до начала: 50% общей стоимости;',
      '- за 29–15 дней до начала: 75% общей стоимости;',
      '- менее чем за 15 дней до начала или неявка: 100% общей стоимости.',
      '',
      'Расходы, уже оплаченные третьим лицам от вашего имени, например сборы за пропуск в погранзону, могут не возвращаться. Мы настоятельно рекомендуем страховку, покрывающую отмену поездки.',
      '',
      '## Изменения и отмена с нашей стороны',
      '',
      'Условия в горах меняются. Гид может изменить маршрут, порядок дней или размещение ради безопасности — из-за погоды, состояния дорог и рек или решений властей. По возможности мы предложим равноценную замену и объясним разницу в стоимости.',
      '',
      'Если мы вынуждены отменить подтверждённое путешествие по причинам, зависящим от нас, мы возвращаем все полученные от вас платежи. Если группа не набирает минимальное число участников, указанное в предложении, мы сообщим об этом не позднее указанной там даты и предложим другие даты или полный возврат.',
      '',
      '## Наши обязанности',
      '',
      '- оказывать услуги, описанные в предложении, добросовестно и профессионально;',
      '- работать с проверенными нами гидами, водителями и хозяевами и соблюдать заявленный размер групп;',
      '- предоставлять точную информацию перед поездкой, включая уровень сложности, высоту и список снаряжения;',
      '- оперативно помогать, если во время поездки что-то пошло не так.',
      '',
      '## Ваши обязанности',
      '',
      '- иметь действующую страховку, покрывающую медицинскую помощь, треккинг до 4000 м и экстренную эвакуацию, и прислать нам данные полиса до начала поездки;',
      '- убедиться, что ваша физическая форма и здоровье соответствуют уровню маршрута, и сообщить нам о состояниях, которые могут повлиять на вашу безопасность или безопасность группы;',
      '- иметь действующий паспорт и визу, если она требуется для вашего гражданства;',
      '- выполнять указания гида по безопасности, в том числе решение повернуть назад;',
      '- уважать местные законы, обычаи, хозяев и общины, у которых вы бываете.',
      '',
      '## Пропуска в пограничную зону',
      '',
      'Для посещения некоторых районов, в том числе Кель-Суу и части Ат-Башинского района, нужен пропуск в пограничную зону. Мы оформляем его за вас по копии паспорта; обычно это занимает около 30 дней. Пропуска выдают государственные органы, и мы не можем гарантировать их выдачу или сроки. Если в пропуске отказано или он задерживается, мы предложим другой маршрут.',
      '',
      '## Форс-мажор',
      '',
      'Мы не несём ответственности за неисполнение или задержку, вызванные обстоятельствами вне нашего разумного контроля: стихийными бедствиями, экстремальной погодой, эпидемиями, закрытием границ, беспорядками или действиями властей. В таких случаях мы вместе с вами ищем замену, а если услуги оказать невозможно, возвращаем те расходы, которые сможем вернуть.',
      '',
      '## Ответственность',
      '',
      'Ничто в этих условиях не ограничивает ответственность, которую нельзя ограничить по закону. В остальном наша ответственность ограничена общей стоимостью вашего путешествия.',
      '',
      '## Претензии и применимое право',
      '',
      'Если во время поездки что-то вас беспокоит, сразу скажите гиду, чтобы мы могли попытаться всё исправить. После поездки пишите на [email]. Эти условия регулируются правом Кыргызской Республики без ущерба для обязательных норм защиты прав потребителей в стране вашего проживания.',
      '',
      'Как мы используем ваши персональные данные, описано в [Политике конфиденциальности](/privacy).',
    ].join('\n'),
  },
  ky: {
    seo_title: 'Саякат шарттары — Jailoo',
    seo_description:
      'Jailoo саякаттарында болжолдуу эсеп, сунуш, алдын ала төлөм жана жокко чыгаруу кантип иштейт, ошондой эле туроператор менен саякатчынын милдеттери.',
    title: 'Саякат шарттары',
    body: [
      '**Юридикалык текшерүү үчүн долбоор — азырынча күчүнө кире элек.**',
      '',
      'Бул шарттарда [Company legal name], каттоо номери [Registration number], [Address], Бишкек, Кыргыз Республикасы («Jailoo», «биз») саякаттарды кантип даярдап, ырастап жана өткөрөрү жазылган. 1.0 версиясы, 2026-жылдын 4-ноябрынан тартып.',
      '',
      '## Сайттагы баалар жана болжолдуу эсептер',
      '',
      'Сайттагы баалар бир адамга «баштап» көрсөтүлөт жана маалымат үчүн гана берилет. Сайтта же сунушка чейин жөнөтүлгөн болжолдуу эсептер **милдеттүү эмес** жана орунду брондобойт. Сайт төлөм кабыл албайт.',
      '',
      '## Брондоо кантип ырасталат',
      '',
      'Сурамыңыздан кийин биз сапарыңыз үчүн программа, кирген кызматтар, акыркы баа, алдын ала төлөмдүн өлчөмү жана мөөнөтү, жокко чыгаруу шарттары жазылган **жазуу жүзүндөгү сунуш** даярдайбыз. Сиз сунушту жазуу жүзүндө кабыл алып, биз алдын ала төлөмдү алганыбызды ырастагандан кийин гана брондоо ырасталды деп эсептелет. Сунуш бул жалпы шарттардан айырмаланса, сунуш колдонулат.',
      '',
      '## Алдын ала төлөм жана төлөө',
      '',
      'Алдын ала төлөмдүн өлчөмү, калган сумманы төлөө мөөнөтү жана төлөө жолдору сунушуңузда көрсөтүлөт. Биз эч качан бул сайт аркылуу карта маалыматын сурабайбыз.',
      '',
      '## Сиз тараптан жокко чыгаруу',
      '',
      'Сапарды жокко чыгаруу керек болсо, бизге жазуу жүзүндө кабарлаңыз. Жокко чыгаруунун так шарттары сунушуңузда көрсөтүлөт. Жалпы багыт катары төмөнкү тартипти колдонууну болжоп жатабыз (**долбоор, юридикалык текшерүүнү талап кылат**):',
      '',
      '- башталышына 60 күндөн ашык калганда: алдын ала төлөм кармалып калат, калган төлөмдөр кайтарылат;',
      '- башталышына 59–30 күн калганда: жалпы баанын 50%;',
      '- башталышына 29–15 күн калганда: жалпы баанын 75%;',
      '- башталышына 15 күндөн аз калганда же келбей калганда: жалпы баанын 100%.',
      '',
      'Сиздин атыңыздан үчүнчү тараптарга төлөнүп койгон чыгымдар, мисалы чек ара аймагына уруксат үчүн төлөмдөр, кайтарылбашы мүмкүн. Сапарды жокко чыгарууну камтыган камсыздандырууну сөзсүз сунуштайбыз.',
      '',
      '## Биз тараптан өзгөртүү жана жокко чыгаруу',
      '',
      'Тоодогу шарттар өзгөрүп турат. Гид коопсуздук үчүн — аба ырайынан, жолдордун жана дарыялардын абалынан же бийликтин чечимдеринен улам — маршрутту, күндөрдүн тартибин же жатаканаларды өзгөртүшү мүмкүн. Мүмкүн болушунча тең баалуу альтернатива сунуштап, баадагы айырманы түшүндүрөбүз.',
      '',
      'Эгер ырасталган саякатты өзүбүзгө байланыштуу себептер менен жокко чыгарууга аргасыз болсок, сизден алган бардык төлөмдөрдү кайтарабыз. Топ сунушта көрсөтүлгөн эң аз катышуучулар санына жетпесе, биз бул тууралуу ошол жерде белгиленген датадан кечиктирбей кабарлап, башка даталарды же толук кайтарууну сунуштайбыз.',
      '',
      '## Биздин милдеттер',
      '',
      '- сунушта жазылган кызматтарды ак ниеттүүлүк жана кесипкөйлүк менен көрсөтүү;',
      '- өзүбүз текшерген гиддер, айдоочулар жана үй ээлери менен иштөө жана топтун айтылган өлчөмүн сактоо;',
      '- сапар алдында так маалымат берүү, анын ичинде деңгээли, бийиктиги жана жабдуулардын тизмеси;',
      '- сапар учурунда бир нерсе туура эмес болсо, тез жардам берүү.',
      '',
      '## Сиздин милдеттериңиз',
      '',
      '- медициналык жардамды, 4000 метрге чейинки тоо жүрүшүн жана шашылыш эвакуацияны камтыган жарактуу камсыздандыруусу болуу жана полистин маалыматын сапарга чейин жөнөтүү;',
      '- ден соолугуңуз жана дене даярдыгыңыз маршруттун деңгээлине ылайык экенин текшерүү, өзүңүздүн же топтун коопсуздугуна таасир этиши мүмкүн болгон абал тууралуу бизге айтуу;',
      '- жарактуу паспортуңуз жана жарандыгыңызга талап кылынса визаңыз болуу;',
      '- гиддин коопсуздук боюнча көрсөтмөлөрүн, анын ичинде артка кайтуу чечимин аткаруу;',
      '- жергиликтүү мыйзамдарды, салттарды, үй ээлерин жана барган коомчулуктарды урматтоо.',
      '',
      '## Чек ара аймагына уруксат',
      '',
      'Айрым жерлерге, анын ичинде Көл-Суу жана Ат-Башы районунун бир бөлүгүнө, чек ара аймагына уруксат керек. Аны паспортуңуздун көчүрмөсү менен сиздин атыңыздан биз тариздейбиз; адатта болжол менен 30 күн талап кылынат. Уруксатты мамлекеттик органдар берет, ошондуктан анын берилишине же мөөнөтүнө кепилдик бере албайбыз. Уруксат берилбесе же кечиксе, башка маршрут сунуштайбыз.',
      '',
      '## Форс-мажор',
      '',
      'Биздин акылга сыярлык көзөмөлүбүздөн тышкаркы жагдайлардан — табигый кырсыктардан, катаал аба ырайынан, эпидемиялардан, чек аранын жабылышынан, баш аламандыктан же бийликтин аракеттеринен — келип чыккан аткарбоо же кечигүү үчүн жооп бербейбиз. Мындай учурда сиз менен бирге альтернатива издейбиз, ал эми кызматты көрсөтүү мүмкүн болбосо, кайтарып ала алган чыгымдарды кайтарабыз.',
      '',
      '## Жоопкерчилик',
      '',
      'Бул шарттардагы эч нерсе мыйзам боюнча чектөөгө болбогон жоопкерчиликти чектебейт. Калган учурларда биздин жоопкерчилик саякатыңыздын жалпы баасы менен чектелет.',
      '',
      '## Даттануулар жана колдонулуучу мыйзам',
      '',
      'Сапар учурунда бир нерсе тынчсыздандырса, аны оңдоого аракет кылышыбыз үчүн гидге дароо айтыңыз. Сапардан кийин [email] дарегине жазыңыз. Бул шарттар Кыргыз Республикасынын мыйзамдары менен жөнгө салынат, бирок сиз жашаган өлкөнүн керектөөчүлөрдү коргоо боюнча милдеттүү ченемдерине зыян келтирбейт.',
      '',
      'Жеке маалыматыңызды кантип колдонорубуз [Купуялык саясатында](/privacy) жазылган.',
    ].join('\n'),
  },
};

const cookies = {
  version: '1.0',
  effective_date: '2026-11-04',
  en: {
    seo_title: 'Cookie Policy — Jailoo',
    seo_description:
      'Jailoo uses a single functional cookie to remember your language, and cookieless analytics. No advertising or tracking cookies.',
    title: 'Cookie Policy',
    body: [
      '**Draft for legal review — not yet in force.**',
      '',
      'This policy explains which cookies this website uses. Version 1.0, effective 4 November 2026. The site is operated by [Company legal name], [Address] ([email]).',
      '',
      '## The short version',
      '',
      'We use **one functional cookie** to remember your language. We do not use advertising, marketing or cross-site tracking cookies, so we do not show a cookie banner.',
      '',
      '## Cookies we use',
      '',
      '- **lang** — remembers the language you chose (English, Russian or Kyrgyz). Functional, set by us, kept for **12 months**. It contains only a language code.',
      '',
      '## Analytics without cookies',
      '',
      'To understand how the site is used, we use a cookieless analytics service ([Analytics provider]). It does not store anything on your device and reports only aggregated statistics, such as page views and the source of visits.',
      '',
      '## Staff back office',
      '',
      'Our staff back office uses a session cookie to keep authorised staff signed in. It is set only for staff who log in and is never set for visitors to the public website.',
      '',
      '## Security services',
      '',
      'Our content delivery and bot protection provider, Cloudflare, may set strictly necessary cookies in specific cases, for example to tell real visitors from automated traffic. These are used only for security.',
      '',
      '## Managing cookies',
      '',
      'You can delete or block cookies in your browser settings. If you block the **lang** cookie, the site will still work, but it may not remember your language next time.',
      '',
      '## If this changes',
      '',
      'If we ever add cookies that are not strictly necessary, such as analytics or marketing cookies, we will update this policy and ask for your consent with a cookie banner before setting them.',
      '',
      'For more on how we handle personal information, see our [Privacy Policy](/privacy).',
    ].join('\n'),
  },
  ru: {
    seo_title: 'Политика cookie — Jailoo',
    seo_description:
      'Jailoo использует один функциональный cookie, чтобы запомнить язык, и аналитику без cookie. Никаких рекламных и отслеживающих cookie.',
    title: 'Политика cookie',
    body: [
      '**Проект для юридической проверки — пока не действует.**',
      '',
      'В этой политике объясняется, какие cookie использует сайт. Версия 1.0, действует с 4 ноября 2026 г. Оператор сайта — [Company legal name], [Address] ([email]).',
      '',
      '## Коротко',
      '',
      'Мы используем **один функциональный cookie**, чтобы запомнить ваш язык. Мы не используем рекламные, маркетинговые и межсайтовые отслеживающие cookie, поэтому баннер о cookie не показываем.',
      '',
      '## Какие cookie мы используем',
      '',
      '- **lang** — запоминает выбранный язык (английский, русский или кыргызский). Функциональный, устанавливается нами, хранится **12 месяцев**. Содержит только код языка.',
      '',
      '## Аналитика без cookie',
      '',
      'Чтобы понимать, как используется сайт, мы применяем сервис аналитики без cookie ([Analytics provider]). Он ничего не сохраняет на вашем устройстве и показывает только обобщённую статистику, например число просмотров страниц и источники посещений.',
      '',
      '## Служебный раздел для сотрудников',
      '',
      'В служебном разделе для сотрудников используется сессионный cookie, чтобы авторизованные сотрудники оставались в системе. Он устанавливается только сотрудникам при входе и никогда — посетителям публичного сайта.',
      '',
      '## Службы безопасности',
      '',
      'Наш поставщик доставки контента и защиты от ботов Cloudflare в отдельных случаях может устанавливать строго необходимые cookie, например чтобы отличить живых посетителей от автоматического трафика. Они используются только для безопасности.',
      '',
      '## Управление cookie',
      '',
      'Вы можете удалить или заблокировать cookie в настройках браузера. Если заблокировать cookie **lang**, сайт продолжит работать, но может не запомнить ваш язык при следующем визите.',
      '',
      '## Если что-то изменится',
      '',
      'Если мы когда-нибудь добавим cookie, которые не являются строго необходимыми, например аналитические или маркетинговые, мы обновим эту политику и попросим ваше согласие через баннер до их установки.',
      '',
      'Подробнее о том, как мы обращаемся с персональными данными, — в [Политике конфиденциальности](/privacy).',
    ].join('\n'),
  },
  ky: {
    seo_title: 'Cookie саясаты — Jailoo',
    seo_description:
      'Jailoo тилиңизди эстеп калуу үчүн бир функционалдык cookie жана cookie колдонбогон аналитиканы колдонот. Жарнамалык же көз салуучу cookie жок.',
    title: 'Cookie саясаты',
    body: [
      '**Юридикалык текшерүү үчүн долбоор — азырынча күчүнө кире элек.**',
      '',
      'Бул саясатта сайт кандай cookie файлдарын колдонору түшүндүрүлөт. 1.0 версиясы, 2026-жылдын 4-ноябрынан тартып. Сайттын ээси — [Company legal name], [Address] ([email]).',
      '',
      '## Кыскача',
      '',
      'Биз тилиңизди эстеп калуу үчүн **бир гана функционалдык cookie** колдонобуз. Жарнамалык, маркетингдик же сайттар аралык көз салуучу cookie колдонбойбуз, ошондуктан cookie баннерин көрсөтпөйбүз.',
      '',
      '## Биз колдонгон cookie',
      '',
      '- **lang** — сиз тандаган тилди (англис, орус же кыргыз) эстеп калат. Функционалдык, биз тарабыздан коюлат, **12 ай** сакталат. Анда тилдин коду гана болот.',
      '',
      '## Cookie колдонбогон аналитика',
      '',
      'Сайт кантип колдонуларын түшүнүү үчүн cookie колдонбогон аналитика кызматын ([Analytics provider]) пайдаланабыз. Ал түзмөгүңүздө эч нерсе сактабайт жана баракчаларды көрүү саны, келүү булактары сыяктуу жалпыланган статистиканы гана көрсөтөт.',
      '',
      '## Кызматкерлер үчүн ички бөлүм',
      '',
      'Кызматкерлердин ички бөлүмүндө уруксаты бар кызматкерлер системада кала бериши үчүн сессиялык cookie колдонулат. Ал кирген кызматкерлерге гана коюлат жана коомдук сайттын конокторуна эч качан коюлбайт.',
      '',
      '## Коопсуздук кызматтары',
      '',
      'Мазмунду жеткирүү жана боттордон коргоо боюнча кызмат көрсөтүүчүбүз Cloudflare айрым учурларда, мисалы чыныгы конокторду автоматтык трафиктен айырмалоо үчүн, катуу зарыл cookie коюшу мүмкүн. Алар коопсуздук үчүн гана колдонулат.',
      '',
      '## Cookie файлдарын башкаруу',
      '',
      'Cookie файлдарын браузериңиздин жөндөөлөрүнөн өчүрүп же бөгөттөй аласыз. **lang** cookie бөгөттөлсө, сайт иштей берет, бирок кийинки жолу тилиңизди эстебей калышы мүмкүн.',
      '',
      '## Эгер бул өзгөрсө',
      '',
      'Эгер катуу зарыл эмес cookie файлдарын, мисалы аналитикалык же маркетингдик cookie кошсок, бул саясатты жаңылап, аларды коюудан мурун баннер аркылуу макулдугуңузду сурайбыз.',
      '',
      'Жеке маалыматты кантип колдонорубуз тууралуу толугураак — [Купуялык саясатында](/privacy).',
    ].join('\n'),
  },
};

export const pages = {
  home,
  tours,
  experiences: experiencesPage,
  partners,
  about,
  plan,
  thank_you,
  faq: faqPage,
  privacy,
  terms,
  cookies,
};

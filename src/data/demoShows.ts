import type { RawEpisode, TmdbShowDetails } from '../types/tmdb';

export interface DemoShowBundle {
  show: TmdbShowDetails;
  episodes: RawEpisode[];
  tagline: string;
}

export const DEMO_SHOWS: DemoShowBundle[] = [
  {
    tagline: 'Terminée · 5 saisons · Final de mi-saison & Final de série',
    show: {
      id: 1396,
      name: 'Breaking Bad',
      first_air_date: '2008-01-20',
      number_of_seasons: 5,
      vote_average: 8.9,
      poster_path: null,
      status: 'Ended',
      in_production: false,
      homepage: 'https://www.amc.com/shows/breaking-bad',
      external_ids: {
        imdb_id: 'tt0903747',
        tvdb_id: 81189,
        wikidata_id: 'Q1079',
      },
      genres: [{ id: 18, name: 'Drame' }, { id: 80, name: 'Crime' }],
      overview:
        'Un professeur de chimie atteint d’un cancer du poumon inopérable s’associe à un ancien élève pour fabriquer et vendre de la méthamphétamine afin d’assurer l’avenir financier de sa famille.',
      seasons: [
        { season_number: 1, episode_count: 7, name: 'Saison 1' },
        { season_number: 2, episode_count: 13, name: 'Saison 2' },
        { season_number: 3, episode_count: 13, name: 'Saison 3' },
        { season_number: 4, episode_count: 13, name: 'Saison 4' },
        { season_number: 5, episode_count: 16, name: 'Saison 5' },
      ],
      next_episode_to_air: null,
    },
    episodes: [
      { s: 1, e: 1, title: 'Chute libre', secondaryTitle: 'Pilot', overview: 'Walter White découvre qu’il est atteint d’un cancer et décide de se lancer dans la chimie clandestine avec Jesse Pinkman.', air: '2008-01-20', rating: 8.3, votes: 492, still: '', episodeType: 'standard' },
      { s: 1, e: 2, title: 'Le Choix', secondaryTitle: "Cat's in the Bag...", overview: 'Walter et Jesse tentent de se débarrasser de deux corps dans le désert.', air: '2008-01-27', rating: 8.1, votes: 380, still: '', episodeType: 'standard' },
      { s: 1, e: 3, title: 'Dérapage', secondaryTitle: "...And the Bag's in the River", overview: 'Walter doit prendre une décision irréversible concernant Krazy-8.', air: '2008-02-10', rating: 8.4, votes: 372, still: '', episodeType: 'standard' },
      { s: 1, e: 4, title: 'Retour aux sources', secondaryTitle: 'Cancer Man', overview: 'La famille White découvre la maladie de Walt lors d’un barbecue.', air: '2008-02-17', rating: 7.9, votes: 341, still: '', episodeType: 'standard' },
      { s: 1, e: 5, title: 'Vivre ou Survivre', secondaryTitle: 'Gray Matter', overview: 'Walter refuse l’aide financière d’Elliott Schwartz.', air: '2008-02-24', rating: 8.0, votes: 334, still: '', episodeType: 'standard' },
      { s: 1, e: 6, title: 'Bluff', secondaryTitle: "Crazy Handful of Nothin'", overview: 'Heisenberg fait sa première démonstration explosive face à Tuco Salamanca.', air: '2008-03-02', rating: 8.9, votes: 412, still: '', episodeType: 'standard' },
      { s: 1, e: 7, title: 'Le Fruit défendu', secondaryTitle: 'A No-Rough-Stuff-Type Deal', overview: 'Walter et Jesse tentent de répondre aux exigences de Tuco après un cambriolage risqué.', air: '2008-03-09', rating: 8.6, votes: 356, still: '', episodeType: 'finale' },

      { s: 2, e: 1, title: 'Traqués', secondaryTitle: 'Seven Thirty-Seven', overview: 'Walt et Jesse craignent les représailles de Tuco.', air: '2009-03-08', rating: 8.2, votes: 315, still: '', episodeType: 'standard' },
      { s: 2, e: 2, title: 'Chasse à l’homme', secondaryTitle: 'Grilled', overview: 'Hank mène l’enquête sur la disparition de Walter.', air: '2009-03-15', rating: 8.9, votes: 368, still: '', episodeType: 'standard' },
      { s: 2, e: 8, title: 'Appelez donc Saul', secondaryTitle: 'Better Call Saul', overview: 'Badger est arrêté et Walt fait appel à l’avocat Saul Goodman.', air: '2009-04-26', rating: 8.8, votes: 344, still: '', episodeType: 'standard' },
      { s: 2, e: 12, title: 'Phoenix', secondaryTitle: 'Phoenix', overview: 'Walt fait un choix glacial au chevet de Jane.', air: '2009-05-24', rating: 9.0, votes: 392, still: '', episodeType: 'standard' },
      { s: 2, e: 13, title: 'Effet papillon', secondaryTitle: 'ABQ', overview: 'Les conséquences des actes de Walter s’abattent sur Albuquerque dans un ciel déchiré.', air: '2009-05-31', rating: 8.9, votes: 405, still: '', episodeType: 'finale' },

      { s: 3, e: 1, title: 'No Más', secondaryTitle: 'No Más', overview: 'Les jumeaux Salamanca traversent la frontière à la recherche d’Heisenberg.', air: '2010-03-21', rating: 8.1, votes: 298, still: '', episodeType: 'standard' },
      { s: 3, e: 7, title: 'Minute par minute', secondaryTitle: 'One Minute', overview: 'Hank est pris en embuscade sur un parking après sa suspension.', air: '2010-05-02', rating: 9.2, votes: 422, still: '', episodeType: 'standard' },
      { s: 3, e: 12, title: 'Demi-mesures', secondaryTitle: 'Half Measures', overview: 'Jesse affronte les dealers de Gus et Walt intervient brutalement.', air: '2010-06-06', rating: 9.2, votes: 418, still: '', episodeType: 'standard' },
      { s: 3, e: 13, title: 'Pleine mesure', secondaryTitle: 'Full Measure', overview: 'Pour sauver sa vie face à Gus Fring, Walter confie une mission décisive à Jesse.', air: '2010-06-13', rating: 9.4, votes: 478, still: '', episodeType: 'finale' },

      { s: 4, e: 1, title: 'Le Cutter', secondaryTitle: 'Box Cutter', overview: 'Gus Fring impose son autorité silencieuse dans le laboratoire.', air: '2011-07-17', rating: 8.8, votes: 348, still: '', episodeType: 'standard' },
      { s: 4, e: 11, title: 'Seul contre tous', secondaryTitle: 'Crawl Space', overview: 'Skyler prend une décision risquée avec Ted tandis que Walt découvre que l’argent a disparu.', air: '2011-09-25', rating: 9.3, votes: 441, still: '', episodeType: 'standard' },
      { s: 4, e: 13, title: 'Face Off', secondaryTitle: 'Face Off', overview: 'Walter s’allie à Hector Salamanca pour mettre fin au règne de Gus Fring.', air: '2011-10-09', rating: 9.7, votes: 790, still: '', episodeType: 'finale' },

      { s: 5, e: 1, title: 'Vivre libre ou mourir', secondaryTitle: 'Live Free or Die', overview: 'Walt efface les traces compromettantes laissées par le laboratoire.', air: '2012-07-15', rating: 8.7, votes: 365, still: '', episodeType: 'standard' },
      { s: 5, e: 8, title: 'Un nouveau jour se lève', secondaryTitle: 'Gliding Over All', overview: 'Walt se retire des affaires, mais une découverte fortuite de Hank change tout.', air: '2012-09-02', rating: 9.2, votes: 460, still: '', episodeType: 'mid_season' },
      { s: 5, e: 14, title: 'Seul au monde (Ozymandias)', secondaryTitle: 'Ozymandias', overview: 'L’empire d’Heisenberg s’effondre dans le désert du Nouveau-Mexique.', air: '2013-09-15', rating: 9.9, votes: 1580, still: '', episodeType: 'standard' },
      { s: 5, e: 15, title: 'L’Heure du bilan', secondaryTitle: 'Granite State', overview: 'Isolé dans le New Hampshire, Walter prépare son dernier retour à Albuquerque.', air: '2013-09-22', rating: 9.3, votes: 615, still: '', episodeType: 'standard' },
      { s: 5, e: 16, title: 'Revenir et mourir', secondaryTitle: 'Felina', overview: 'Walter White règle ses derniers comptes, libère Jesse et conclut son parcours.', air: '2013-09-29', rating: 9.8, votes: 1420, still: '', episodeType: 'finale' },
    ],
  },
  {
    tagline: 'En cours · 2 saisons · Finaux de saison uniquement',
    show: {
      id: 95396,
      name: 'Severance',
      first_air_date: '2022-02-18',
      number_of_seasons: 2,
      vote_average: 8.4,
      poster_path: null,
      status: 'Returning Series',
      in_production: true,
      homepage: 'https://tv.apple.com/show/severance/umc.cmc.1srk2goyh2q2zdxcx605w8vtx',
      external_ids: {
        imdb_id: 'tt11280740',
        tvdb_id: 371980,
        wikidata_id: 'Q105882124',
      },
      genres: [
        { id: 18, name: 'Drame' },
        { id: 9648, name: 'Mystère' },
        { id: 10765, name: 'Sci-Fi & Fantastique' },
      ],
      overview:
        'Mark Scout dirige une équipe chez Lumon Industries, dont les employés ont subi une intervention chirurgicale séparant leurs souvenirs professionnels de leurs souvenirs personnels.',
      seasons: [
        { season_number: 1, episode_count: 9, name: 'Saison 1' },
        { season_number: 2, episode_count: 10, name: 'Saison 2' },
      ],
      next_episode_to_air: null,
    },
    episodes: [
      { s: 1, e: 1, title: 'De bonnes nouvelles de l’enfer', secondaryTitle: 'Good News About Hell', overview: 'Mark est promu chef du département MDR après le départ soudain de Petey.', air: '2022-02-18', rating: 8.1, votes: 210, still: '', episodeType: 'standard' },
      { s: 1, e: 4, title: 'Ce que tu es', secondaryTitle: 'The You You Are', overview: 'Helly adresse une demande radicale à son moi extérieur.', air: '2022-03-04', rating: 8.3, votes: 185, still: '', episodeType: 'standard' },
      { s: 1, e: 7, title: 'Jazz insolent', secondaryTitle: 'Defiant Jazz', overview: 'Dylan découvre une fonction secrète dans la salle de contrôle.', air: '2022-03-25', rating: 8.7, votes: 224, still: '', episodeType: 'standard' },
      { s: 1, e: 8, title: 'Qu’y a-t-il pour dîner ?', secondaryTitle: "What's for Dinner?", overview: 'L’équipe prépare l’activation d’urgence pour réveiller leurs consciences à l’extérieur.', air: '2022-04-01', rating: 8.8, votes: 230, still: '', episodeType: 'standard' },
      { s: 1, e: 9, title: 'Ce que nous sommes', secondaryTitle: 'The We We Are', overview: 'Les employés dissociés s’éveillent à l’extérieur pendant 39 minutes cruciales.', air: '2022-04-08', rating: 9.5, votes: 495, still: '', episodeType: 'finale' },

      { s: 2, e: 1, title: 'Bonjour, Mme Cobel', secondaryTitle: 'Hello, Ms. Cobel', overview: 'Mark retourne à l’étage dissocié face à une nouvelle équipe inattendue.', air: '2025-01-17', rating: 8.4, votes: 242, still: '', episodeType: 'standard' },
      { s: 2, e: 4, title: 'Le Creux du Malheur', secondaryTitle: "Woe's Hollow", overview: 'L’équipe part en retraite hivernale dans la forêt sous la surveillance de Milchick.', air: '2025-02-07', rating: 8.9, votes: 276, still: '', episodeType: 'standard' },
      { s: 2, e: 7, title: 'Chikhai Bardo', secondaryTitle: 'Chikhai Bardo', overview: 'Le passé de Gemma et les expérimentations de Lumon se dévoilent.', air: '2025-02-28', rating: 9.1, votes: 310, still: '', episodeType: 'standard' },
      { s: 2, e: 9, title: 'La Fin des heures', secondaryTitle: 'The After Hours', overview: 'À la veille de l’achèvement de Cold Harbor, les alliances se fissurent.', air: '2025-03-14', rating: 8.5, votes: 205, still: '', episodeType: 'standard' },
      { s: 2, e: 10, title: 'Cold Harbor', secondaryTitle: 'Cold Harbor', overview: 'Mark termine le dossier Cold Harbor et tente l’opération de sauvetage la plus risquée de Lumon.', air: '2025-03-21', rating: 9.4, votes: 412, still: '', episodeType: 'finale' },
    ],
  },
  {
    tagline: 'Terminée · 3 saisons · Boucle temporelle complète',
    show: {
      id: 70523,
      name: 'Dark',
      first_air_date: '2017-12-01',
      number_of_seasons: 3,
      vote_average: 8.4,
      poster_path: null,
      status: 'Ended',
      in_production: false,
      homepage: 'https://www.netflix.com/title/80100172',
      external_ids: {
        imdb_id: 'tt5753856',
        tvdb_id: 334824,
        wikidata_id: 'Q28443710',
      },
      genres: [
        { id: 18, name: 'Drame' },
        { id: 9648, name: 'Mystère' },
        { id: 10765, name: 'Sci-Fi & Fantastique' },
      ],
      overview:
        'À Winden, la disparition d’un enfant révèle les secrets enfouis de quatre familles liées à travers plusieurs générations et cycles temporels.',
      seasons: [
        { season_number: 1, episode_count: 10, name: 'Saison 1' },
        { season_number: 2, episode_count: 8, name: 'Saison 2' },
        { season_number: 3, episode_count: 8, name: 'Saison 3' },
      ],
      next_episode_to_air: null,
    },
    episodes: [
      { s: 1, e: 1, title: 'Secrets', secondaryTitle: 'Secrets', overview: 'La disparition d’Erik et de Mikkel plonge Winden dans l’angoisse.', air: '2017-12-01', rating: 7.9, votes: 215, still: '', episodeType: 'standard' },
      { s: 1, e: 5, title: 'Vérités', secondaryTitle: 'Truths', overview: 'L’identité de l’Étranger se précise et les lettres révèlent l’impossible.', air: '2017-12-01', rating: 8.6, votes: 204, still: '', episodeType: 'standard' },
      { s: 1, e: 10, title: 'Alpha et Oméga', secondaryTitle: 'Alpha and Omega', overview: 'Jonas découvre la portée véritable de la faille temporelle en 1986 et 2052.', air: '2017-12-01', rating: 8.9, votes: 248, still: '', episodeType: 'finale' },

      { s: 2, e: 1, title: 'Commencements et fins', secondaryTitle: 'Beginnings and Endings', overview: 'Six mois après l’ouverture du portail, l’apocalypse approche à grands pas.', air: '2019-06-21', rating: 8.2, votes: 188, still: '', episodeType: 'standard' },
      { s: 2, e: 6, title: 'Un cycle sans fin', secondaryTitle: 'An Endless Cycle', overview: 'Jonas tente d’empêcher le suicide de Michael la veille de l’anniversaire de la disparition.', air: '2019-06-21', rating: 9.1, votes: 256, still: '', episodeType: 'standard' },
      { s: 2, e: 8, title: 'Fins et commencements', secondaryTitle: 'Endings and Beginnings', overview: 'Alors que la centrale s’effondre, Martha venue d’un autre monde apparaît.', air: '2019-06-21', rating: 9.2, votes: 282, still: '', episodeType: 'finale' },

      { s: 3, e: 1, title: 'Déjà-vu', secondaryTitle: 'Deja-vu', overview: 'Jonas explore le monde parallèle où il n’est jamais né.', air: '2020-06-27', rating: 8.3, votes: 210, still: '', episodeType: 'standard' },
      { s: 3, e: 7, title: 'Entre deux temps', secondaryTitle: 'Between the Time', overview: 'Claudia révèle l’existence du troisième monde originel.', air: '2020-06-27', rating: 9.0, votes: 268, still: '', episodeType: 'standard' },
      { s: 3, e: 8, title: 'Le Paradis', secondaryTitle: 'The Paradise', overview: 'Jonas et Martha franchissent le couloir du temps pour dénouer le nœud originel.', air: '2020-06-27', rating: 9.3, votes: 390, still: '', episodeType: 'finale' },
    ],
  },
];

export function findDemoShowById(id: number): DemoShowBundle | undefined {
  return DEMO_SHOWS.find(item => item.show.id === id);
}

import type { Category, Level, Light } from '@/catalog/schema';
import type { GreetingPhrases } from '@/domain/greeting';
import type { CareType } from '@/domain/types';
import type { WateringStatus } from '@/domain/watering';

const everyDaysLabel = (n: number) => (n === 1 ? 'Tous les jours' : `Tous les ${n} jours`);

const plural = (n: number, one: string, many: string) => (Math.abs(n) === 1 ? one : many);

export const fr = {
  appName: 'Rooots',
  tabs: { home: 'Mes plantes', catalog: 'Catalogue', settings: 'Réglages' },

  status: (s: WateringStatus): string => {
    if (s.kind === 'today') return 'Aujourd’hui';
    if (s.kind === 'overdue') {
      const n = -s.days;
      return n === 1 ? 'En retard d’1 jour' : `En retard de ${n} jours`;
    }
    return s.days === 1 ? 'Demain' : `Dans ${s.days} jours`;
  },
  everyDays: everyDaysLabel,
  toWaterCount: (n: number) =>
    n === 0 ? 'Rien à arroser aujourd’hui' : `${n} ${plural(n, 'plante', 'plantes')} à arroser`,
  plantCount: (n: number) => `${n} ${plural(n, 'plante', 'plantes')}`,
  daysShort: (n: number) => `${n} j`,

  home: {
    filterByLocation: 'Filtrer par emplacement',
    greetings: {
      morning: [
        'Bonjour, main verte',
        'Bonjour la jungle',
        'Debout, les pousses',
        'Café et chlorophylle',
        'Un matin tout vert',
        'Les feuilles s’éveillent',
      ],
      afternoon: [
        'Bon après-midi',
        'Belle journée au jardin',
        'Coucou, main verte',
        'Grand soleil au salon',
        'Tout pousse bien ?',
        'Une pause verte ?',
      ],
      evening: [
        'Bonsoir les feuilles',
        'Bonsoir, main verte',
        'Douce soirée au vert',
        'Bonne soirée la jungle',
        'Les plantes se reposent',
        'Petit tour du soir ?',
      ],
      night: [
        'Encore debout ?',
        'Les plantes dorment',
        'Chut, ça pousse',
        'Bonne nuit la jungle',
        'Nuit calme au jardin',
        'Une petite insomnie ?',
      ],
      allWatered: ['Jungle bien hydratée', 'Tout pousse en paix', 'Rien à faire, profitez'],
      overdue: ['Quelqu’un a soif', 'La jungle a soif', 'Petit tour d’arrosoir ?'],
    } satisfies GreetingPhrases,
    toWater: 'À arroser',
    upcoming: 'Prochainement',
    allGood: 'Tout le monde a bu',
    allGoodHint: 'Prochain arrosage',
    emptyTitle: 'Aucune plante pour l’instant',
    emptyHint: 'Ajoutez votre première plante depuis le catalogue.',
    emptyCta: 'Parcourir le catalogue',
    water: 'Arroser',
    watered: (name: string) => `${name} est arrosée 💧`,
    undo: 'Annuler',
  },

  catalog: {
    title: 'Catalogue',
    subtitle: 'Plantes d’intérieur courantes',
    searchPlaceholder: 'Monstera, pothos, Ficus…',
    noResults: 'Aucune plante ne correspond',
    noResultsHint: 'Essayez un autre nom, en français, en anglais ou en latin.',
    addManual: 'Ajouter une plante hors catalogue',
    backToTop: 'Revenir en haut du catalogue',
    filters: { easy: 'Facile', lowLight: 'Peu de lumière', petSafe: 'Sans danger animaux' },
    add: 'Ajouter à mes plantes',
    draft: 'Fiche brouillon, pas encore relue',
    sections: {
      watering: 'Arrosage',
      care: 'Entretien',
      tips: 'Conseil',
      problems: 'Problèmes fréquents',
      pets: 'Animaux',
      sources: 'Sources',
    },
    summer: 'Été',
    winter: 'Hiver',
    soil: 'Terreau',
    fertilize: 'Engrais',
    repot: (years: number) => `Rempotage tous les ${years} ${plural(years, 'an', 'ans')}`,
    temperature: (min: number, max: number) => `${min} à ${max} °C`,
    petDisclaimer: 'Indicatif. En cas de doute, contactez un vétérinaire.',
  },

  light: {
    low: 'Peu de lumière',
    medium: 'Lumière moyenne',
    bright_indirect: 'Lumière vive indirecte',
    direct: 'Soleil direct',
  } satisfies Record<Light, string>,
  humidity: {
    low: 'Air sec toléré',
    medium: 'Humidité moyenne',
    high: 'Aime l’humidité',
  } satisfies Record<Level, string>,
  difficulty: { easy: 'Facile', medium: 'Intermédiaire', hard: 'Exigeante' },
  category: {
    foliage: 'Feuillage',
    succulent: 'Succulentes et cactus',
    flowering: 'Fleuries',
    palm: 'Palmiers',
    fern: 'Fougères',
    carnivorous: 'Carnivores',
    edible: 'Comestibles',
  } satisfies Record<Category, string>,
  allCategories: 'Toutes',
  synonymsLabel: (names: string[]) => `Anciennement ${names.join(', ')}`,
  petToxic: {
    yes: 'Toxique pour les animaux',
    no: 'Sans danger pour les animaux',
    unknown: 'Toxicité inconnue',
  },

  care: {
    water: 'Arrosage',
    fertilize: 'Engrais',
    repot: 'Rempotage',
    prune: 'Taille',
    other: 'Autre',
  } satisfies Record<CareType, string>,

  plant: {
    nextWatering: 'Prochain arrosage',
    lastWatered: 'Dernier arrosage',
    never: 'Jamais',
    frequency: 'Fréquence',
    frequencySource: {
      observed: 'Selon votre rythme réel',
      override: 'Réglée par vous',
      catalog: 'Selon la saison (catalogue)',
      fallback: 'Valeur par défaut',
    },
    observedRhythm: 'Rythme réel d’arrosage',
    observedNone: 'Pas encore assez d’arrosages',
    location: 'Emplacement',
    adoptedOn: 'Adoptée le',
    history: 'Historique',
    noHistory: 'Aucun soin noté pour l’instant.',
    logHint: 'Touchez pour supprimer',
    when: {
      question: 'Quand ?',
      today: 'Aujourd’hui',
      yesterday: 'Hier',
      pick: 'Choisir une date…',
    },
    careSaved: (care: string, day: string) => `${care} noté pour ${day}`,
    deleteLog: 'Supprimer de l’historique',
    logDeleted: (care: string) => `${care} supprimé de l’historique`,
    fromCatalog: 'Fiche du catalogue',
    waterNow: 'J’ai arrosé',
    logCare: 'Noter un soin',
    edit: 'Modifier',
    archive: 'Archiver',
    archiveConfirmTitle: 'Archiver cette plante ?',
    archiveConfirmBody: 'Elle disparaîtra de votre liste et de vos rappels.',
    cancel: 'Annuler',
    notFound: 'Plante introuvable',
  },

  link: {
    cta: 'Lier à une fiche du catalogue',
    ctaHint: 'Conseils d’entretien, arrosage selon la saison…',
    manage: 'Fiche du catalogue',
    change: 'Changer de fiche',
    unlink: 'Retirer le lien',
    pickTitle: 'Choisir une fiche',
    reviewTitle: 'Lier à cette fiche',
    searchPlaceholder: 'Rechercher une plante',
    noResult: 'Aucune fiche trouvée',
    kept: 'Votre surnom, vos photos, notes et soins sont conservés.',
    conflictsIntro: 'Cette plante a déjà des données. Que garder ?',
    frequency: 'Arrosage',
    keepFrequency: (days: number) => `Garder le mien · ${everyDaysLabel(days)}`,
    catalogFrequency: (summer: number, winter: number) =>
      `Suivre le catalogue · ${summer} j en été, ${winter} j en hiver`,
    species: 'Espèce',
    keepSpecies: (species: string) => `Garder mon texte · ${species}`,
    catalogSpecies: (latin: string) => `Prendre celle du catalogue · ${latin}`,
    confirm: 'Lier',
    linked: (name: string) => `Plante liée à « ${name} »`,
    unlinkTitle: 'Retirer le lien ?',
    unlinkBody: (days: number) =>
      `Vos données sont conservées. La plante garde un arrosage ${everyDaysLabel(days).toLowerCase()}.`,
    unlinked: 'Lien retiré',
  },

  timeline: {
    title: 'Timeline',
    section: 'Activité',
    seeAll: 'Voir la timeline',
    kinds: { care: 'Soins', photo: 'Photos', note: 'Notes' },
    addTitle: 'Ajouter',
    addPhoto: 'Une photo',
    addNote: 'Une note',
    addCare: 'Un soin',
    empty:
      'Rien pour l’instant. Arrosez, notez ou photographiez votre plante : tout apparaîtra ici.',
    nothingShown: 'Rien à afficher. Cochez au moins un type pour voir l’activité.',
    noteLabel: 'Note',
    photoAdded: 'Photo ajoutée',
  },

  notes: {
    section: 'Journal',
    add: 'Ajouter une note',
    edit: 'Modifier la note',
    empty: 'Aucune note. Notez ce que vous observez : nouvelle feuille, feuilles jaunies…',
    date: 'Date',
    text: 'Note',
    placeholder: 'Ex. Une nouvelle feuille est sortie',
    addTitle: 'Nouvelle note',
    editTitle: 'Modifier la note',
    delete: 'Supprimer la note',
    deleted: 'Note supprimée',
  },

  photos: {
    title: 'Évolution',
    section: 'Photos',
    seeAll: (n: number) => `Voir tout (${n})`,
    count: (n: number) => (n === 1 ? '1 photo' : `${n} photos`),
    add: 'Ajouter une photo',
    addFirst: 'Ajouter la première photo',
    empty: 'Ajoutez des photos pour suivre la croissance de votre plante.',
    primary: 'Principale',
    makePrimary: 'Définir comme photo principale',
    delete: 'Supprimer cette photo',
    deleteTitle: 'Supprimer cette photo ?',
    deleteBody: 'Elle sera définitivement supprimée.',
    deleteBodyPrimary: 'C’est la photo principale : la plus récente prendra sa place.',
    deleted: 'Photo supprimée',
    primarySet: 'Photo principale mise à jour',
    added: 'Photo ajoutée',
    sinceBefore: (days: number) => (days === 1 ? '+1 jour' : `+${days} jours`),
    first: 'Première photo',
    enlarge: 'Agrandir la photo',
    actions: 'Actions sur la photo',
    cameraDenied: 'Autorisez l’appareil photo dans les réglages pour prendre une photo.',
  },

  form: {
    newTitle: 'Nouvelle plante',
    editTitle: 'Modifier',
    name: 'Surnom (facultatif)',
    nameHint: (fallback: string) => `Laissez vide pour l’appeler « ${fallback} ».`,
    namePlaceholder: 'Ex. Monique la monstera',
    species: 'Espèce',
    speciesPlaceholder: 'Ex. Ficus benjamina',
    location: 'Emplacement',
    locations: ['Salon', 'Chambre', 'Cuisine', 'Salle de bain', 'Bureau', 'Entrée'],
    photo: 'Photo',
    addPhoto: 'Ajouter une photo',
    changePhoto: 'Changer',
    takePhoto: 'Prendre une photo',
    fromLibrary: 'Depuis la galerie',
    frequency: 'Arrosage',
    frequencyHint: (summer: number, winter: number) =>
      `Catalogue : tous les ${summer} j en été, ${winter} j en hiver.`,
    useSeason: 'Suivre les saisons',
    useObserved: 'Rythme réel',
    observedHint:
      'Calculé sur vos arrosages des 3 derniers mois, dès 4 arrosages. D’ici là, la fréquence ci-dessus s’applique.',
    custom: 'Fréquence fixe',
    adoptedAt: 'Date d’adoption',
    adoptedAtHint: 'Le jour où elle est arrivée chez vous.',
    notes: 'Notes',
    notesPlaceholder: 'Rempotée en mars, cadeau de…',
    save: 'Enregistrer',
    add: 'Ajouter',
  },

  archive: {
    title: 'Plantes archivées',
    settingsHint: (n: number) =>
      n === 0 ? 'Aucune pour l’instant' : n === 1 ? '1 plante' : `${n} plantes`,
    emptyTitle: 'Aucune plante archivée',
    emptyHint: 'Les plantes que vous archivez apparaissent ici : vous pouvez les restaurer.',
    archivedOn: (date: string) => `Archivée le ${date}`,
    archivedBefore: 'Archivée',
    bannerTitle: 'Plante archivée',
    bannerBody:
      'Elle n’apparaît plus dans Mes plantes ni dans les rappels. Ses photos, notes et soins sont conservés.',
    restore: 'Restaurer',
    restored: (name: string) => `${name} est de retour dans vos plantes`,
    deleteForever: 'Supprimer définitivement',
    deleteTitle: 'Supprimer définitivement ?',
    deleteBody:
      'La plante, ses photos, ses notes et son historique seront effacés. Cette action est irréversible.',
    deleted: 'Plante supprimée',
  },

  settings: {
    title: 'Réglages',
    reminders: 'Rappels',
    remindersOn: 'Rappels d’arrosage',
    remindersHint: 'Un récapitulatif chaque matin des plantes à arroser.',
    time: 'Heure du rappel',
    data: 'Données',
    clearAll: 'Tout effacer',
    clearAllHint: 'Supprime toutes vos plantes, leur historique et leurs photos.',
    clearAllConfirm: 'Cette action est définitive.',
    exportBackup: 'Exporter une sauvegarde',
    exportBackupHint: (last: string | null) =>
      last ? `Dernière sauvegarde : ${last}` : 'Jamais sauvegardé',
    exportBackupPreparing: 'Préparation de la sauvegarde…',
    exportBackupDone: (photos: number, missing: number) =>
      missing === 0
        ? `Sauvegarde prête (${photos} photo${photos > 1 ? 's' : ''})`
        : `Sauvegarde prête, mais ${missing} photo${missing > 1 ? 's introuvables n’ont' : ' introuvable n’a'} pas pu être incluse${missing > 1 ? 's' : ''}`,
    exportBackupFailed: 'La sauvegarde a échoué',
    importBackup: 'Importer une sauvegarde',
    importBackupHint: 'Restaure vos plantes et photos depuis une sauvegarde',
    importConfirmTitle: 'Remplacer vos données ?',
    importConfirmBody: (
      file: { plants: number; archived: number; photos: number },
      current: { plants: number; archived: number },
    ) =>
      `Le fichier contient ${file.plants} plante${file.plants > 1 ? 's' : ''} (dont ${file.archived} archivée${file.archived > 1 ? 's' : ''}) et ${file.photos} photo${file.photos > 1 ? 's' : ''}.\n\nVos ${current.plants} plante${current.plants > 1 ? 's' : ''} actuelle${current.plants > 1 ? 's' : ''} (dont ${current.archived} archivée${current.archived > 1 ? 's' : ''}) seront effacées et remplacées.`,
    importReplace: 'Remplacer',
    importing: 'Restauration en cours…',
    importDone: (plants: number, photos: number, missing: number) =>
      `${plants} plante${plants > 1 ? 's' : ''} et ${photos} photo${photos > 1 ? 's' : ''} restaurée${photos > 1 ? 's' : ''}${missing > 0 ? ` (${missing} photo${missing > 1 ? 's' : ''} absente${missing > 1 ? 's' : ''} du fichier)` : ''}`,
    importInvalid: 'Ce fichier n’est pas une sauvegarde Rooots valide',
    importTooNew: 'Ce fichier vient d’une version plus récente de Rooots : mettez l’app à jour.',
    importFailed: 'La restauration a échoué, vos données n’ont pas été modifiées',
    about: 'À propos',
    credits: 'Crédits et sources',
    version: 'Version',
  },

  credits: {
    title: 'Crédits',
    intro:
      'Les fiches du catalogue sont des brouillons en cours de relecture. Les photos proviennent de Wikimedia Commons sous licence libre.',
    photos: 'Photos',
    noPhotos: 'Pas encore de photos embarquées.',
    data: 'Données',
  },

  reminder: {
    recapTitle: (n: number) => `💧 ${n} ${plural(n, 'plante', 'plantes')} à arroser`,
    recapBody: (names: string[]) => {
      const shown = names.slice(0, 4);
      const rest = names.length - shown.length;
      if (rest > 0) return `${shown.join(', ')} et ${rest} ${plural(rest, 'autre', 'autres')}`;
      if (shown.length === 1) return shown[0];
      return `${shown.slice(0, -1).join(', ')} et ${shown.at(-1)}`;
    },
    staleTitle: 'Vos plantes vous attendent 🌿',
    staleBody: 'Ouvrez l’application pour continuer à recevoir les rappels.',
  },

  common: { back: 'Retour', close: 'Fermer', days: 'jours' },
};

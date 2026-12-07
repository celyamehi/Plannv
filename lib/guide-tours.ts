// Guide d'utilisation : les bulles qui montrent aux nouveaux utilisateurs où cliquer.
// target : sélecteur CSS de l'élément montré. Une liste = on prend le premier visible
// (ex. bouton du menu ordinateur, sinon bouton du menu mobile). textAlt s'affiche
// quand c'est une cible de secours qui est montrée. Sans target : bulle au centre.

export type GuideStep = {
  target?: string | string[]
  title: string
  text: string
  textAlt?: string
}

const nav = (href: string) => `[data-guide="nav-${href}"]`

const TOURS = {
  // Page d'accueil, visiteur
  accueil: [
    {
      title: 'Bienvenue sur Kalendo 👋',
      text: 'Réservez vos rendez-vous beauté en ligne, 24h/24. Suivez ce petit guide pour savoir où cliquer.',
    },
    {
      target: '[data-guide="recherche-prestation"]',
      title: 'Que voulez-vous faire ?',
      text: 'Tapez ici la prestation recherchée : coupe, brushing, manucure, épilation…',
    },
    {
      target: '[data-guide="position"]',
      title: 'Les salons près de chez vous',
      text: 'Cliquez ici pour utiliser votre position : les salons les plus proches apparaissent en premier.',
    },
    {
      target: '[data-guide="ville"]',
      title: 'Ou choisissez une ville',
      text: 'Vous pouvez aussi écrire votre ville ou votre commune.',
    },
    {
      target: '[data-guide="rechercher"]',
      title: 'Lancez la recherche',
      text: 'Cliquez ici pour voir les salons, leurs prestations et leurs prix.',
    },
    {
      target: ['[data-guide="connexion"]', '[data-guide="menu-mobile"]'],
      title: 'Se connecter ou créer un compte',
      text: 'Cliquez ici pour vous connecter. Pas encore de compte ? Vous pourrez en créer un en 1 minute.',
      textAlt: 'Ouvrez ce menu, puis « Connexion » pour vous connecter ou créer votre compte en 1 minute.',
    },
    {
      target: ['[data-guide="ajouter-salon"]', '[data-guide="menu-mobile"]'],
      title: 'Vous avez un salon ?',
      text: 'Cliquez ici pour inscrire votre salon et recevoir des réservations en ligne.',
      textAlt: 'Ouvrez ce menu, puis « Ajouter mon salon » pour inscrire votre salon.',
    },
  ],

  // /login, choix de l'espace
  connexion: [
    {
      target: '[data-guide="login-client"]',
      title: 'Vous êtes une cliente ?',
      text: 'Cliquez ici pour vous connecter et retrouver vos rendez-vous.',
    },
    {
      target: '[data-guide="login-pro"]',
      title: 'Vous avez un salon ?',
      text: 'Cliquez ici pour accéder à votre espace professionnel : agenda, prestations, équipe.',
    },
    {
      target: '[data-guide="lien-inscription"]',
      title: 'Pas encore de compte ?',
      text: "Cliquez ici pour créer votre compte. C'est gratuit pour les clientes.",
    },
  ],

  // /login, formulaire
  'connexion-form': [
    {
      target: '[data-guide="google"]',
      title: 'Le plus rapide : Google',
      text: 'Cliquez ici pour vous connecter avec votre compte Google, sans mot de passe.',
    },
    {
      target: '#email',
      title: 'Ou avec votre email',
      text: "Écrivez l'adresse email utilisée lors de votre inscription.",
    },
    {
      target: '#password',
      title: 'Votre mot de passe',
      text: "Cliquez sur l'œil à droite pour voir ce que vous tapez.",
    },
    {
      target: '[data-guide="mdp-oublie"]',
      title: 'Mot de passe oublié ?',
      text: 'Cliquez ici : vous recevrez un email pour en choisir un nouveau.',
    },
    {
      target: '[data-guide="valider"]',
      title: 'Connectez-vous',
      text: 'Cliquez ici pour entrer dans votre espace.',
    },
  ],

  // /signup, choix du type de compte
  inscription: [
    {
      target: '[data-guide="signup-client"]',
      title: 'Je veux réserver',
      text: 'Cliquez ici pour créer votre compte cliente et réserver vos rendez-vous beauté.',
    },
    {
      target: '[data-guide="signup-pro"]',
      title: "J'ai un salon",
      text: 'Cliquez ici pour inscrire votre salon et recevoir des réservations en ligne.',
    },
    {
      target: '[data-guide="lien-connexion"]',
      title: 'Déjà un compte ?',
      text: 'Cliquez ici pour vous connecter.',
    },
  ],

  // /signup, formulaire cliente
  'inscription-form': [
    {
      target: '[data-guide="google"]',
      title: 'Inscription en 1 clic',
      text: 'Cliquez ici pour créer votre compte avec Google, sans rien remplir.',
    },
    {
      target: '#fullName',
      title: 'Ou remplissez le formulaire',
      text: 'Commencez par votre nom et prénom.',
    },
    {
      target: '#phone',
      title: 'Votre téléphone',
      text: 'Le salon pourra vous appeler pour confirmer votre rendez-vous.',
    },
    {
      target: '#password',
      title: 'Choisissez un mot de passe',
      text: "Au moins 6 caractères. Retapez-le dans la case d'en dessous.",
    },
    {
      target: '[data-guide="valider"]',
      title: 'Créez votre compte',
      text: "Cliquez ici. Ensuite, vous pourrez réserver votre premier rendez-vous.",
    },
  ],

  // /professionals/signup, étape 1 (compte)
  'inscription-pro': [
    {
      title: 'Inscrivez votre salon 🌸',
      text: '2 étapes : votre compte, puis votre salon. 1 mois d’essai gratuit, sans engagement.',
    },
    {
      target: '[data-guide="google"]',
      title: 'Le plus rapide : Google',
      text: 'Cliquez ici pour créer votre compte avec Google.',
    },
    {
      target: '#fullName',
      title: 'Ou remplissez vos informations',
      text: 'Votre nom, votre email, votre téléphone et un mot de passe.',
    },
    {
      target: '[data-guide="valider"]',
      title: 'Étape suivante',
      text: 'Cliquez ici pour passer aux informations de votre salon.',
    },
  ],

  // /professionals/signup, étape 2 (salon)
  'inscription-pro-salon': [
    {
      target: '#establishmentName',
      title: 'Le nom de votre salon',
      text: 'Tel que vos clientes le connaissent.',
    },
    {
      target: '#category',
      title: 'Votre activité',
      text: 'Coiffure, institut, onglerie, barbier… Choisissez celle qui vous correspond le mieux.',
    },
    {
      target: '[data-guide="localisation"]',
      title: 'Votre adresse',
      text: 'Indiquez où se trouve votre salon : il apparaîtra aux clientes proches de chez vous.',
    },
    {
      target: '[data-guide="valider"]',
      title: 'Créez votre salon',
      text: 'Cliquez ici. Ensuite, ajoutez vos prestations et vos horaires depuis votre espace.',
    },
  ],

  // Espace cliente
  'espace-client': [
    {
      title: 'Votre espace 🌸',
      text: 'Ici vous retrouvez vos rendez-vous, vos salons favoris et votre compte. Voici où cliquer.',
    },
    {
      target: ['[data-guide="client-reserver"]', nav('/client/search')],
      title: 'Réserver un rendez-vous',
      text: 'Cliquez ici pour chercher un salon et réserver.',
    },
    {
      target: nav('/client/appointments'),
      title: 'Mes rendez-vous',
      text: 'Retrouvez ici vos rendez-vous à venir. Vous pouvez les modifier ou les annuler.',
    },
    {
      target: nav('/client/favorites'),
      title: 'Mes favoris',
      text: 'Les salons que vous aimez, pour les retrouver en un clic. Touchez le ♥ sur la page d’un salon pour l’ajouter.',
    },
    {
      target: nav('/client/settings'),
      title: 'Mon compte',
      text: 'Ajoutez votre numéro de téléphone ici pour que le salon puisse confirmer vos rendez-vous.',
    },
  ],

  // Espace professionnel
  'espace-pro': [
    {
      title: 'Bienvenue dans votre espace salon 💼',
      text: 'Pour recevoir des réservations, il faut 3 choses : vos prestations, votre équipe et vos horaires. Voici où cliquer.',
    },
    {
      target: nav('/professional/pro-services'),
      title: '1. Vos prestations et tarifs',
      text: 'Cliquez ici pour ajouter vos prestations avec leur prix et leur durée.',
    },
    {
      target: [nav('/professional/pro-staff'), '[data-guide="pro-menu"]'],
      title: '2. Votre équipe',
      text: 'Cliquez ici pour ajouter vos collaboratrices (ou vous-même si vous travaillez seule).',
      textAlt: 'Ouvrez le Menu, puis « Équipe » pour ajouter vos collaboratrices (ou vous-même).',
    },
    {
      target: [nav('/professional/availability'), '[data-guide="pro-menu"]'],
      title: '3. Vos horaires',
      text: "Cliquez ici pour indiquer vos jours et heures d'ouverture, et vos congés.",
      textAlt: "Ouvrez le Menu, puis « Horaires » pour indiquer vos jours et heures d'ouverture.",
    },
    {
      target: nav('/professional/appointments'),
      title: 'Votre planning',
      text: 'Toutes les réservations arrivent ici. Vous pouvez aussi ajouter un rendez-vous pris par téléphone.',
    },
    {
      target: [nav('/professional/establishment'), '[data-guide="pro-menu"]'],
      title: 'Votre vitrine',
      text: 'Ajoutez vos photos, votre adresse et votre description : c’est la page que voient vos clientes.',
      textAlt: 'Dans le Menu, « Vitrine » : ajoutez vos photos, votre adresse et votre description.',
    },
    {
      target: ['[data-guide="pro-voir-page"]', '[data-guide="pro-menu"]'],
      title: 'Partagez votre page',
      text: 'Cliquez ici pour voir votre page salon. Partagez son lien sur Instagram pour recevoir des réservations.',
      textAlt: 'Dans le Menu, « Voir ma page » : partagez son lien sur Instagram pour recevoir des réservations.',
    },
  ],
}

export type GuideTourId = keyof typeof TOURS

export const GUIDE_TOURS: Record<GuideTourId, GuideStep[]> = TOURS

// ─────────────────────────────────────────────────────────────
// Activation des formulaires, un par un.
//
// contact : formulaire de la page Contact (demande de devis / information)
// booking : formulaire de la page /reserver (demande de réservation)
//
// provider « formsubmit » : les messages sont envoyés à l'adresse `to`.
// Au tout premier envoi, FormSubmit adresse un e-mail d'ACTIVATION à cette
// adresse : il faut cliquer sur le lien qu'il contient pour que les messages
// suivants soient transmis.
//
// `alias` (facultatif) : après activation, FormSubmit fournit une chaîne
// aléatoire à utiliser à la place de l'adresse, pour ne pas l'exposer dans le
// code du site. Collez-la ici ou dans VITE_FORMSUBMIT_CONTACT_ALIAS.
// ─────────────────────────────────────────────────────────────
import { readEnv } from './env.js';
import { site } from './site.js';

export const formRouting = {
  contact: {
    enabled: true,
    // « mailto » : au clic sur Envoyer, la messagerie du visiteur s'ouvre avec
    // la demande pré-remplie, adressée à `to`. Le visiteur l'envoie lui-même.
    // (Autre option possible : provider: 'formsubmit', voir plus haut.)
    provider: 'mailto',
    to: site.email, // contact@eclatresidences.com
    alias: readEnv('VITE_FORMSUBMIT_CONTACT_ALIAS', ''),
  },
  booking: {
    enabled: false, // réservation : reste en mode démonstration pour l'instant
  },
};

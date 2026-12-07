// ─────────────────────────────────────────────────────────────
// Envoi des formulaires par e-mail via un service tiers
// (aucun serveur à maintenir pour le site vitrine).
//
//  • FormSubmit : https://formsubmit.co  (relié directement à une adresse e-mail,
//                 sans inscription ; activation unique par e-mail)
//  • Web3Forms  : https://web3forms.com  (clé d'accès publique par conception)
//  • Formspree  : https://formspree.io   (identifiant de formulaire public)
//
// Chaque formulaire (« contact », « booking ») peut être activé séparément
// dans src/data/forms.js. Un formulaire non activé passe en MODE DÉMONSTRATION :
// rien n'est envoyé et l'interface le dit clairement.
// ─────────────────────────────────────────────────────────────
import { readEnv } from '../data/env.js';
import { formRouting } from '../data/forms.js';

const envProvider = readEnv('VITE_FORM_PROVIDER', '').toLowerCase();
const web3formsKey = readEnv('VITE_WEB3FORMS_ACCESS_KEY', '');
const formspreeId = readEnv('VITE_FORMSPREE_FORM_ID', '');

const labels = { mailto: 'Messagerie du visiteur', formsubmit: 'FormSubmit', web3forms: 'Web3Forms', formspree: 'Formspree' };

/** Fournisseur utilisé pour un formulaire donné, ou null (mode démonstration). */
function resolve(formId) {
  const route = formRouting[formId];
  if (route?.enabled && route.provider === 'mailto' && route.to) {
    return { provider: 'mailto', target: route.to };
  }
  if (route?.enabled && route.provider === 'formsubmit' && (route.alias || route.to)) {
    return { provider: 'formsubmit', target: route.alias || route.to };
  }
  // Configuration globale par variables d'environnement (tous les formulaires).
  if (envProvider === 'web3forms' && web3formsKey) return { provider: 'web3forms' };
  if (envProvider === 'formspree' && formspreeId) return { provider: 'formspree' };
  return null;
}

export function getFormConfig(formId) {
  const r = resolve(formId);
  return r
    ? { configured: true, provider: labels[r.provider], mode: r.provider }
    : { configured: false, provider: null, mode: null };
}

export class FormNotConfiguredError extends Error {
  constructor() {
    super("L'envoi de ce formulaire n'est pas encore configuré.");
    this.name = 'FormNotConfiguredError';
  }
}

const TIMEOUT_MS = 15000;

async function postJson(url, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* réponse non JSON */
    }
    return { res, data };
  } finally {
    clearTimeout(timer);
  }
}

const isTrue = (v) => v === true || v === 'true';

/**
 * Envoie une demande.
 * @param {object} opts
 * @param {'contact'|'booking'} opts.form  Formulaire concerné
 * @param {string} opts.subject  Objet de l'e-mail reçu par l'équipe
 * @param {object} opts.fields   Champs lisibles { 'Libellé': valeur }
 * @param {string} [opts.replyTo] E-mail du client (facultatif)
 * @param {string} [opts.fromName] Nom du client
 * @param {string} [opts.honeypot] Valeur du champ piège
 * @returns {Promise<{ ok: true, via?: 'mailto', href?: string }>}  Lève une erreur en cas d'échec.
 */
export async function submitForm({ form, subject, fields, replyTo, fromName, honeypot = '' }) {
  const route = resolve(form);
  if (!route) throw new FormNotConfiguredError();

  // Mode mailto : ouvre la messagerie du visiteur avec la demande pré-remplie.
  // L'envoi réel dépend du visiteur : on ne peut pas le confirmer.
  if (route.provider === 'mailto') {
    const body = Object.entries(fields)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k} : ${v}`)
      .join('\r\n');
    const href = `mailto:${route.target}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = href;
    return { ok: true, via: 'mailto', href };
  }

  let result;
  try {
    if (route.provider === 'formsubmit') {
      result = await postJson(`https://formsubmit.co/ajax/${route.target}`, {
        _subject: subject,
        _template: 'table',
        _captcha: 'false',
        _honey: honeypot,
        ...(replyTo ? { _replyto: replyTo } : {}),
        ...fields,
      });
      if (!result.res.ok || !isTrue(result.data?.success)) {
        const msg = result.data?.message || '';
        if (/activat/i.test(msg)) {
          throw new Error(
            "Le formulaire est en attente d'activation par l'entreprise. Merci de réessayer un peu plus tard ou de nous contacter par un autre moyen.",
          );
        }
        throw new Error(msg || `Erreur ${result.res.status}`);
      }
    } else if (route.provider === 'web3forms') {
      result = await postJson('https://api.web3forms.com/submit', {
        access_key: web3formsKey,
        subject,
        from_name: fromName ? `${fromName} via le site Éclat Résidences` : 'Site Éclat Résidences',
        ...(replyTo ? { replyto: replyTo } : {}),
        botcheck: honeypot,
        ...fields,
      });
      if (!result.res.ok || result.data?.success !== true) {
        throw new Error(result.data?.message || `Erreur ${result.res.status}`);
      }
    } else {
      result = await postJson(`https://formspree.io/f/${encodeURIComponent(formspreeId)}`, {
        _subject: subject,
        ...(replyTo ? { _replyto: replyTo, email: replyTo } : {}),
        _gotcha: honeypot,
        ...fields,
      });
      if (!result.res.ok) {
        const msg = result.data?.errors?.map((e) => e.message).join(' ') || `Erreur ${result.res.status}`;
        throw new Error(msg);
      }
    }
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Le service ne répond pas. Vérifiez votre connexion et réessayez.');
    if (err instanceof TypeError) throw new Error('Connexion impossible. Vérifiez votre connexion internet et réessayez.');
    throw err;
  }
  return { ok: true };
}

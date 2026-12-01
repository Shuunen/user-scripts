// ==UserScript==
// @name         Tiime Auto Expenses Filler
// @author       Romain Racamier-Lafon
// @description  Generate expenses automatically
// @downloadURL  https://github.com/Shuunen/user-scripts/raw/master/src/tiime-auto-expenses.user.js
// @updateURL    https://github.com/Shuunen/user-scripts/raw/master/src/tiime-auto-expenses.user.js
// @match        https://apps.tiime.fr/companies/*/expense/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=tiime.fr
// @namespace    https://github.com/Shuunen
// @require      https://cdn.jsdelivr.net/gh/Shuunen/user-scripts@master/src/utils.js
// @version      1.7.0
// ==/UserScript==

// cSpell:disable

/**
 * @typedef {import('./tiime-auto-expenses.types').Expense} Expense
 * @typedef {import('./utils.js').MessageResult} Result
 * @typedef {InstanceType<typeof Shuutils>} Utils
 * @typedef {{ month: number, year: number }} Month
 * @typedef {{ disabled: boolean, kind: 'error' | 'primary', text: string, title: string }} ButtonStatus
 */

const id = 'tim-aex'

const delays = {
  large: 500,
  medium: 300,
  small: 100,
}

const expensesExpectedCount = 5

/** Le bouton du script : l'attribut `tiime-button` lui donne la base du style des boutons de Tiime, l'apparence vient des utilitaires */
const buttonOptions = { attributes: { 'tiime-button': '' }, id }

/** Tous les messages affichés à l'utilisateur, en français */
const messages = {
  buttonDisabled: 'Le bouton "Enregistrer" est désactivé, la dépense est incomplète',
  buttonParentNotFound: 'Emplacement du bouton introuvable sur la page',
  countMismatch: (/** @type {number} */ found, /** @type {number} */ expected, /** @type {Utils} */ utils) => `${found} dépense${utils.plural(found)} copiée${utils.plural(found)} sur ${expected} attendue${utils.plural(expected)}`,
  expensesAdded: (/** @type {number} */ count, /** @type {string} */ title, /** @type {Utils} */ utils) => `${count} dépense${utils.plural(count)} ajoutée${utils.plural(count)} à la ${title.toLowerCase()} 😎`,
  headersMismatch: (/** @type {string} */ expected, /** @type {string} */ found) => `En-têtes incorrects : attendu "${expected}" mais reçu "${found}"`,
  invalidAmount: (/** @type {string} */ label) => `Montant TTC invalide pour "${label}"`,
  invalidComment: 'Commentaire de dépense invalide',
  invalidLabel: 'Libellé de dépense invalide',
  invalidTva: (/** @type {string} */ label) => `Montant TVA invalide pour "${label}"`,
  labelNotFound: (/** @type {string} */ label) => `Label "${label}" introuvable, il doit exister dans Tiime avec exactement ce nom`,
  listNotFound: 'Liste des notes de frais introuvable',
}

/**
 * Get the label of the "add expenses" button
 * @param {number} count the number of expenses that will be added
 * @param {Utils} utils the utils instance
 * @returns {string} the label, like "Ajouter les 5 dépenses"
 */
function getAddLabel(count, utils) {
  return `Ajouter ${count > 1 ? `les ${count}` : 'la'} dépense${utils.plural(count)}`
}

/**
 * Parse the expenses from the spreadsheet cells found in the clipboard
 * @param {string} text the clipboard content
 * @param {Utils} utils the utils instance
 * @returns {{ ok: true, value: Expense[] } | { ok: false, error: string }} the expenses found
 */
function parseExpenses(text, utils) {
  const { Result } = utils
  const { error: tableError, value: rows } = Result.unwrap(utils.parseClipboardTable(text))
  if (tableError !== undefined) return Result.error(tableError)
  const [headers, ...expensesLines] = rows
  const headerHash = headers.slice(0, 4).join('').trim() // les colonnes en plus (ex: "Mis à jour") sont ignorées
  const headerHashExpected = 'FraisCommentaireMontant TTCMontant TVA'
  if (headerHash !== headerHashExpected) return Result.error(messages.headersMismatch(headerHashExpected, headerHash))
  const expenses = expensesLines.map(([label = '', comment = '', amount = '', tva = '']) => ({ amount: utils.parsePrice(amount).amount, comment, label, tva: utils.parsePrice(tva).amount }))
  if (expenses.length !== expensesExpectedCount) return Result.error(messages.countMismatch(expenses.length, expensesExpectedCount, utils))
  return Result.ok(expenses)
}

/**
 * Validate the expenses array
 * @param {Expense[]} expenses the expenses to validate
 * @param {Utils} utils the utils instance
 * @returns {Result} the result
 */
function validateExpenses(expenses, utils) {
  const { Result } = utils
  for (const { label, comment, amount, tva } of expenses) {
    if (typeof label !== 'string' || label.trim() === '') return Result.error(messages.invalidLabel)
    if (typeof comment !== 'string') return Result.error(messages.invalidComment)
    if (typeof amount !== 'number' || Number.isNaN(amount)) return Result.error(messages.invalidAmount(label))
    if (typeof tva !== 'number' || Number.isNaN(tva)) return Result.error(messages.invalidTva(label))
  }
  return Result.ok('')
}

/**
 * Get the expenses from the clipboard content, parsed and validated
 * @param {string} text the clipboard content
 * @param {Utils} utils the utils instance
 * @returns {{ ok: true, value: Expense[] } | { ok: false, error: string }} the valid expenses or the reason why they are not
 */
function getValidExpenses(text, utils) {
  const parsed = parseExpenses(text, utils)
  if (!parsed.ok) return parsed
  const validation = validateExpenses(parsed.value, utils)
  return validation.ok ? parsed : validation
}

/**
 * Find the month of the next expense report to create
 * A month is due once its last day is reached, so the first due month without report comes first, this catches a forgotten month of the current year
 * When nothing is forgotten, it is the month after the latest existing report : after november comes december, and after december comes january of the next year
 * @param {string[]} titles the titles of the existing expense reports, like "Note de frais 10/2026"
 * @param {Date} now the current date
 * @returns {Month} the month to create
 */
function getMissingMonth(titles, now = new Date()) {
  /** @type {Map<string, Month>} */
  const done = new Map()
  for (const title of titles) {
    const parsed = parseNdfTitle(title)
    if (parsed) done.set(`${parsed.year}-${parsed.month}`, parsed)
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const candidates = Array.from({ length: 12 }, (_item, index) => ({ month: index + 1, year: now.getFullYear() }))
  candidates.unshift({ month: 11, year: now.getFullYear() - 1 }, { month: 12, year: now.getFullYear() - 1 }) // la fin de l'année précédente reste dans la limite de remontée
  const currentIndex = now.getFullYear() * 12 + now.getMonth() + 1
  const maxLookBack = 2 // un mois sauté volontairement ne doit pas être proposé indéfiniment
  const forgotten = candidates.find(({ month, year }) => new Date(year, month, 0) <= today && !done.has(`${year}-${month}`) && currentIndex - (year * 12 + month) <= maxLookBack)
  if (forgotten) return forgotten
  const [latest] = [...done.values()].toSorted((first, second) => second.year * 12 + second.month - (first.year * 12 + first.month))
  /* v8 ignore next */
  if (latest === undefined) return { month: now.getMonth() + 1, year: now.getFullYear() } // aucune note de frais, rien d'oublié : le mois courant
  return latest.month === 12 ? { month: 1, year: latest.year + 1 } : { month: latest.month + 1, year: latest.year }
}

/**
 * Check if a url is the expense reports list page, the only page where the button is useful
 * @param {string} url the url to check
 * @returns {boolean} true if it is the expense reports page
 * @example isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expenses-reports?page=1') // true
 * @example isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expense-invoice') // false
 */
function isExpenseReportsPage(url) {
  return /\/expense\/expenses-reports\/?$/u.test(new URL(url).pathname)
}

/**
 * Get the title and the comment of an expense report, odd years use a dash separator so the years are easy to tell apart in the list
 * @param {Month} month the month, like { month: 11, year: 2026 }
 * @returns {{ comment: string, title: string }} the labels, like "Note de frais 11/2026" and "ndf 11/2026", or "Note de frais - 01-2027" and "ndf 01-2027"
 */
function getNdfLabels({ month, year }) {
  const paddedMonth = String(month).padStart(2, '0')
  return year % 2 === 0 ? { comment: `ndf ${paddedMonth}/${year}`, title: `Note de frais ${paddedMonth}/${year}` } : { comment: `ndf ${paddedMonth}-${year}`, title: `Note de frais - ${paddedMonth}-${year}` }
}

/**
 * Find the month of an expense report from its title, the opposite of getNdfLabels
 * @param {string} title the title, like "Note de frais 11/2026" or "Note de frais - 01-2027"
 * @returns {Month | undefined} the month, undefined if the title is not the one of an expense report
 */
function parseNdfTitle(title) {
  const { month, year } = /^Note de frais(?: -)? (?<month>\d{1,2})[/-](?<year>\d{4})$/u.exec(title.trim())?.groups ?? {}
  return month && year && Number(month) >= 1 && Number(month) <= 12 ? { month: Number(month), year: Number(year) } : undefined
}

/**
 * The status of the button when something prevents to add the expenses
 * @param {string} message the reason, shown on the button and in its tooltip
 * @returns {ButtonStatus} what the button should look like
 */
function getErrorStatus(message) {
  return { disabled: true, kind: 'error', text: `⚠️ ${message}`, title: message }
}

/**
 * Compute the status of the "add expenses" button from the clipboard content and the existing expense reports
 * @param {Result} clipboard the clipboard text, or the reason why it can not be read
 * @param {Utils} utils the utils instance
 * @param {Month} month the month of the expense report to create
 * @returns {ButtonStatus} what the button should look like
 */
function getButtonStatus(clipboard, utils, month) {
  const { error: clipboardError, value: text } = utils.Result.unwrap(clipboard)
  if (clipboardError !== undefined) return getErrorStatus(clipboardError)
  const { error } = utils.Result.unwrap(getValidExpenses(text, utils))
  if (error !== undefined) return getErrorStatus(error)
  return {
    disabled: false,
    kind: 'primary',
    text: `${getAddLabel(expensesExpectedCount, utils)} de ${utils.monthNames[month.month - 1]}`,
    title: `Créer ${getNdfLabels(month).title} datée du ${utils.formatDate(utils.getLastDay(month))}`,
  }
}

/* v8 ignore start : la partie ci-dessous pilote le DOM réel de Tiime, elle ne peut pas être testée unitairement */
function TiimeAutoExpenses() {
  const utils = new Shuutils(id)
  const { Result } = utils
  // oxlint-disable-next-line sort-keys
  const selectors = {
    /** "Créer une note de frais" dans l'écran de choix du type de note de frais, juste après avoir cliqué sur "Créer une note de frais" */
    chooseExpenseBtn: 'app-expense-report-type section > div.tds-background-secondary-surface',
    /** "Creer une note de frais" le bouton sur la page de demarrage */
    createNdfBtn: 'app-boxed-action-bar button[tds-button].tds-button-color-primary',
    /** Ajouter un label */
    formAddLabelBtn: 'app-advanced-expense-side-panel button[data-cy="label__btn-add"]',
    /** Montant TTC */
    formInputAmount: 'app-advanced-expense-side-panel #amount',
    /** Commentaire de la dépense */
    formInputComment: 'app-advanced-expense-side-panel textarea[placeholder="Ajouter un commentaire"]',
    /** Nom de la dépense */
    formInputName: 'app-advanced-expense-side-panel #expenseName',
    /** Montant de la TVA */
    formInputTva: 'app-advanced-expense-side-panel #vatAmount',
    /** Bouton qui ouvre le calendrier de la date de la dépense */
    formOpenDateBtn: 'app-advanced-expense-side-panel tds-form-field.tds-form-field-date [role="button"]',
    /** Les boutons du panneau de dépense, "Annuler" et "Enregistrer" */
    formButtons: 'app-advanced-expense-side-panel button[tds-button]',
    /** (+) Nouvelle dépense */
    newExpenseBtn: 'app-expense-report-advanced-expenses button[prefix="icon-add-filled"]',
    /** Le nom des notes de frais existantes dans la liste */
    listTitles: 'tds-body-row .document-text__up .name',
    /** Le résultat de la recherche d'un label */
    labelOption: 'tds-option[role="option"]',
    labelSearchInput: 'tds-select-option-search input',
    /** Bouton qui ouvre le calendrier de la date de création de la note de frais */
    ndfOpenDateBtn: 'tds-form-field.tds-form-field-date[label="Date de création de la note de frais"] button[aria-label="Ouvrir le calendrier"]',
    /** Le commentaire de la note de frais, dans la colonne de droite et pas dans le panneau d'une dépense */
    ndfComment: 'textarea[placeholder="Ajouter un commentaire"]:not(app-advanced-expense-side-panel *)',
    /** Le titre de la note de frais, un bouton qui devient un champ au clic */
    ndfTitleBtn: 'app-contextual-field button[data-cy="contextual-field"]',
    ndfTitleInput: 'app-contextual-field input[aria-label="Titre de la note de frais"]',
    /** Le nom de la dépense dans le tableau des dépenses de la note de frais */
    tableExpenseName: 'app-expense-report-advanced-expenses tbody tr td:nth-child(3)',
  }
  /** Le calendrier ouvert : les jours, le titre du mois affiché, et les boutons mois suivant et précédent */
  const calendar = {
    days: 'tds-datepicker .tds-datepicker-body button',
    head: 'tds-datepicker .tds-datepicker-head button',
    next: 'tds-datepicker button[aria-label="Mois suivant"]',
    previous: 'tds-datepicker button[aria-label="Mois précédent"]',
  }
  /**
   * Pick a date with the calendar of Tiime
   * @param {string} openSelector the selector of the button that opens the calendar
   * @param {{ day: number, month: number, year: number }} date the date to pick
   * @returns {Promise<Result>} the result
   */
  function pickDate(openSelector, date) {
    return utils.pickDate({ calendar, date, openSelector })
  }
  /**
   * Click the option of the label search that has exactly the wanted name, "Abonnement" would also match "Abonnement téléphone"
   * @param {Expense["label"]} label the label to choose
   * @returns {Promise<Result>} the result
   */
  async function chooseLabelOption(label) {
    const option = utils.findByText(selectors.labelOption, label)
    if (option === undefined) return Result.error(messages.labelNotFound(label))
    await utils.clickLikeHuman(option)
    return Result.ok('')
  }
  /**
   * Set the label for an expense
   * @param {Expense["label"]} label the label to set
   * @returns {Promise<Result>} the result
   */
  function setLabel(label) {
    return utils.runSteps([
      () => utils.clickElement(selectors.formAddLabelBtn),
      () => utils.fillField({ isTypedLikeHuman: true, selector: selectors.labelSearchInput, type: HTMLInputElement, value: label }),
      () => utils.pause(delays.large * 2),
      () => chooseLabelOption(label),
    ])
  }
  /**
   * Check if an expense is already filled
   * @param {Expense["label"]} label the label to check
   * @returns {boolean} true if the expense is already filled
   */
  function isExpenseFilled(label) {
    return utils.findByText(selectors.tableExpenseName, label) !== undefined
  }
  /**
   * Create the expense report
   * @returns {Promise<Result>} the result
   */
  function createNdf() {
    return utils.runSteps([() => utils.clickElement(selectors.createNdfBtn), () => utils.clickElement(selectors.chooseExpenseBtn), () => utils.checkSelectors(selectors, ['newExpenseBtn', 'ndfTitleBtn', 'ndfComment', 'ndfOpenDateBtn'])])
  }
  /**
   * Save the current expense
   * @returns {Promise<Result>} the result
   */
  function saveExpense() {
    return utils.runSteps([
      () => utils.getElementByText(selectors.formButtons, 'Enregistrer', HTMLButtonElement),
      async (/** @type {HTMLButtonElement} */ saveButton) => {
        if (saveButton.disabled) return Result.error(messages.buttonDisabled)
        await utils.clickLikeHuman(saveButton)
        return utils.pause(delays.large)
      },
    ])
  }
  /**
   * Add an expense to the page
   * @param {Expense} data the expense details
   * @param {Month} month the month of the expense report, the expense is dated the last day of this month
   * @returns {Promise<Result>} the result
   */
  async function addExpense({ label, comment, amount, tva }, month) {
    await utils.sleep(delays.large)
    if (isExpenseFilled(label)) {
      utils.log(`expense already filled : ${label}`)
      return Result.ok('')
    }
    return utils.runSteps([
      () => utils.clickElement(selectors.newExpenseBtn),
      () => utils.checkSelectors(selectors, ['formInputName', 'formInputAmount', 'formInputTva', 'formInputComment', 'formAddLabelBtn', 'formOpenDateBtn']),
      () => pickDate(selectors.formOpenDateBtn, utils.getLastDay(month)),
      () => utils.fillField({ isTypedLikeHuman: true, selector: selectors.formInputName, type: HTMLInputElement, value: label }),
      () => utils.fillField({ selector: selectors.formInputAmount, type: HTMLInputElement, value: amount }),
      () => utils.fillField({ selector: selectors.formInputTva, type: HTMLInputElement, value: tva }),
      () => setLabel(label),
      () => utils.fillField({ selector: selectors.formInputComment, type: HTMLTextAreaElement, value: comment }),
      saveExpense,
    ])
  }
  /**
   * Set the title, the comment and the creation date of the expense report
   * @param {Month} month the month of the expense report
   * @returns {Promise<Result>} the result
   */
  function setNdfDetails(month) {
    return utils.runSteps([
      () => utils.clickElement(selectors.ndfTitleBtn, HTMLButtonElement),
      () => utils.fillField({ selector: selectors.ndfTitleInput, type: HTMLInputElement, value: getNdfLabels(month).title }),
      () => utils.fillField({ selector: selectors.ndfComment, type: HTMLTextAreaElement, value: getNdfLabels(month).comment }),
      () => pickDate(selectors.ndfOpenDateBtn, utils.getLastDay(month)),
    ])
  }
  /**
   * Add multiple expenses from the clipboard
   * @param {Month} month the month of the expense report to create
   * @returns {Promise<Result>} the result
   */
  function addExpenses(month) {
    return utils.runSteps([
      () => utils.readClipboardSafe(),
      text => getValidExpenses(text, utils),
      async (/** @type {Expense[]} */ expenses) => {
        utils.log('adding expenses...', expenses)
        const added = await utils.runSteps([...expenses.map(expense => () => addExpense(expense, month)), () => setNdfDetails(month)])
        return added.ok ? Result.ok(messages.expensesAdded(expenses.length, getNdfLabels(month).title, utils)) : added
      },
    ])
  }
  /**
   * Get the month of the expense report to create, from the expense reports listed on the page
   * @returns {Month} the month to create
   */
  function getMonthToCreate() {
    return getMissingMonth(utils.findAll(selectors.listTitles, document, true).map(item => item.textContent ?? ''))
  }
  /**
   * Initialize the script
   * @param {string} reason the reason for initialization
   * @returns {Promise<Result>} the result
   */
  async function init(reason = 'unknown') {
    utils.log(`init reason :`, reason)
    if (!isExpenseReportsPage(document.location.href)) {
      const staleButton = utils.findOne(`#${id}`, document.body, true)
      if (staleButton instanceof HTMLElement && staleButton.dataset.busy !== 'true') staleButton.remove() // le bouton ne sert que sur la page des notes de frais, sauf pendant une automatisation qui change de page
      utils.log('not on the expense reports page, nothing to do')
      return Result.ok('')
    }
    const isInjected = () => utils.findOne(`#${id}`, document.body, true) !== undefined
    if (isInjected()) {
      utils.log('button already injected')
      return Result.ok('')
    }
    const { error, value: createNdfBtn } = Result.unwrap(await utils.getElement(selectors.createNdfBtn, HTMLButtonElement))
    if (error !== undefined) {
      utils.log('no create ndf button found on this page')
      return Result.ok('')
    }
    await utils.getElement(selectors.listTitles, HTMLElement) // on attend la liste pour savoir quelle note de frais créer, une liste vide est valide (premier mois d'un nouveau compte)
    if (isInjected()) return Result.ok('') // une autre initialisation a injecté le bouton pendant l'attente de la liste
    if (createNdfBtn.parentElement === null) return Result.error(messages.buttonParentNotFound)
    utils.styleButton(createNdfBtn, 'secondary') // le bouton d'origine devient secondaire, le nôtre est le bouton principal
    const addAll = utils.createButton(buttonOptions)
    /** @type {Result} */
    let clipboard = Result.ok('')
    /**
     * Refresh the button status according to the clipboard content and the existing expense reports
     * @returns {void}
     */
    function refreshStatus() {
      if (addAll.dataset.busy === 'true') return
      const status = getButtonStatus(clipboard, utils, getMonthToCreate())
      utils.updateButton(addAll, status)
    }
    createNdfBtn.parentElement.append(addAll)
    utils.animateSpawn(addAll)
    const { check } = utils.watchClipboard(result => {
      clipboard = result
      refreshStatus()
    }, addAll) // la surveillance s'arrête toute seule quand le bouton quitte la page
    addAll.addEventListener('click', async () => {
      if (addAll.dataset.busy === 'true') return // un seul lancement à la fois
      const month = getMonthToCreate()
      addAll.dataset.busy = 'true'
      try {
        await utils.runAutomation(addAll, () => utils.runSteps([createNdf, () => addExpenses(month)]))
      } catch (runError) {
        utils.showError(`Erreur inattendue : ${runError instanceof Error ? runError.message : String(runError)}`)
      } finally {
        addAll.dataset.busy = 'false'
        await check()
        refreshStatus()
      }
    })
    addAll.addEventListener('mouseenter', () => void check())
    return Result.ok('')
  }
  utils.onPageChange(
    async reason => {
      utils.showResult(await init(reason))
    },
    { events: ['mutation', 'url'], wait: delays.large },
  )
}
/* v8 ignore stop */

if (globalThis.window) TiimeAutoExpenses()
else
  module.exports = {
    getAddLabel,
    getButtonStatus,
    getErrorStatus,
    getMissingMonth,
    getNdfLabels,
    getValidExpenses,
    isExpenseReportsPage,
    messages,
    parseExpenses,
    parseNdfTitle,
    validateExpenses,
  }

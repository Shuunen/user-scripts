// @vitest-environment happy-dom

import './utils.js'

const header = 'Frais\tCommentaire\tMontant TTC\tMontant TVA'
const line1 = 'Abonnement Internet\tfibre chez Sosh\t28,99 €\t5,80 €'
const line2 = 'Gaz (prorata)\tprorata gaz\t19,75 €\t3,95 €'
const line3 = 'Loyer (prorata)\tprorata loyer\t100,00 €\t0,00 €'
const line4 = 'Electricité (prorata)\tprorata élec\t6,88 €\t1,38 €'
const line5 = 'Assurance\tassurance pro\t12,00 €\t2,00 €'
const november = { month: 11, year: 2026 }
const fiveExpenses = [header, line1, line2, line3, line4, line5].join('\n')

/**
 * Load fresh utils.js and tiime-auto-expenses.user.js with window hidden, because the modules only export when there is no window
 * @returns the script exports and a utils instance
 */
async function setup() {
  vi.resetModules()
  vi.stubGlobal('window', undefined)
  const { Shuutils } = (await import('./utils.js')) as unknown as { Shuutils: new (id: string) => unknown }
  const script = await import('./tiime-auto-expenses.user.js')
  vi.unstubAllGlobals()
  return { ...script, Shuutils, utils: new Shuutils('test') as Parameters<typeof script.getButtonStatus>[1] }
}

describe('tiime-auto-expenses getAddLabel', () => {
  it('getAddLabel A : several expenses', async () => {
    const { getAddLabel, utils } = await setup()
    expect(getAddLabel(5, utils)).toBe('Ajouter les 5 dépenses')
  })

  it('getAddLabel B : a single expense', async () => {
    const { getAddLabel, utils } = await setup()
    expect(getAddLabel(1, utils)).toBe('Ajouter la dépense')
  })
})

describe('tiime-auto-expenses parseExpenses', () => {
  it('parseExpenses A : empty clipboard', async () => {
    const { parseExpenses, utils } = await setup()
    expect(parseExpenses('  \n ', utils)).toStrictEqual({ error: 'Presse-papiers vide', ok: false })
  })

  it('parseExpenses B : not spreadsheet cells', async () => {
    const { parseExpenses, utils } = await setup()
    expect(parseExpenses('hello world', utils)).toStrictEqual({ error: 'Le presse-papiers ne contient pas de cellules de tableur', ok: false })
  })

  it('parseExpenses C : wrong headers', async () => {
    const { parseExpenses, utils } = await setup()
    const result = parseExpenses(`Nom\tNote\tPrix\tTaxe\n${line1}`, utils)
    expect(result).toStrictEqual({ error: 'En-têtes incorrects : attendu "FraisCommentaireMontant TTCMontant TVA" mais reçu "NomNotePrixTaxe"', ok: false })
  })

  it('parseExpenses D : only a few headers', async () => {
    const { parseExpenses, utils } = await setup()
    const result = parseExpenses('Frais\tCommentaire', utils)
    expect(result.ok).toBe(false)
  })

  it('parseExpenses E : 5 valid expenses', async () => {
    const { parseExpenses, utils } = await setup()
    const result = parseExpenses(fiveExpenses, utils)
    expect(result.ok).toBe(true)
    expect(result.ok && result.value).toHaveLength(5)
    expect(result.ok && result.value[0]).toStrictEqual({ amount: 28.99, comment: 'fibre chez Sosh', label: 'Abonnement Internet', tva: 5.8 })
  })

  it('parseExpenses F : extra "Mis à jour" column is ignored', async () => {
    const { parseExpenses, utils } = await setup()
    const withExtra = [`${header}\tMis à jour`, ...[line1, line2, line3, line4, line5].map(line => `${line}\t01/12/2026`)].join('\n')
    const result = parseExpenses(withExtra, utils)
    expect(result.ok && result.value).toHaveLength(5)
  })

  it('parseExpenses G : windows line endings and trailing blank lines', async () => {
    const { parseExpenses, utils } = await setup()
    const result = parseExpenses(`${fiveExpenses.replaceAll('\n', '\r\n')}\r\n\r\n`, utils)
    expect(result.ok && result.value).toHaveLength(5)
  })

  it('parseExpenses H : 4 expenses is not enough', async () => {
    const { parseExpenses, utils } = await setup()
    const result = parseExpenses([header, line1, line2, line3, line4].join('\n'), utils)
    expect(result).toStrictEqual({ error: '4 dépenses copiées sur 5 attendues', ok: false })
  })

  it('parseExpenses I : a single expense uses the singular', async () => {
    const { parseExpenses, utils } = await setup()
    expect(parseExpenses([header, line1].join('\n'), utils)).toStrictEqual({ error: '1 dépense copiée sur 5 attendues', ok: false })
  })

  it('parseExpenses J : no expense at all', async () => {
    const { parseExpenses, utils } = await setup()
    expect(parseExpenses(`${header}\t`, utils)).toStrictEqual({ error: '0 dépense copiée sur 5 attendues', ok: false })
  })

  it('parseExpenses K : missing cells fall back to empty values', async () => {
    const { parseExpenses, utils } = await setup()
    const result = parseExpenses([header, 'Seul', line2, line3, line4, line5].join('\n'), utils)
    expect(result.ok && result.value[0]).toStrictEqual({ amount: 0, comment: '', label: 'Seul', tva: 0 })
  })
})

describe('tiime-auto-expenses validateExpenses', () => {
  const valid = { amount: 10, comment: 'ok', label: 'Internet', tva: 2 }

  it('validateExpenses A : valid expenses', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([valid], utils)).toStrictEqual({ ok: true, value: '' })
  })

  it('validateExpenses B : empty label', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, label: ' ' }], utils)).toStrictEqual({ error: 'Libellé de dépense invalide', ok: false })
  })

  it('validateExpenses C : label is not a string', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, label: 3 as unknown as string }], utils).ok).toBe(false)
  })

  it('validateExpenses D : comment is not a string', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, comment: 3 as unknown as string }], utils)).toStrictEqual({ error: 'Commentaire de dépense invalide', ok: false })
  })

  it('validateExpenses E : amount is NaN', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, amount: Number.NaN }], utils)).toStrictEqual({ error: 'Montant TTC invalide pour "Internet"', ok: false })
  })

  it('validateExpenses F : amount is not a number', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, amount: '3' as unknown as number }], utils).ok).toBe(false)
  })

  it('validateExpenses G : tva is NaN', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, tva: Number.NaN }], utils)).toStrictEqual({ error: 'Montant TVA invalide pour "Internet"', ok: false })
  })

  it('validateExpenses H : tva is not a number', async () => {
    const { validateExpenses, utils } = await setup()
    expect(validateExpenses([{ ...valid, tva: '3' as unknown as number }], utils).ok).toBe(false)
  })
})

describe('tiime-auto-expenses getButtonStatus', () => {
  it('getButtonStatus A : valid clipboard', async () => {
    const { getButtonStatus, utils } = await setup()
    const status = getButtonStatus(utils.Result.ok(fiveExpenses), utils, november)
    expect(status.disabled).toBe(false)
    expect(status.text).toBe('Ajouter les 5 dépenses de novembre')
    expect(status.title).toBe('Créer Note de frais 11/2026 datée du 30/11/2026')
    expect(status.kind).toBe('primary')
  })

  it('getButtonStatus B : not enough expenses', async () => {
    const { getButtonStatus, utils } = await setup()
    const status = getButtonStatus(utils.Result.ok([header, line1, line2, line3, line4].join('\n')), utils, november)
    expect(status.disabled).toBe(true)
    expect(status.text).toBe('⚠️ 4 dépenses copiées sur 5 attendues')
    expect(status.title).toBe('4 dépenses copiées sur 5 attendues')
    expect(status.kind).toBe('error')
  })

  it('getButtonStatus C : the clipboard can not be read', async () => {
    const { getButtonStatus, utils } = await setup()
    const status = getButtonStatus(utils.Result.error('Presse-papiers inaccessible : cliquez sur la page'), utils, november)
    expect(status.disabled).toBe(true)
    expect(status.text).toBe('⚠️ Presse-papiers inaccessible : cliquez sur la page')
    expect(status.title).toBe('Presse-papiers inaccessible : cliquez sur la page')
  })

  it('getButtonStatus E : parsed but invalid expense', async () => {
    const { getButtonStatus, utils } = await setup()
    const status = getButtonStatus(utils.Result.ok([header, line1, line2, line3, line4, '\tvide\t1 €\t0 €'].join('\n')), utils, november)
    expect(status.disabled).toBe(true)
    expect(status.title).toBe('Libellé de dépense invalide')
  })
})

/**
 * Build expense report titles
 * @param months the months numbers
 * @param year the year
 * @returns the titles, like "Note de frais 03/2026"
 */
function titles(months: number[], year = 2026) {
  return months.map(month => `Note de frais ${String(month).padStart(2, '0')}/${year}`)
}

describe('tiime-auto-expenses months', () => {
  const allUntilOctober = titles([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])

  it('getMissingMonth A : november is missing on the 1st of december', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth(allUntilOctober, new Date(2026, 11, 1))).toStrictEqual(november)
  })

  it('getMissingMonth B : november is due on the 30th of november', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth(allUntilOctober, new Date(2026, 10, 30))).toStrictEqual(november)
  })

  it('getMissingMonth C : the next month is proposed even if it is not due yet', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth(allUntilOctober, new Date(2026, 10, 29))).toStrictEqual(november)
  })

  it('getMissingMonth D : after november comes december', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth([...allUntilOctober, ...titles([11])], new Date(2026, 11, 1))).toStrictEqual({ month: 12, year: 2026 })
  })

  it('getMissingMonth D2 : after december comes january of the next year', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth([...allUntilOctober, ...titles([11, 12])], new Date(2026, 11, 31))).toStrictEqual({ month: 1, year: 2027 })
  })

  it('getMissingMonth D3 : the latest report wins over an older year', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth([...titles([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 2025), ...titles([1], 2026)], new Date(2026, 1, 1))).toStrictEqual({ month: 2, year: 2026 })
  })

  it('getMissingMonth E : the earliest recently missing month comes first', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth(titles([1, 2, 3, 5]), new Date(2026, 5, 30))).toStrictEqual({ month: 4, year: 2026 })
  })

  it('getMissingMonth E2 : a month skipped long ago is not proposed forever', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth(titles([1, 2, 4, 5]), new Date(2026, 5, 30))).toStrictEqual({ month: 6, year: 2026 })
  })

  it('getMissingMonth E3 : without any report, only the recent due months are proposed, never a crash', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth([], new Date(2026, 5, 15))).toStrictEqual({ month: 4, year: 2026 })
    expect(getMissingMonth([], new Date(2026, 0, 1))).toStrictEqual({ month: 11, year: 2025 })
  })

  it('getMissingMonth F : unpadded months, spaces and other titles are handled', async () => {
    const { getMissingMonth } = await setup()
    const existing = [' Note de frais 1/2026 ', 'Note de frais restaurant 03/09/2026', 'ndf 02/2026', 'Note de frais 02/2026']
    expect(getMissingMonth(existing, new Date(2026, 2, 31))).toStrictEqual({ month: 3, year: 2026 })
  })

  it('getMissingMonth G : the end of the previous year is checked within the look-back only', async () => {
    const { getMissingMonth } = await setup()
    expect(getMissingMonth([], new Date(2026, 0, 15))).toStrictEqual({ month: 11, year: 2025 })
    expect(getMissingMonth(titles([11, 12], 2025), new Date(2026, 0, 31))).toStrictEqual({ month: 1, year: 2026 })
    expect(getMissingMonth([], new Date(2026, 1, 5))).toStrictEqual({ month: 12, year: 2025 })
    expect(getMissingMonth(titles([11], 2025), new Date(2027, 1, 1))).toStrictEqual({ month: 12, year: 2026 })
  })

  it('getMissingMonth H : uses the current date by default', async () => {
    const { getMissingMonth } = await setup()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 1))
    const result = getMissingMonth(allUntilOctober)
    vi.useRealTimers()
    expect(result).toStrictEqual(november)
  })

  it('getNdfLabels A : even years use a slash and a padded month', async () => {
    const { getNdfLabels } = await setup()
    expect(getNdfLabels(november)).toStrictEqual({ comment: 'ndf 11/2026', title: 'Note de frais 11/2026' })
    expect(getNdfLabels({ month: 3, year: 2026 })).toStrictEqual({ comment: 'ndf 03/2026', title: 'Note de frais 03/2026' })
  })

  it('getNdfLabels B : odd years use a dash', async () => {
    const { getNdfLabels } = await setup()
    expect(getNdfLabels({ month: 1, year: 2027 })).toStrictEqual({ comment: 'ndf 01-2027', title: 'Note de frais - 01-2027' })
  })

  it('parseNdfTitle Z : refuses impossible months', async () => {
    const { parseNdfTitle } = await setup()
    expect(parseNdfTitle('Note de frais 13/2026')).toBeUndefined()
    expect(parseNdfTitle('Note de frais 00/2026')).toBeUndefined()
  })

  it('parseNdfTitle A : finds the month of the titles of both formats', async () => {
    const { parseNdfTitle } = await setup()
    expect(parseNdfTitle('Note de frais 11/2026')).toStrictEqual(november)
    expect(parseNdfTitle(' Note de frais 1/2026 ')).toStrictEqual({ month: 1, year: 2026 })
    expect(parseNdfTitle('Note de frais - 01-2027')).toStrictEqual({ month: 1, year: 2027 })
  })

  it('parseNdfTitle B : undefined for the other titles', async () => {
    const { parseNdfTitle } = await setup()
    expect(parseNdfTitle('Note de frais restaurant 03/09/2026')).toBeUndefined()
    expect(parseNdfTitle('ndf 11/2026')).toBeUndefined()
    expect(parseNdfTitle('')).toBeUndefined()
  })

  it('parseNdfTitle C : reads back every title made by getNdfLabels', async () => {
    const { getNdfLabels, parseNdfTitle } = await setup()
    for (let year = 2024; year <= 2031; year += 1) for (let month = 1; month <= 12; month += 1) expect(parseNdfTitle(getNdfLabels({ month, year }).title)).toStrictEqual({ month, year })
  })
})

describe('tiime-auto-expenses isExpenseReportsPage', () => {
  it('isExpenseReportsPage A : the expense reports list', async () => {
    const { isExpenseReportsPage } = await setup()
    expect(isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expenses-reports?page=1&sort=metadata.date:desc')).toBe(true)
    expect(isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expenses-reports')).toBe(true)
    expect(isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expenses-reports/')).toBe(true)
  })

  it('isExpenseReportsPage B : other expense pages', async () => {
    const { isExpenseReportsPage } = await setup()
    expect(isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expense-invoice')).toBe(false)
    expect(isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/mileage-allowances')).toBe(false)
  })

  it('isExpenseReportsPage C : the editor of an expense report', async () => {
    const { isExpenseReportsPage } = await setup()
    expect(isExpenseReportsPage('https://apps.tiime.fr/companies/154239/expense/expenses-reports/123/edit')).toBe(false)
  })
})

describe('tiime-auto-expenses messages', () => {
  it('messages A : static messages are in french', async () => {
    const { messages } = await setup()
    expect(messages.invalidLabel).toBe('Libellé de dépense invalide')
    expect(messages.listNotFound).toBe('Liste des notes de frais introuvable')
  })

  it('messages B : messages with details', async () => {
    const { messages, utils } = await setup()
    expect(messages.labelNotFound('Gaz')).toBe('Label "Gaz" introuvable, il doit exister dans Tiime avec exactement ce nom')
    expect(messages.countMismatch(1, 5, utils)).toBe('1 dépense copiée sur 5 attendues')
  })

  it('messages C : the success message follows the plural', async () => {
    const { messages, utils } = await setup()
    expect(messages.expensesAdded(5, 'Note de frais 11/2026', utils)).toBe('5 dépenses ajoutées à la note de frais 11/2026 😎')
    expect(messages.expensesAdded(1, 'Note de frais 11/2026', utils)).toBe('1 dépense ajoutée à la note de frais 11/2026 😎')
  })
})

describe('tiime-auto-expenses getValidExpenses', () => {
  it('getValidExpenses A : valid expenses', async () => {
    const { getValidExpenses, utils } = await setup()
    const result = getValidExpenses(fiveExpenses, utils)
    expect(result.ok && result.value).toHaveLength(5)
  })

  it('getValidExpenses B : parse error comes first', async () => {
    const { getValidExpenses, utils } = await setup()
    expect(getValidExpenses('', utils)).toStrictEqual({ error: 'Presse-papiers vide', ok: false })
  })

  it('getValidExpenses C : validation error when the label is empty', async () => {
    const { getValidExpenses, utils } = await setup()
    const result = getValidExpenses([header, line1, line2, line3, line4, '\tvide\t1 €\t0 €'].join('\n'), utils)
    expect(result).toStrictEqual({ error: 'Libellé de dépense invalide', ok: false })
  })
})

describe('tiime-auto-expenses script', () => {
  it('starts the script when a window exists', async () => {
    const { Shuutils } = await setup()
    vi.useFakeTimers()
    vi.resetModules()
    vi.stubGlobal('Shuutils', Shuutils)
    const loaded = (await import('./tiime-auto-expenses.user.js')) as Record<string, unknown>
    vi.unstubAllGlobals()
    vi.useRealTimers()
    expect(loaded.plural).toBeUndefined()
  })
})

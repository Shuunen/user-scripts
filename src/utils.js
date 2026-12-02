/**
 * Result helpers, a tiny port of resultx to get errors as values instead of throws
 * @see https://github.com/johannschopplich/resultx (MIT License Copyright (c) 2023-PRESENT Johann Schopplich)
 */
const Result = {
  /** @type {<E>(error: E) => { ok: false, error: E }} create a failed result, ex : utils.Result.error('oh no') */
  error: error => ({ error, ok: false }),
  /** @type {<T>(value: T) => { ok: true, value: T }} create a successful result, ex : utils.Result.ok(42) */
  ok: value => ({ ok: true, value }),
  /** @type {<T>(fnOrPromise: (() => T) | Promise<T>) => any} run a fn or await a promise, ex : utils.Result.trySafe(() => JSON.parse(input)) */
  trySafe(fnOrPromise) {
    if (fnOrPromise instanceof Promise) return fnOrPromise.then(this.ok).catch(this.error)
    try {
      return this.ok(fnOrPromise())
    } catch (error) {
      return this.error(error)
    }
  },
  /** @type {<T, E>(result: { ok: true, value: T } | { ok: false, error: E }) => { value: T, error: undefined } | { value: undefined, error: E }} unwrap a result, ex : const { error, value } = utils.Result.unwrap(result) */
  unwrap: result => (result.ok ? { error: undefined, value: result.value } : { error: result.error, value: undefined }),
}

/**
 * A result carrying a message, an empty value means "nothing worth telling the user"
 * @typedef {{ ok: true, value: string } | { ok: false, error: string }} MessageResult
 */

/**
 * The result of a step, its value can be anything because it is given to the next step
 * @typedef {{ ok: true, value: any } | { ok: false, error: string }} StepResult
 */

/**
 * The look of a button : the primary one is the accent color, the secondary one is white with a border, the error one is red
 * @typedef {'error' | 'primary' | 'secondary'} ButtonKind
 */

/**
 * Collection of utility functions to help with common tasks in my user scripts.
 */
class Shuutils {
  automationStopMessage = 'Auto-remplissage arrêté à ta demande'
  id = ''
  /** The colors shared by the interfaces added to the sites : the accent of the fake cursor, the highlights and the primary buttons, the error of the stop button, and neutral ones */
  theme = {
    accent: 'rgb(49, 195, 102)',
    accentGlow: 'rgba(49, 195, 102, 0.55)',
    accentGlowFaded: 'rgba(49, 195, 102, 0)',
    error: '#d32f2f',
    errorShadow: 'rgba(211, 47, 47, 0.45)',
    neutral: '#344054',
    neutralBorder: '#d0d5dd',
  }
  monthNames = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  /** Reset of the default style of a popover : the side panels of the sites live in the top layer of the browser, only other popovers can go in front of them */
  popoverReset = { background: 'transparent', border: 'none', inset: 'auto', margin: '0', overflow: 'visible', padding: '0' }
  Result = Result
  version = '2.7.0'
  willDebug = false
  /**
   * The ShuUserScriptUtils constructor
   * @param {string} id the user script id/name/marker like "lbc-dpe", "amz-aio"
   * @param {boolean} willDebug if true, will log more stuff
   * @example const utils = new Shuutils('lbc-dpe', true)
   */
  constructor(id = 'shu-app', willDebug = false) {
    this.id = id
    this.willDebug = willDebug
    this.debug('using Shuutils', this.version)
  }
  /** @type {{ highlighted?: { animation: Animation, element: HTMLElement, outline: string, outlineOffset: string }, isStopped: boolean, ui?: { cursor: HTMLElement, stopButton: HTMLElement } }} the state of the visible automation : fake cursor, highlighted element and stop button */
  // oxlint-disable-next-line typescript/prefer-readonly
  #automation = { isStopped: false }
  /**
   * Stop the automation when the user presses escape
   * @param {KeyboardEvent} event the keyboard event
   * @returns {void}
   */
  // oxlint-disable-next-line typescript/prefer-readonly
  #onEscape = event => {
    if (event.key === 'Escape') this.stopAutomation()
  }
  /**
   * Remove the highlight of the previously targeted element and restore its own outline
   * @returns {void}
   */
  #clearHighlight() {
    const { highlighted } = this.#automation
    if (highlighted === undefined) return
    highlighted.animation.cancel()
    highlighted.element.style.outline = highlighted.outline
    highlighted.element.style.outlineOffset = highlighted.outlineOffset
    this.#automation.highlighted = undefined
  }
  /**
   * Get the point where the fake cursor should go to target an element : the left part of the wide elements, the center of the others
   * @param {HTMLElement} element the targeted element
   * @returns {{ left: number, top: number }} the position of the tip of the cursor in the viewport
   */
  #getTargetPoint(element) {
    const { height, left, top, width } = element.getBoundingClientRect()
    return { left: left + Math.min(width / 2, 40), top: top + height / 2 }
  }
  /**
   * Make an element spawn with a soft organic pop : it grows with a little overshoot, like a drop that settles
   * @param {HTMLElement} element the element to animate
   * @returns {void}
   * @example utils.animateSpawn(button)
   */
  animateSpawn(element) {
    if (this.isReducedMotion()) return
    element.animate(
      [
        { filter: 'blur(6px)', offset: 0, opacity: 0, transform: 'translateY(10px) scale(0.5, 0.7)' },
        { filter: 'blur(0)', offset: 0.55, opacity: 1, transform: 'translateY(-3px) scale(1.08, 0.96)' },
        { offset: 0.75, transform: 'translateY(1px) scale(0.98, 1.03)' },
        { offset: 0.9, transform: 'translateY(0) scale(1.01, 0.995)' },
        { filter: 'blur(0)', offset: 1, opacity: 1, transform: 'translateY(0) scale(1)' },
      ],
      { duration: 700, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' },
    )
  }
  /**
   * Put an element in the top layer of the browser, above the side panels and dialogs that live there too
   * @param {HTMLElement} element the element, already added to the page
   * @returns {void}
   * @example utils.bringToFront(banner)
   */
  bringToFront(element) {
    element.popover = 'manual'
    if (element.matches(':popover-open')) element.hidePopover()
    element.showPopover()
  }
  /**
   * Find an element and click it like a user would do, with the fake cursor if an automation is running
   * @param {string} selector the selector of the element to click
   * @param {typeof HTMLElement} type the expected element type
   * @returns {Promise<MessageResult>} the result
   * @example await utils.clickElement('button.save', HTMLButtonElement)
   */
  async clickElement(selector, type = HTMLElement) {
    const { error, value: element } = Result.unwrap(await this.getElement(selector, type))
    if (error !== undefined) return Result.error(error)
    await this.clickLikeHuman(element)
    return Result.ok('')
  }
  /**
   * Click an element like a user : the fake cursor goes there, a ring shows the click, then the click happens
   * @param {HTMLElement} element the element to click
   * @returns {Promise<void>} nothing
   * @example await utils.clickLikeHuman(button)
   */
  async clickLikeHuman(element) {
    await this.pointAt(element)
    if (this.#automation.isStopped) return // l'arrêt demandé pendant le déplacement du curseur ne doit pas laisser passer un dernier clic
    const cursor = this.#automation.ui?.cursor
    if (cursor !== undefined && !this.isReducedMotion()) {
      const ring = document.createElement('div')
      ring.dataset.shuAutomation = 'true'
      const { left, top } = this.#getTargetPoint(element)
      Object.assign(ring.style, this.popoverReset, {
        border: `3px solid ${this.theme.accent}`,
        borderRadius: '50%',
        height: '28px',
        left: `${left - 14}px`,
        pointerEvents: 'none',
        position: 'fixed',
        top: `${top - 14}px`,
        width: '28px',
        zIndex: '2147483646',
      })
      document.body.append(ring)
      this.bringToFront(ring)
      ring
        .animate(
          [
            { opacity: 0.9, transform: 'scale(0.3)' },
            { opacity: 0, transform: 'scale(2.4)' },
          ],
          { duration: 500, easing: 'ease-out' },
        )
        .addEventListener('finish', () => ring.remove())
      cursor.animate([{ transform: `${cursor.style.transform} scale(1)` }, { transform: `${cursor.style.transform} scale(0.8)` }, { transform: `${cursor.style.transform} scale(1)` }], { duration: 250 })
    }
    element.click()
  }
  /**
   * Hide the fake cursor and the stop button, the automation is over
   * @returns {void}
   * @example utils.endAutomation()
   */
  endAutomation() {
    this.#clearHighlight()
    this.#automation.ui?.cursor.remove()
    this.#automation.ui?.stopButton.remove()
    this.#automation.ui = undefined
    this.#automation.isStopped = false
    document.removeEventListener('keydown', this.#onEscape)
  }
  /**
   * Find a field, point it and fill it
   * @param {{ selector: string, type: typeof HTMLInputElement | typeof HTMLTextAreaElement, value: string | number, isTypedLikeHuman?: boolean }} field the selector and the expected type of the field, the value to set, and if it is typed char by char (it does not work in the textareas : nothing appears)
   * @returns {Promise<MessageResult>} the result
   * @example await utils.fillField({ selector: '#name', type: HTMLInputElement, value: 'hello' })
   */
  async fillField({ isTypedLikeHuman = false, selector, type, value }) {
    this.log(`filling "${selector}" with "${value}"`)
    const { error, value: field } = Result.unwrap(await this.getElement(selector, type))
    if (error !== undefined) return Result.error(error)
    await this.pointAt(field)
    if (this.#automation.isStopped) return Result.error(this.automationStopMessage) // l'arrêt demandé pendant le déplacement du curseur ne doit pas laisser remplir un dernier champ
    if (isTypedLikeHuman) await this.fillLikeHuman(field, String(value))
    else await this.fillInput(field, value)
    return Result.ok('')
  }
  /**
   * Turn a clipboard read failure into a short readable message, the browser ones are very long and in english
   * @param {unknown} error the error thrown when reading the clipboard
   * @returns {string} the message, like "Presse-papiers inaccessible : cliquez sur la page"
   * @example utils.getClipboardErrorMessage(new Error('Document is not focused')) // returns 'Presse-papiers inaccessible : cliquez sur la page'
   */
  getClipboardErrorMessage(error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/not focused/iu.test(message)) return 'Presse-papiers inaccessible : cliquez sur la page'
    if (/denied|not\s?allowed/iu.test(message)) return 'Accès au presse-papiers refusé'
    return 'Presse-papiers illisible'
  }
  /**
   * Get the last day of a month
   * @param {{ month: number, year: number }} month the month from 1 to 12, like { month: 11, year: 2026 }
   * @returns {{ day: number, month: number, year: number }} the last day, like { day: 30, month: 11, year: 2026 }
   * @example utils.getLastDay({ month: 2, year: 2028 }) // returns { day: 29, month: 2, year: 2028 }
   */
  getLastDay({ month, year }) {
    return { day: new Date(year, month, 0).getDate(), month, year }
  }
  /**
   * Check if the user asked the system to reduce the animations
   * @returns {boolean} true if the animations should be reduced
   */
  isReducedMotion() {
    return globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
  /**
   * Check if the user asked to stop the running automation
   * @returns {boolean} true if the automation must stop
   */
  get isAutomationStopped() {
    return this.#automation.isStopped
  }
  /**
   * Return "s" when the count needs a plural, in french 0 and 1 are singular
   * @param {number} count the count
   * @returns {string} "s" or an empty string
   * @example utils.plural(2) // returns 's'
   */
  plural(count) {
    return count > 1 ? 's' : ''
  }
  /**
   * Move the fake cursor to an element and highlight it, so the user sees where the script is working
   * @param {HTMLElement} element the element the script is about to use
   * @returns {Promise<void>} nothing
   * @example await utils.pointAt(input)
   */
  async pointAt(element) {
    this.#clearHighlight()
    element.scrollIntoView({ block: 'nearest' })
    const { ui } = this.#automation
    if (ui === undefined) return // hors automatisation rien ne retirerait la surbrillance
    this.#automation.highlighted = {
      animation: element.animate([{ boxShadow: `0 0 0 2px ${this.theme.accentGlow}` }, { boxShadow: `0 0 0 10px ${this.theme.accentGlowFaded}` }], { duration: 900, iterations: Number.POSITIVE_INFINITY }),
      element,
      outline: element.style.outline,
      outlineOffset: element.style.outlineOffset,
    }
    element.style.outline = `3px solid ${this.theme.accent}`
    element.style.outlineOffset = '3px'
    const { cursor } = ui
    this.bringToFront(cursor) // the side panels of the sites live in the top layer, the cursor has to go back in front of them
    this.bringToFront(ui.stopButton)
    const { left, top } = this.#getTargetPoint(element)
    const isReduced = this.isReducedMotion()
    cursor.style.transition = isReduced ? 'none' : 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1)'
    cursor.style.transform = `translate(${left - 3}px, ${top - 2}px)`
    await this.sleep(isReduced ? 100 : 600)
  }
  /**
   * Show the fake cursor and a big stop button : the user can stop the automation at any time, with the button or the escape key
   * @param {HTMLElement} from the element the fake cursor starts from
   * @returns {void}
   * @example utils.startAutomation(startButton)
   */
  startAutomation(from) {
    this.endAutomation()
    this.#automation.isStopped = false
    const cursor = document.createElement('div')
    cursor.dataset.shuAutomation = 'true'
    Object.assign(cursor.style, this.popoverReset, { height: '28px', left: '0', pointerEvents: 'none', position: 'fixed', top: '0', width: '28px', zIndex: '2147483647' })
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    for (const [name, value] of Object.entries({ height: '28', viewBox: '0 0 24 24', width: '28' })) svg.setAttribute(name, value)
    svg.style.filter = 'drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35))'
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    arrow.setAttribute('d', 'M3 2l7.5 19 2.6-7.9L21 10.5z')
    for (const [name, value] of Object.entries({ fill: '#fff', stroke: '#1f2937', 'stroke-linejoin': 'round', 'stroke-width': '1.6' })) arrow.setAttribute(name, value)
    svg.append(arrow)
    cursor.append(svg)
    const { left, top } = this.#getTargetPoint(from)
    cursor.style.transform = `translate(${left - 3}px, ${top - 2}px)`
    document.body.append(cursor)
    this.bringToFront(cursor)
    const button = this.createButton({ kind: 'error', label: "⏹ Arrêter l'auto-remplissage (Échap)" })
    button.dataset.shuAutomation = 'true'
    Object.assign(button.style, this.popoverReset)
    this.styleButton(button, 'error') // the reset of the popover removed the background
    Object.assign(button.style, {
      boxShadow: `0 8px 24px ${this.theme.errorShadow}`,
      font: '800 18px / 24px Nunito, "Helvetica Neue", sans-serif',
      left: '0',
      marginInline: 'auto',
      padding: '16px 40px',
      position: 'fixed',
      right: '0',
      top: '16px',
      width: 'fit-content',
      zIndex: '2147483647',
    })
    button.addEventListener('click', () => {
      this.stopAutomation()
    })
    document.body.append(button)
    this.bringToFront(button)
    this.#automation.ui = { cursor, stopButton: button }
    this.animateSpawn(button)
    document.addEventListener('keydown', this.#onEscape)
  }
  /**
   * Ask the running automation to stop : the running step ends and the next ones of runSteps are skipped, does nothing when no automation is running
   * @returns {void}
   * @example utils.stopAutomation()
   */
  stopAutomation() {
    if (this.#automation.ui === undefined) return // nothing to stop
    this.#automation.isStopped = true
    this.#automation.ui.stopButton.textContent = 'Arrêt en cours…'
  }
  /**
   * Get the style of a kind of button, the only place where the buttons of all the user scripts are designed
   * @param {ButtonKind} kind the kind of button
   * @returns {Record<string, string>} the style properties
   */
  #getButtonStyle(kind) {
    const base = { border: '1px solid transparent', borderRadius: '9999px', color: 'white', cursor: 'pointer', font: '800 14px / 20px Nunito, "Helvetica Neue", sans-serif', padding: '4px 24px' }
    const kinds = {
      error: { backgroundColor: this.theme.error },
      primary: { backgroundColor: this.theme.accent },
      secondary: { backgroundColor: 'white', border: `1px solid ${this.theme.neutralBorder}`, color: this.theme.neutral },
    }
    return { ...base, ...kinds[kind] }
  }
  /**
   * Create a button with the look shared by all the user scripts
   * @param {{ attributes?: Record<string, string>, id?: string, kind?: ButtonKind, label?: string, title?: string }} options the id, the label, the tooltip, the kind and the attributes to add
   * @returns {HTMLButtonElement} the button, not added to the page yet
   * @example const button = utils.createButton({ id: 'my-button', label: 'Go' })
   */
  createButton({ attributes = {}, id = '', kind = 'primary', label = '', title = '' } = {}) {
    const button = document.createElement('button')
    button.type = 'button'
    button.id = id
    button.textContent = label
    button.title = title
    for (const [name, value] of Object.entries(attributes)) button.setAttribute(name, value)
    this.styleButton(button, kind)
    return button
  }
  /**
   * Give the shared look to a button, even one that belongs to the site
   * @param {HTMLElement} button the button to style
   * @param {ButtonKind} kind the kind of button
   * @returns {void}
   * @example utils.styleButton(siteButton, 'secondary')
   */
  styleButton(button, kind) {
    Object.assign(button.style, this.#getButtonStyle(kind))
  }
  /**
   * Update a button : its text, its tooltip, its kind, and if it can be clicked
   * @param {HTMLButtonElement} button the button to update
   * @param {{ disabled?: boolean, kind?: ButtonKind, text: string, title?: string }} state what the button should look like
   * @returns {void}
   * @example utils.updateButton(button, { disabled: true, kind: 'error', text: 'Nope', title: 'Why not' })
   */
  updateButton(button, { disabled = false, kind = 'primary', text, title = '' }) {
    button.disabled = disabled
    button.title = title
    button.textContent = text
    this.styleButton(button, kind)
    button.style.cursor = disabled ? 'not-allowed' : 'pointer'
  }
  /**
   * Check that some css selectors still find something, to fail early and tell exactly which ones the site changed
   * @param {Record<string, string>} selectors all the selectors by name
   * @param {string[]} names the names of the selectors to check
   * @returns {Promise<MessageResult>} the result, the error lists the broken selectors
   * @example await utils.checkSelectors({ save: 'button.save', title: 'h1' }, ['save', 'title'])
   */
  async checkSelectors(selectors, names) {
    const checks = await Promise.all(
      names.map(async name => {
        const result = await this.getElement(selectors[name] ?? '', HTMLElement)
        return { isFound: result.ok, name }
      }),
    )
    const broken = checks.filter(check => !check.isFound).map(check => check.name)
    return broken.length > 0 ? Result.error(`Le site a changé son interface, ces sélecteurs ne trouvent plus rien : ${broken.join(', ')}`) : Result.ok('')
  }
  /**
   * Click the element that has exactly the wanted text, like a user would do
   * @param {string} selector the selector of the candidates
   * @param {string} text the exact text of the element to click
   * @returns {Promise<MessageResult>} the result
   * @example await utils.clickByText('button', 'Enregistrer')
   */
  async clickByText(selector, text) {
    const { error, value: element } = Result.unwrap(await this.getElementByText(selector, text))
    if (error !== undefined) return Result.error(error)
    await this.clickLikeHuman(element)
    return Result.ok('')
  }
  /**
   * Find the first element that has exactly the wanted text
   * @param {string} selector the selector of the candidates
   * @param {string} text the exact text of the element, spaces around are ignored
   * @returns {HTMLElement | undefined} the element found, undefined if none matches
   * @example const option = utils.findByText('li', 'Gaz')
   */
  findByText(selector, text) {
    return this.findAll(selector, document, true).find(item => item.textContent?.trim() === text)
  }
  /**
   * Format a date like dd/mm/yyyy
   * @param {{ day: number, month: number, year: number }} date the date, like { day: 30, month: 11, year: 2026 }
   * @returns {string} the date, like "30/11/2026"
   * @example utils.formatDate({ day: 5, month: 3, year: 2026 }) // returns '05/03/2026'
   */
  formatDate({ day, month, year }) {
    return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`
  }
  /**
   * Get an element that has exactly the wanted text, waiting for the candidates to appear
   * @template {typeof HTMLElement} T the expected element class, e.g. HTMLButtonElement
   * @param {string} selector the selector of the candidates
   * @param {string} text the exact text of the element
   * @param {T} type the expected element type
   * @returns {Promise<{ ok: true, value: InstanceType<T> } | { ok: false, error: string }>} the element or an error
   * @example const { value: button } = utils.Result.unwrap(await utils.getElementByText('button', 'Enregistrer', HTMLButtonElement))
   */
  async getElementByText(selector, text, type = /** @type {T} */ (HTMLElement)) {
    const { error } = Result.unwrap(await this.getElement(selector, type))
    if (error !== undefined) return Result.error(error)
    let element = this.findAll(selector, document, true).find(item => item instanceof type && item.textContent?.trim() === text)
    for (let attempt = 0; element === undefined && attempt < 10; attempt += 1) {
      // les candidats peuvent apparaître avant celui qu'on cherche, on laisse la page finir de s'afficher
      // oxlint-disable-next-line no-await-in-loop
      await this.sleep(100)
      element = this.findAll(selector, document, true).find(item => item instanceof type && item.textContent?.trim() === text)
    }
    return element instanceof type ? Result.ok(/** @type {InstanceType<T>} */ (element)) : Result.error(`Élément "${text}" introuvable sur la page`)
  }
  /**
   * Get the label of a month like "novembre 2026"
   * @param {{ month: number, year: number }} month the month from 1 to 12, like { month: 11, year: 2026 }
   * @returns {string} the label, like "novembre 2026"
   * @example utils.getMonthLabel({ month: 2, year: 2026 }) // returns 'février 2026'
   */
  getMonthLabel({ month, year }) {
    return `${this.monthNames[month - 1]} ${year}`
  }
  /**
   * Call a function each time the user comes back to the page : the focus, the mouse and the visibility are not always ready right away, so it also retries a few times
   * @param {() => void} refresh the function to call, it must be fast and safe to call often
   * @param {number} intervalMs the delay between two calls while the page has the focus
   * @returns {() => void} a function that stops all of it
   * @example const stop = utils.onUserReturn(() => refresh())
   */
  onUserReturn(refresh, intervalMs = 2000) {
    /** @type {ReturnType<typeof setTimeout>[]} */
    let timers = []
    let lastRun = 0
    const run = () => {
      const now = Date.now()
      if (now - lastRun < 500) return // mouseover fires on every element crossed, do not stack timers
      lastRun = now
      for (const timer of timers) clearTimeout(timer)
      timers = [0, 300, 1000, 2000].map(delay => setTimeout(refresh, delay))
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') run()
    }
    globalThis.addEventListener('focus', run)
    document.addEventListener('visibilitychange', onVisibilityChange)
    document.addEventListener('mouseover', run)
    const interval = setInterval(() => {
      if (document.hasFocus()) refresh()
    }, intervalMs)
    return () => {
      globalThis.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      document.removeEventListener('mouseover', run)
      clearInterval(interval)
      for (const timer of timers) clearTimeout(timer)
    }
  }
  /**
   * Watch the clipboard : tell when its content changes, or the reason why it can not be read, checked each time the user comes back to the page
   * @param {(clipboard: MessageResult) => void} onChange called with the clipboard text or the error, once at start then only when it changes
   * @param {HTMLElement} [owner] when this element leaves the page, the watch stops by itself
   * @returns {{ check: () => Promise<void>, stop: () => void }} check reads the clipboard right now, stop ends the watch
   * @example const { check, stop } = utils.watchClipboard(({ value }) => console.log(value), button)
   */
  watchClipboard(onChange, owner) {
    let last = ''
    let sequence = 0
    const check = async () => {
      sequence += 1
      const current = sequence
      const clipboard = await this.readClipboardSafe()
      if (current !== sequence) return // a more recent read exists, its result is the one to use
      const key = JSON.stringify(clipboard)
      if (key === last) return
      last = key
      onChange(clipboard)
    }
    const stop = this.onUserReturn(() => {
      if (owner?.isConnected === false) stop()
      else void check()
    })
    void check()
    return { check, stop }
  }
  /**
   * Run a function at the start, then each time something happens on the page, debounced so it is not called too often
   * The function must be safe to run many times : do nothing when the work is already done, and do not add elements on each run
   * @param {(reason: string) => void} start the function to run, with the reason why it runs : "page-start" or "page-" followed by the name of the event, like "page-scroll" or "page-url"
   * @param {{ events?: ('click' | 'focus' | 'mutation' | 'scroll' | 'url')[], wait?: number }} options the events that trigger it, "mutation", "scroll" and "url" change by default, and the time to wait in ms after a trigger
   * @returns {(reason: string) => Promise<void>} the debounced function, call it with a reason to run it on demand
   * @example utils.onPageChange(reason => augmentItems(reason))
   * @example utils.onPageChange(init, { events: ['url'], wait: 1000 })
   */
  onPageChange(start, { events = ['mutation', 'scroll', 'url'], wait = 500 } = {}) {
    const debounced = /** @type {(reason: string) => Promise<void>} */ (this.debounce(start, wait))
    /** @type {(reason: string) => Promise<void>} */
    const safe = async reason => {
      try {
        await debounced(reason)
      } catch (error) {
        this.warn(`onPageChange : "${reason}" failed`, error)
      }
    }
    if (events.includes('scroll')) globalThis.addEventListener('scroll', () => void safe('page-scroll'))
    if (events.includes('click')) globalThis.addEventListener('click', () => void safe('page-click'))
    if (events.includes('focus')) globalThis.addEventListener('focus', () => void safe('page-focus'))
    if (events.includes('url')) this.onUrlChange(() => void safe('page-url'), document.location.href)
    if (events.includes('mutation')) this.onPageMutation(() => void safe('page-mutation'))
    void safe('page-start')
    return safe
  }
  /**
   * Parse the spreadsheet cells found in a text, like the ones copied from Google Sheets : one line per row, one tab per cell
   * @param {string} text the text, like the clipboard content
   * @returns {{ ok: true, value: string[][] } | { ok: false, error: string }} the rows of cells, blank lines are ignored
   * @example utils.parseClipboardTable('a\tb\nc\td') // returns { ok: true, value: [['a', 'b'], ['c', 'd']] }
   */
  parseClipboardTable(text) {
    if (text.trim() === '') return Result.error('Presse-papiers vide')
    if (!text.includes('\t')) return Result.error('Le presse-papiers ne contient pas de cellules de tableur')
    return Result.ok(
      text
        .split(/\r?\n/u)
        .filter(line => line.trim() !== '')
        .map(line => line.split('\t')),
    )
  }
  /**
   * Wait a bit, as a step that can be chained with the others in runSteps
   * @param {number} ms the time to wait
   * @returns {Promise<MessageResult>} an ok result once the time has passed
   * @example await utils.runSteps([() => utils.clickElement('button'), () => utils.pause(500)])
   */
  async pause(ms) {
    await this.sleep(ms)
    return Result.ok('')
  }
  /**
   * Find the index of a month from its name, ignoring the case, the accents and the abbreviations
   * @param {string} label the month name, like "Novembre", "nov." or "février"
   * @returns {number} the index from 0 to 11, -1 when it is not a month
   * @example utils.findMonthIndex('Nov.') // returns 10
   */
  findMonthIndex(label) {
    const clean = this.removeAccents(label.toLowerCase()).replace(/\.$/u, '')
    if (clean.length < 3) return -1
    const matches = this.monthNames.flatMap((name, index) => (this.removeAccents(name).startsWith(clean) ? [index] : []))
    return matches.length === 1 ? matches[0] : -1 // "jui" could be juin or juillet, better to fail than to pick the wrong month
  }
  /**
   * Pick a date with a calendar : open it, show the right month, click the right day
   * @param {{ calendar: { days: string, head: string, next: string, previous: string }, date: { day: number, month: number, year: number }, openSelector: string }} options the selector that opens the calendar, the selectors inside it (days buttons, month title, next and previous month buttons) and the date to pick
   * @returns {Promise<MessageResult>} the result
   * @example await utils.pickDate({ calendar: { days: '.day', head: '.title', next: '.next', previous: '.prev' }, date: { day: 31, month: 12, year: 2026 }, openSelector: '.open' })
   */
  pickDate({ calendar, date, openSelector }) {
    const target = date.year * 12 + date.month
    const showMonth = async () => {
      for (let attempt = 0; attempt < 36; attempt += 1) {
        // le titre est relu à chaque tour : le calendrier peut le recréer à chaque changement de mois
        // oxlint-disable-next-line no-await-in-loop
        const { error, value: head } = Result.unwrap(await this.getElement(calendar.head, HTMLElement))
        if (error !== undefined) return Result.error(error)
        const [label = '', year = ''] = head.textContent.trim().split(/\s+/u)
        const monthIndex = this.findMonthIndex(label)
        if (monthIndex === -1 || year === '' || Number.isNaN(Number(year))) return Result.error(`Mois du calendrier illisible : "${head.textContent.trim()}"`)
        const current = Number(year) * 12 + monthIndex + 1
        if (current === target) return Result.ok('')
        // oxlint-disable-next-line no-await-in-loop
        const { error: navError } = Result.unwrap(await this.clickElement(current > target ? calendar.previous : calendar.next))
        if (navError !== undefined) return Result.error(navError)
        // oxlint-disable-next-line no-await-in-loop
        await this.sleep(100)
      }
      return Result.error(`Impossible d'afficher le mois ${this.getMonthLabel(date)} dans le calendrier`)
    }
    const clickDay = async () => {
      const matches = this.findAll(calendar.days, document, true).filter(item => item.textContent?.trim() === String(date.day))
      const dayButton = date.day > 15 ? matches.at(-1) : matches[0] // les jours des mois voisins sont affichés avant le 1er et après le dernier jour
      if (dayButton === undefined) return Result.error(`Jour ${date.day} introuvable dans le calendrier`)
      await this.clickLikeHuman(dayButton)
      return this.pause(300)
    }
    return this.runSteps([() => this.clickElement(openSelector), showMonth, clickDay])
  }
  /**
   * Read the clipboard as a result, with a short readable french error instead of the long browser one
   * @returns {Promise<MessageResult>} the clipboard content or the reason why it can not be read
   * @example const { error, value: text } = utils.Result.unwrap(await utils.readClipboardSafe())
   */
  async readClipboardSafe() {
    try {
      return Result.ok(await this.readClipboard())
    } catch (error) {
      return Result.error(this.getClipboardErrorMessage(error))
    }
  }
  /**
   * Run an automation : show the fake cursor and the stop button, run the task, hide them, then tell the user how it went
   * @param {HTMLElement} from the element the fake cursor starts from
   * @param {() => Promise<MessageResult>} task the task to run, use runSteps inside to make it stoppable
   * @returns {Promise<MessageResult>} the result of the task
   * @example await utils.runAutomation(button, () => utils.runSteps([fillName, save]))
   */
  async runAutomation(from, task) {
    this.startAutomation(from)
    /** @type {MessageResult} */
    let result = Result.error('')
    try {
      result = await task()
    } finally {
      this.endAutomation()
    }
    if (Result.unwrap(result).error === this.automationStopMessage) this.showLog(this.automationStopMessage)
    else this.showResult(result)
    return result
  }
  /**
   * Adds a toast notification to the document body.
   * @param {'success'|'error'|'info'} type - The type of the toast notification.
   * @param {string} message - The message to be displayed in the toast notification.
   * @param {number} delay - The delay in milliseconds before the toast notification is removed.
   * @param {number} padding - The padding in pixels between the toast and the bottom of the window.
   * @example utils.#toastAdd('error', 'hello world', 4000, 20)
   */
  // oxlint-disable-next-line max-params
  #toastAdd(type, message, delay = 0, padding = 14) {
    const element = document.createElement('div')
    element.setAttribute('class', 'shu-toast')
    const last = document.querySelector('.shu-toast:nth-last-child(1 of .shu-toast)')?.getBoundingClientRect().top
    const bottom = last === undefined ? 0 : globalThis.innerHeight - last
    const { backgrounds, icon, iconStyle } = this.#toastStyle(type)
    element.style = `position: fixed; display: flex; align-items: center; gap: 9px; bottom: ${bottom + padding}px; right: ${padding}px; z-index: 99999; padding: 12px 20px 11px 14px; background: linear-gradient(45deg, ${backgrounds[0]}, 20%, ${backgrounds[1]}); color: white; border-radius: 5px; box-shadow: 0 3px 7px 0 rgba(0,0,0,.5); font-size: 18px; opacity: 0; transition: opacity 0.3s ease-in-out, transform 0.3s ease-in-out; transform: translateX(300px);`
    element.innerHTML = `<span style="${iconStyle}border-radius: 50%; color: ${backgrounds[1]}; background-color: #ffffff90; width: 20px; height: 20px; text-align: center; font-weight: bolder; font-size: 12px;">${icon}</span><span style="margin-top: -1px;">${message}</span>`
    this.#toastShow(element)
    if (delay > 0)
      setTimeout(() => {
        this.#toastHide(element)
      }, delay)
  }
  /**
   * Hides the toast element by applying a transform and removing it after a delay.
   * @param {HTMLElement} element - The toast element to hide.
   * @param {number} [delay] - The delay in milliseconds before removing the element.
   */
  #toastHide(element, delay = 200) {
    element.style.opacity = '0'
    element.style.transform = 'translateX(300px)'
    setTimeout(() => {
      element.remove()
    }, delay)
  }
  /**
   * Shows a toast element with a specified delay.
   * @param {HTMLElement} element - The toast element to be shown.
   * @param {number} [delay] - The delay in milliseconds before showing the toast.
   */
  #toastShow(element, delay = 100) {
    document.body.append(element)
    setTimeout(() => {
      element.style.opacity = '1'
      element.style.transform = 'translateX(0)'
    }, delay)
  }
  /**
   * Get the style for a toast notification.
   * @param {'success'|'error'|'info'} type - The type of the toast notification.
   * @returns {{backgrounds: string[], icon: string, iconStyle: string}} The style for the toast notification.
   */
  #toastStyle(type) {
    if (type === 'success')
      return {
        backgrounds: ['MediumSeaGreen', 'SeaGreen'],
        icon: '&check;',
        iconStyle: 'line-height: 21px; text-indent: 1px;',
      }
    if (type === 'error') return { backgrounds: ['FireBrick', 'Brown'], icon: 'x', iconStyle: 'line-height: 21.5px;' }
    return { backgrounds: ['DodgerBlue', 'RoyalBlue'], icon: 'i', iconStyle: 'line-height: 21px;' }
  }
  /**
   * Animate an element with animate.css
   * @param {HTMLElement} element the element to animate
   * @param {string} animation the name of the animation to use like 'bounce', 'fadeIn', 'zoomOut'
   * @param {boolean} canRemoveAfter if true, will remove the animation classes after the animation ends
   * @returns {Promise<void>} nothing
   */
  async animateCss(element, animation, canRemoveAfter = true) {
    const animationName = `animate__${animation}`
    element.classList.add('animate__animated', animationName)
    if (!canRemoveAfter) return
    const { promise, resolve } = Promise.withResolvers()
    /**
     * Handle the animation end event
     * @param {{ stopPropagation: () => void; }} event the event
     */
    function handleAnimationEnd(event) {
      event.stopPropagation()
      element.classList.remove('animate__animated', animationName)
      resolve('Animation ended')
    }
    element.addEventListener('animationend', handleAnimationEnd, { once: true })
    await promise
  }
  /**
   * Capitalizes the first letter of a string, does not change the rest /!\
   * @param {string} string - The input string like 'hello World'
   * @returns {string} The capitalized string like 'Hello World'
   */
  capitalize(string) {
    return string.charAt(0).toUpperCase() + string.slice(1)
  }
  /**
   * Copy data to the clipboard
   * @param {unknown} stuff the data to copy
   * @returns {Promise<void>} nothing
   * @example await utils.copyToClipboard('hello world') // copies 'hello world' to the clipboard
   */
  async copyToClipboard(stuff) {
    const text = typeof stuff === 'string' ? stuff : JSON.stringify(stuff)
    this.log(`copying to clipboard : ${this.ellipsis(text)}`)
    await navigator.clipboard.writeText(text)
  }
  /**
   * Debounce a function
   * @param {Function} callback the function to debounce
   * @param {number} waitFor the time to wait before calling the function
   * @returns {Function} the debounced function
   * @example const debounced = utils.debounce(() => { console.log('hello world') }, 1000)
   * @example const debounced = utils.debounce(myFunction, 500)
   */
  debounce(callback, waitFor) {
    /** @type {ReturnType<typeof setTimeout>} */
    // oxlint-disable-next-line init-declarations
    let timeout
    /** @type {((value: unknown) => void)[]} */
    let waiting = [] // the calls replaced by a newer one must settle too, else they stay pending forever
    return async (/** @type {any} */ ...parameters) => {
      // oxlint-disable-next-line promise/avoid-new
      await new Promise((resolve, reject) => {
        clearTimeout(timeout)
        waiting.push(resolve)
        timeout = setTimeout(() => {
          const resolvers = waiting
          waiting = []
          try {
            // oxlint-disable-next-line promise/prefer-await-to-callbacks
            const result = callback(...parameters)
            for (const done of resolvers) done(result)
          } catch (error) {
            // oxlint-disable-next-line prefer-promise-reject-errors
            reject(error)
            for (const done of resolvers) done(undefined)
          }
        }, waitFor)
      })
    }
  }
  /**
   * Console.log stuff with app id if debug is true
   * @param  {...any} stuff the stuff to log
   * @returns {void}
   * @example utils.debug('hello', 'world')
   */
  debug(...stuff) {
    if (!this.willDebug) return
    if (this.id.length > 0) stuff.unshift(`${this.id} :`)
    console.log(...stuff)
  }
  /**
   * Ellipsis a string to a given number of characters
   * @param {string} stringIn the string to ellipsis
   * @param {number} maxLength the number of characters to keep
   * @returns {string} the string shortened or not
   * @example utils.ellipsis('hello world', 5) // returns 'hello...'
   * @example utils.ellipsis('hello world', 11) // returns 'hello world'
   */
  ellipsis(stringIn = '', maxLength = 50) {
    const stringOut = stringIn.slice(0, maxLength)
    if (stringOut === stringIn) return stringIn
    return `${stringOut}...`
  }
  /**
   * Ellipsis a string to a given number of words
   * @param {string} stringIn the string to ellipsis
   * @param {number} maxWords the number of words to keep
   * @returns {string} the string shortened or not
   * @example utils.ellipsisWords('hello world', 1) // returns 'hello...'
   * @example utils.ellipsisWords('hello world', 2) // returns 'hello world'
   */
  ellipsisWords(stringIn = '', maxWords = 5) {
    const stringOut = stringIn.split(' ').splice(0, maxWords).join(' ')
    if (stringOut === stringIn) return stringIn
    return `${stringOut}...`
  }
  /**
   * Console.error stuff with app id
   * @param  {...any} stuff the stuff to log
   * @returns {void}
   * @example utils.error('hello', 'world')
   */
  error(...stuff) {
    if (this.id.length > 0) stuff.unshift(`${this.id} :`)
    console.error(...stuff)
  }
  /**
   * Fill an input at once, useful where fillLikeHuman fails, like number inputs : The specified value "25," cannot be parsed
   * @param {HTMLInputElement|HTMLTextAreaElement} input the input to fill
   * @param {string|number} value the value to fill
   * @param {number} delay the time to wait in ms between each step
   * @returns {Promise<void>} nothing
   * @example await utils.fillInput(input, 22.47)
   */
  async fillInput(input, value, delay = 100) {
    input.focus()
    input.value = value.toString()
    await this.sleep(delay)
    input.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }))
    await this.sleep(delay)
    input.blur()
  }
  /**
   * Fill an input like a human would do
   * @param {HTMLInputElement | HTMLTextAreaElement} input the input to fill
   * @param {string} value the value to fill
   * @returns {Promise<void>} nothing
   * @example await utils.fillLikeHuman(input, 'hello world')
   */
  async fillLikeHuman(input, value) {
    this.debug('fillLikeHuman', input, value)
    input.focus()
    for (const char of value) {
      input.value += char
      // oxlint-disable-next-line no-await-in-loop
      await this.sleep(this.getRandomNumber(40, 80))
    }
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    input.dispatchEvent(new Event('blur', { bubbles: true }))
    input.blur()
  }
  /**
   * Find all elements in the DOM
   * @param {string} selector the css selector to find
   * @param {HTMLElement|Document} scope the scope/context to search in
   * @param {boolean} canFail if true, will not log a warning if not found
   * @returns {HTMLElement[]} the elements found
   * @example utils.findAll('div') // returns all div found
   * @example utils.findAll('.not-exits') // returns an empty array
   */
  findAll(selector, scope = document, canFail = false) {
    if (!selector || selector.length === 1) this.error('incorrect selector : ', selector)
    const items = Array.prototype.slice.call(scope.querySelectorAll(selector))
    if (items.length > 0 && this.willDebug) this.log('found', items.length, `elements matching "${selector}"`)
    else if (items.length === 0 && !canFail) this.warn(`found no elements for selector "${selector}"`)
    return items
  }
  /**
   * Find the first element in the DOM
   * @param {string} selector the css selector to find
   * @param {HTMLElement|Document} scope the context to search in
   * @param {boolean} canFail if true, will not log a warning if not found
   * @returns {HTMLElement|undefined} the element found or undefined
   * @example utils.findOne('div') // returns the first div found
   */
  findOne(selector, scope = document, canFail = false) {
    return this.findAll(selector, scope, canFail)[0]
  }
  /**
   * Get an element of the expected type, as a result
   * @template {typeof HTMLElement} T the expected element class, e.g. HTMLButtonElement
   * @param {string} selector the css selector to find
   * @param {T} type the expected element type, like HTMLInputElement
   * @param {boolean} willWait if true, will wait for the element to appear
   * @returns {Promise<{ ok: true, value: InstanceType<T> } | { ok: false, error: string }>} the element found or an error
   * @example const { error, value: input } = utils.Result.unwrap(await utils.getElement('#name', HTMLInputElement))
   */
  async getElement(selector, type, willWait = true) {
    const element = willWait ? await this.waitToDetect(selector) : this.findOne(selector, document, true)
    if (element === undefined) return Result.error(`no element found for selector "${selector}"`)
    if (!(element instanceof type)) return Result.error(`element found for selector "${selector}" is not a ${type.name}`)
    return Result.ok(/** @type {InstanceType<T>} */ (element))
  }
  /**
   * Get a random number between min and max
   * @param {number} min the minimum number
   * @param {number} max the maximum number
   * @returns {number} the random number
   * @example utils.getRandomNumber(0, 100) // returns a number between 0 and 100
   */
  getRandomNumber(min = 0, max = 100) {
    return Math.floor(Math.random() * (max - min + 1) + min)
  }
  /**
   * Console.groupCollapsed stuff with app id
   * @param {...any} stuff the stuff to log
   * @returns {void} nothing
   * @example utils.groupCollapsed('hello world')
   */
  groupCollapsed(...stuff) {
    if (this.id.length > 0) stuff.unshift(`${this.id} :`)
    console.groupCollapsed(...stuff)
  }
  /**
   * Console.groupEnd stuff with app id
   * @returns {void} nothing
   * @example utils.groupEnd()
   */
  groupEnd() {
    console.groupEnd()
  }
  /**
   * Hide an element for a reason
   * @param {HTMLElement} element the element to hide
   * @param {string} reason the reason why the element is hidden
   * @returns {void}
   */
  hideElement(element, reason) {
    if (this.willDebug) {
      element.style.backgroundColor = 'red !important'
      element.style.color = 'white !important'
      element.style.boxShadow = '0 0 10px red'
      element.style.filter = 'blur(1px)'
    }
    element.style.display = this.willDebug ? element.style.display : 'none'
    element.style.visibility = this.willDebug ? 'visible' : 'hidden'
    element.style.opacity = this.willDebug ? '1' : '0'
    element.dataset.hiddenCause = reason
  }
  /**
   * Hide elements for a reason
   * @param {object} selectors the selectors to hide, like { sidebar: 'main > div > div + div', ads: '.ad, .ads' }
   * @param {string} reason the reason why the elements are hidden
   * @returns {void}
   */
  hideElements(selectors, reason) {
    let nb = 0
    for (const selector of Object.values(selectors))
      for (const node of this.findAll(`${selector}:not([data-hidden-cause])`, document, true)) {
        this.hideElement(node, reason)
        nb += 1
      }
    if (nb > 0) this.debug(`hideElements has hidden ${nb} elements`)
  }
  /**
   * Inject styles in the DOM
   * @param {string} string the string to inject, can be a url or a css string
   * @returns {void}
   */
  injectStyles(string = '') {
    if (string.length === 0) {
      this.log('cannot inject empty style stuff')
      return
    }
    if (string.includes('://') && !string.includes('\n') && string.includes('.css')) {
      document.querySelector('head')?.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${string}" />`)
      return
    }
    document.body.insertAdjacentHTML('beforeend', `<style>${string}</style>`)
  }
  /**
   * Load one or more TypeScript util files and attach their exports to this instance
   * @param {string|string[]} files File name(s) to load, e.g. 'array-pick-one.ts' or ['array-pick-one.ts', 'sleep.ts']
   * @returns {Promise<Shuutils>} this instance
   */
  async loadTs(files) {
    // @ts-expect-error Babel is a global variable injected by the @require in the userscript metadata
    if (!globalThis.Babel) {
      this.error('Babel is not loaded, cannot load utils')
      return this
    }
    const baseUrl = 'https://cdn.jsdelivr.net/gh/Shuunen/shuutils@master/src/'
    const fileList = Array.isArray(files) ? files : [files]
    for (const file of fileList)
      try {
        // oxlint-disable-next-line no-await-in-loop -- sequential on purpose, files are loaded one after the other so exports are attached in the given order
        const response = await fetch(baseUrl + file)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        // oxlint-disable-next-line no-await-in-loop -- sequential on purpose, see above
        const tsCode = await response.text()
        // @ts-expect-error Babel is a global variable injected by the @require in the userscript metadata
        const jsCode = globalThis.Babel.transform(tsCode, {
          filename: file,
          presets: ['typescript'],
        }).code
        const blob = new Blob([jsCode], { type: 'application/javascript' })
        const url = URL.createObjectURL(blob)
        // oxlint-disable-next-line no-await-in-loop -- sequential on purpose, files are loaded one after the other so exports are attached in the given order
        const module = await import(url)
        URL.revokeObjectURL(url)
        // Attach all exports to this instance
        Object.assign(this, module)
        this.log(`Loaded : ${file}`)
      } catch (error) {
        this.error(`Failed to load ${file}`, error)
      }
    return this
  }
  /**
   * Console.log stuff with app id
   * @param  {...any} stuff the stuff to log
   * @returns {void}
   */
  log(...stuff) {
    if (this.id.length > 0) stuff.unshift(`${this.id} :`)
    console.log(...stuff)
  }
  /**
   * Call a function each time the url of the page changes, handy for the single page applications
   * @param {Function} callback the callback to call when location.href changes
   * @param {string} last the last location.href, don't use it
   * @param {number} wait the time to wait between each try
   * @returns {Promise<void>} nothing
   * @example utils.onUrlChange((url) => { console.log('new url :', url) })
   */
  async onUrlChange(
    callback = () => {
      this.log('empty callback')
    },
    last = '',
    wait = 1000,
  ) {
    await this.sleep(wait)
    const current = document.location.href
    // oxlint-disable-next-line promise/prefer-await-to-callbacks
    if (current !== last) callback(current)
    void this.onUrlChange(callback, current, wait)
  }
  /**
   * Watch the page for added elements, ignoring the toasts added by this lib
   * @param {(element: HTMLElement) => void} callback the callback to call with the first element added
   * @returns {MutationObserver} the observer, call disconnect() on it to stop watching
   * @example utils.onPageMutation(element => { utils.log('element added', element) })
   */
  // oxlint-disable-next-line promise/prefer-await-to-callbacks
  onPageMutation(callback) {
    const observer = new MutationObserver(mutations => {
      const element = mutations.flatMap(mutation => [...mutation.addedNodes]).find(node => node instanceof HTMLElement && !node.className.includes('shu-toast') && node.dataset.shuAutomation === undefined)
      if (!(element instanceof HTMLElement)) return
      // oxlint-disable-next-line promise/prefer-await-to-callbacks
      callback(element)
    })
    observer.observe(document.body, { childList: true, subtree: true })
    return observer
  }
  /**
   * Parse a price from a string
   * @param {string} input the string to parse, like "12,34 €" or "$12.34"
   * @returns {{amount: number, currency: string, normalizedInput: string}} the parsed price, like { amount: 12.34, currency: '€' } or { amount: -12.34, currency: '$' }
   */
  parsePrice(input) {
    // Normalize all space-like characters to regular space
    const normalizedInput = input.replaceAll(/[\s\u00A0\u2000-\u200B\u202F\u205F\u3000]+/gu, ' ').trim()
    const parsePriceRegex = /^(?<sign>-)?\+?(?<currencyStart>[$€])? ?(?:(?<integers>[\d .,]+)(?<decimals>[.,]\d{2})|(?<integersOnly>[\d .,]+)) ?(?<currencyEnd>[$€])?$/u
    const { currencyEnd, currencyStart, decimals, integers, integersOnly, sign = '' } = parsePriceRegex.exec(normalizedInput)?.groups ?? {}
    const integer = (integers ?? integersOnly ?? '').replaceAll(/\D/gu, '')
    const fraction = decimals ? decimals.slice(1) : '00'
    const currency = currencyStart ?? currencyEnd ?? ''
    const amount = Number(`${sign + integer}.${fraction}`)
    return { amount, currency, normalizedInput }
  }
  /**
   * Pick a random element from an array
   * @param {unknown[]} array the array to pick from
   * @returns {unknown} the random element
   * @example utils.pickRandom([1, 2, 3, 4, 5]) // returns 3
   * @example utils.pickRandom(['hello', 'world']) // returns 'world'
   */
  pickRandom(array) {
    return array[Math.floor(Math.random() * array.length)]
  }
  /**
   * Get a ranged score
   * @param {{ isHigherBetter: boolean, valueMin: number, valueMax: number, scoreMin: number, scoreMax: number }} rules the rules to apply
   * @param {number} value the value to score
   * @returns {number} the ranged score
   */
  rangedScore({ isHigherBetter, scoreMax, scoreMin, valueMax, valueMin }, value) {
    const lineA = (scoreMin - scoreMax) / (valueMin - valueMax)
    const lineB = scoreMax - valueMax * lineA
    const score = value * lineA + lineB
    if (score < scoreMin) return isHigherBetter ? scoreMin : scoreMax
    if (score > scoreMax) return isHigherBetter ? scoreMax : scoreMin
    const nbDecimals = scoreMax - scoreMin > 10 ? 0 : 2
    const finalScore = isHigherBetter ? score : scoreMax - score
    return this.round(finalScore, nbDecimals)
  }
  /**
   * Make a string more readable for humans
   * @param {string} string the string to sanitize
   * @returns {string} the sanitized string
   * @example utils.readableString('hello_world') // returns 'hello world'
   */
  readableString(string) {
    return string
      .trim()
      .replaceAll(/['’_.-]/gu, ' ')
      .normalize('NFD')
      .replaceAll(/[^\d\sa-z]/giu, '')
      .replaceAll(/\s{2,}/gu, ' ') // from shuutils sanitize
      .replaceAll(/<.+?>/gu, ' ') // remove content in tags
      .replaceAll(/\W/gu, ' ') // remove non words
      .replaceAll(/\s+/gu, ' ') // replace spaces with single space
      .trim() // final trim
  }
  /**
   * Read clipboard content
   * @returns {Promise<string>} the clipboard content
   * @example const text = await utils.readClipboard()
   */
  async readClipboard() {
    this.log('reading clipboard...')
    const text = await navigator.clipboard.readText()
    this.log(`got this text from clipboard : ${this.ellipsis(text)}`)
    return text
  }
  /**
   * Remove accents from a string
   * @param {string} string the string to remove accents from
   * @returns {string} the string without accents
   * @example utils.removeAccents('éàù') // returns 'eau'
   */
  removeAccents(string) {
    return string.normalize('NFD').replaceAll(/[\u0300-\u036F]/gu, '')
  }
  /**
   * Round a number to a given number of decimals
   * @param {number} number the number to round
   * @param {number} nbDecimals the number of decimals to keep
   * @returns {number} the rounded number
   * @example utils.round(1.2345, 2) // returns 1.23
   */
  round(number, nbDecimals = 2) {
    return Math.round(number * 10 ** nbDecimals) / 10 ** nbDecimals
  }
  /**
   * Run steps one after the other : each step receives the value of the previous one, the run stops at the first error
   * It also stops, with the stop message, as soon as the user asked to stop the running automation
   * @param {((value: any) => StepResult | Promise<StepResult>)[]} steps the steps to run
   * @returns {Promise<StepResult>} the first error encountered or the result of the last step
   * @example const result = await utils.runSteps([() => setName('bob'), () => setAge(42)])
   * @example const result = await utils.runSteps([() => utils.readClipboardSafe(), text => parse(text)])
   */
  async runSteps(steps) {
    /** @type {StepResult} */
    let result = Result.ok('')
    let value = ''
    for (const step of steps) {
      if (this.#automation.isStopped) return Result.error(this.automationStopMessage)
      // oxlint-disable-next-line no-await-in-loop
      result = await step(value)
      if (!result.ok) return result
      value = result.value
    }
    if (this.#automation.isStopped) return Result.error(this.automationStopMessage)
    return result
  }
  /**
   * Display an error both in the console and as a toast
   * @param {string} message the message to display
   * @returns {void}
   */
  showError(message) {
    this.toastError(message)
    this.error(message)
  }
  /**
   * Display a log both in the console and as a toast
   * @param {string} message the message to display
   * @returns {void}
   */
  showLog(message) {
    this.toastSuccess(message)
    this.log(message)
  }
  /**
   * Display a result : errors are shown, successes are shown only if they carry a message
   * @param {MessageResult} result the result to display
   * @returns {void}
   * @example utils.showResult(await addExpenses())
   */
  showResult(result) {
    const { error, value } = Result.unwrap(result)
    if (error !== undefined) this.showError(error)
    else if (value !== '') this.showLog(value)
  }
  /**
   * Display a success both in the console and as a toast
   * @param {string} message the message to display
   * @returns {void}
   */
  showSuccess(message) {
    this.toastSuccess(message)
    this.log(message)
  }
  /**
   * Sleep for a given time
   * @param {number} ms the time to sleep in ms
   * @returns {Promise<void>} nothing
   * @example await utils.sleep(1000) // sleep for 1 second
   */
  async sleep(ms) {
    // oxlint-disable-next-line promise/avoid-new
    await new Promise(resolve => {
      setTimeout(resolve, ms)
    })
  }
  /**
   * Throttle a function
   * @param {Function} callback the function to throttle
   * @param {number} timeout the time to wait before calling the function again
   * @returns {Function} the throttled function
   * @example const throttled = utils.throttle(() => { console.log('hello world') }, 1000)
   * @example const throttled = utils.throttle(myFunction, 500)
   */
  throttle(callback, timeout) {
    let isReady = true
    return (/** @type {any} */ ...parameters) => {
      if (!isReady) return
      isReady = false
      // oxlint-disable-next-line promise/prefer-await-to-callbacks
      callback(...parameters)
      setTimeout(() => {
        isReady = true
      }, timeout)
    }
  }
  /**
   * Displays an error toast message.
   * @param {string} message - The error message to display.
   * @param {number} [delay] - The delay in milliseconds before the toast disappears. Default is 4000ms.
   * @example utils.toastError('hello world')
   */
  toastError(message, delay = 4000) {
    this.#toastAdd('error', message, delay)
  }
  /**
   * Displays an info toast message.
   * @param {string} message - The info message to display.
   * @param {number} [delay] - The delay in milliseconds before the toast disappears. Default is 3000ms.
   * @example utils.toastInfo('hello world')
   */
  toastInfo(message, delay = 2000) {
    this.#toastAdd('info', message, delay)
  }
  /**
   * Displays a success toast message.
   * @param {string} message - The success message to display.
   * @param {number} [delay] - The delay in milliseconds before the toast disappears. Default is 2000ms.
   * @example utils.toastSuccess('hello world')
   */
  toastSuccess(message, delay = 2000) {
    this.#toastAdd('success', message, delay)
  }
  /**
   * Enable tailwindcss intellisense and return an array of classes
   * @param {string} classes the classes to split, e.g. 'h-56 w-96 rounded-md'
   * @returns {string[]} the array of classes, e.g. ['h-56', 'w-96', 'rounded-md']
   */
  tw(classes) {
    return classes.split(' ')
  }
  /**
   * WaitToDetect will wait for an element to be detected in the DOM and return it
   * @param {string} selector the css selector to detect
   * @param {number} wait in ms, the time to wait between each try, defaults to 500ms
   * @param {number} nbTries the number of tries already done, dont use it
   * @returns {Promise<HTMLElement|undefined>} the element found or undefined
   */
  async waitToDetect(selector, wait = 500, nbTries = 0) {
    await this.sleep(wait)
    const element = this.findOne(selector)
    if (element) return element
    if (nbTries > 5) {
      this.log(`stop searching after 5 fails to detect : "${selector}"`)
      return undefined
    }
    return this.waitToDetect(selector, wait, nbTries + 1)
  }
  /**
   * Console.warn stuff with app id
   * @param  {...any} stuff the stuff to log
   * @returns {void}
   */
  warn(...stuff) {
    if (this.id.length > 0) stuff.unshift(`${this.id} :`)
    console.warn(...stuff)
  }
}

if (globalThis.window === undefined)
  module.exports = {
    Result,
    Shuutils,
  }

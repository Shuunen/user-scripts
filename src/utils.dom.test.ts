// @vitest-environment happy-dom

import './utils.js'

/**
 * Load a fresh utils.js with window hidden, because the module only exports when there is no window
 * @returns the module exports and fresh instances
 */
async function setup() {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  document.head.innerHTML = ''
  vi.resetModules()
  vi.stubGlobal('window', undefined)
  const { Result, Shuutils: Utils } = await import('./utils.js')
  vi.unstubAllGlobals()
  return { Result, Utils, debugUtils: new Utils('', true), utils: new Utils('test', false) }
}

describe('utils module', () => {
  it('does not export anything when a window exists', async () => {
    await setup()
    vi.resetModules()
    const loaded = (await import('./utils.js')) as Record<string, unknown>
    expect(loaded.Shuutils).toBeUndefined()
  })

  it('uses default constructor values', async () => {
    const { Utils } = await setup()
    const defaults = new Utils()
    expect(defaults.id).toBe('shu-app')
    expect(defaults.willDebug).toBe(false)
  })
})

describe('utils Result', () => {
  it('ok and error', async () => {
    const { Result } = await setup()
    expect(Result.ok(42)).toStrictEqual({ ok: true, value: 42 })
    expect(Result.error('oh no')).toStrictEqual({ error: 'oh no', ok: false })
  })

  it('trySafe with a function', async () => {
    const { Result } = await setup()
    expect(Result.trySafe(() => 1)).toStrictEqual({ ok: true, value: 1 })
    expect(
      Result.trySafe(() => {
        throw new Error('boom')
      }).ok,
    ).toBe(false)
  })

  it('trySafe with a promise', async () => {
    const { Result } = await setup()
    await expect(Result.trySafe(Promise.resolve(2))).resolves.toStrictEqual({ ok: true, value: 2 })
    const rejected = Promise.reject(new Error('nope'))
    await expect(Result.trySafe(rejected)).resolves.toMatchObject({ ok: false })
  })

  it('unwrap', async () => {
    const { Result } = await setup()
    expect(Result.unwrap(Result.ok('a'))).toStrictEqual({ error: undefined, value: 'a' })
    expect(Result.unwrap(Result.error('b'))).toStrictEqual({ error: 'b', value: undefined })
  })
})

describe('utils logging', () => {
  it('debug logs only when debugging, with or without id', async () => {
    const { Utils, debugUtils, utils } = await setup()
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    utils.debug('hidden')
    expect(log).not.toHaveBeenCalledWith('test :', 'hidden')
    new Utils('abc', true).debug('shown')
    expect(log).toHaveBeenCalledWith('abc :', 'shown')
    debugUtils.debug('no id')
    expect(log).toHaveBeenCalledWith('no id')
  })

  it('log, error, warn, groupCollapsed, groupEnd with and without id', async () => {
    const { debugUtils, utils } = await setup()
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    const error = vi.spyOn(console, 'error').mockReturnValue(undefined)
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined)
    const group = vi.spyOn(console, 'groupCollapsed').mockReturnValue(undefined)
    const groupEnd = vi.spyOn(console, 'groupEnd').mockReturnValue(undefined)
    utils.log('a')
    debugUtils.log('b')
    utils.error('c')
    debugUtils.error('d')
    utils.warn('e')
    debugUtils.warn('f')
    utils.groupCollapsed('g')
    debugUtils.groupCollapsed('h')
    utils.groupEnd()
    expect(log).toHaveBeenCalledWith('test :', 'a')
    expect(log).toHaveBeenCalledWith('b')
    expect(error).toHaveBeenCalledWith('test :', 'c')
    expect(error).toHaveBeenCalledWith('d')
    expect(warn).toHaveBeenCalledWith('test :', 'e')
    expect(warn).toHaveBeenCalledWith('f')
    expect(group).toHaveBeenCalledWith('test :', 'g')
    expect(group).toHaveBeenCalledWith('h')
    expect(groupEnd).toHaveBeenCalledOnce()
  })

  it('showError, showLog, showSuccess', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    const error = vi.spyOn(console, 'error').mockReturnValue(undefined)
    utils.showError('bad')
    utils.showLog('fine')
    utils.showSuccess('yay')
    expect(error).toHaveBeenCalledWith('test :', 'bad')
    expect(log).toHaveBeenCalledWith('test :', 'fine')
    expect(log).toHaveBeenCalledWith('test :', 'yay')
    expect(document.querySelectorAll('.shu-toast')).toHaveLength(3)
  })

  it('showResult', async () => {
    const { Result, utils } = await setup()
    vi.useFakeTimers()
    const showError = vi.spyOn(utils, 'showError').mockReturnValue(undefined)
    const showLog = vi.spyOn(utils, 'showLog').mockReturnValue(undefined)
    utils.showResult(Result.error('bad'))
    utils.showResult(Result.ok('good'))
    utils.showResult(Result.ok(''))
    expect(showError).toHaveBeenCalledExactlyOnceWith('bad')
    expect(showLog).toHaveBeenCalledExactlyOnceWith('good')
  })
})

describe('utils toasts', () => {
  it('adds, shows and hides toasts of each type', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    utils.toastError('e')
    utils.toastInfo('i')
    utils.toastSuccess('s')
    expect(document.querySelectorAll('.shu-toast')).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(150)
    const first = document.querySelector<HTMLElement>('.shu-toast')
    expect(first?.style.opacity).toBe('1')
    await vi.advanceTimersByTimeAsync(5000)
    expect(document.querySelectorAll('.shu-toast')).toHaveLength(0)
  })

  it('keeps a toast without delay', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    utils.toastInfo('stay', 0)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(document.querySelectorAll('.shu-toast')).toHaveLength(1)
  })
})

describe('utils strings and numbers', () => {
  it('capitalize', async () => {
    const { utils } = await setup()
    expect(utils.capitalize('hello World')).toBe('Hello World')
  })

  it('ellipsis', async () => {
    const { utils } = await setup()
    expect(utils.ellipsis('hello world', 5)).toBe('hello...')
    expect(utils.ellipsis('hello world', 11)).toBe('hello world')
    expect(utils.ellipsis()).toBe('')
  })

  it('ellipsisWords', async () => {
    const { utils } = await setup()
    expect(utils.ellipsisWords('hello world', 1)).toBe('hello...')
    expect(utils.ellipsisWords('hello world', 2)).toBe('hello world')
    expect(utils.ellipsisWords()).toBe('')
  })

  it('getRandomNumber', async () => {
    const { utils } = await setup()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    expect(utils.getRandomNumber()).toBe(0)
    expect(utils.getRandomNumber(5, 10)).toBe(5)
  })

  it('pickRandom', async () => {
    const { utils } = await setup()
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    expect(utils.pickRandom([1, 2, 3])).toBe(3)
  })

  it('readableString', async () => {
    const { utils } = await setup()
    expect(utils.readableString('  Hello_world-Élan <b>bold</b> ok.  ')).toBe('Hello world Elan bboldb ok')
  })

  it('removeAccents', async () => {
    const { utils } = await setup()
    expect(utils.removeAccents('éàù')).toBe('eau')
  })

  it('round', async () => {
    const { utils } = await setup()
    expect(utils.round(1.2345)).toBe(1.23)
    expect(utils.round(1.2345, 0)).toBe(1)
  })

  it('tw', async () => {
    const { utils } = await setup()
    expect(utils.tw('h-56 w-96')).toStrictEqual(['h-56', 'w-96'])
  })

  it('parsePrice with sign, plus, currency position and garbage', async () => {
    const { utils } = await setup()
    expect(utils.parsePrice('-€12,34')).toMatchObject({ amount: -12.34, currency: '€' })
    expect(utils.parsePrice('+$12.34')).toMatchObject({ amount: 12.34, currency: '$' })
    expect(utils.parsePrice('12 345,67 €')).toMatchObject({ amount: 12_345.67, currency: '€' })
    expect(utils.parsePrice('42')).toMatchObject({ amount: 42, currency: '' })
    expect(utils.parsePrice('abc')).toMatchObject({ amount: 0, currency: '' })
  })

  it('rangedScore', async () => {
    const { utils } = await setup()
    const small = { isHigherBetter: true, scoreMax: 10, scoreMin: 0, valueMax: 100, valueMin: 0 }
    const big = { ...small, scoreMax: 100 }
    const lower = { ...small, isHigherBetter: false }
    expect(utils.rangedScore(small, 55)).toBe(5.5)
    expect(utils.rangedScore(lower, 55)).toBe(4.5)
    expect(utils.rangedScore(big, 55.5)).toBe(56)
    expect(utils.rangedScore(small, -10)).toBe(0)
    expect(utils.rangedScore(lower, -10)).toBe(10)
    expect(utils.rangedScore(small, 200)).toBe(10)
    expect(utils.rangedScore(lower, 200)).toBe(0)
  })
})

describe('utils async helpers', () => {
  it('sleep', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const promise = utils.sleep(1000)
    await vi.advanceTimersByTimeAsync(1000)
    await expect(promise).resolves.toBeUndefined()
  })

  it('debounce rejects when the callback throws and still settles the replaced calls', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const debounced = utils.debounce(() => {
      throw new Error('boom')
    }, 100) as () => Promise<void>
    const first = debounced()
    const second = debounced()
    const outcome = (async () => {
      try {
        await second
        return undefined
      } catch (error) {
        return error
      }
    })()
    await vi.advanceTimersByTimeAsync(100)
    await expect(outcome).resolves.toStrictEqual(new Error('boom'))
    await expect(first).resolves.toBeUndefined()
  })

  it('debounce', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const callback = vi.fn<(...parameters: unknown[]) => void>()
    const debounced = utils.debounce(callback, 100) as (...parameters: unknown[]) => Promise<void>
    void debounced(1)
    const second = debounced(2)
    await vi.advanceTimersByTimeAsync(100)
    await second
    expect(callback).toHaveBeenCalledExactlyOnceWith(2)
  })

  it('throttle', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const callback = vi.fn<(...parameters: unknown[]) => void>()
    const throttled = utils.throttle(callback, 100) as (...parameters: unknown[]) => void
    throttled(1)
    throttled(2)
    await vi.advanceTimersByTimeAsync(100)
    throttled(3)
    expect(callback.mock.calls).toStrictEqual([[1], [3]])
  })

  it('runSteps stops at the first error', async () => {
    const { Result, utils } = await setup()
    const after = vi.fn<() => { ok: true; value: string }>(() => Result.ok(''))
    await expect(utils.runSteps([() => Result.ok(''), () => Result.ok('')])).resolves.toStrictEqual({ ok: true, value: '' })
    await expect(utils.runSteps([() => Result.error('stop'), after])).resolves.toStrictEqual({ error: 'stop', ok: false })
    expect(after).not.toHaveBeenCalled()
  })

  it('runSteps gives the value of each step to the next one and returns the last result', async () => {
    const { Result, utils } = await setup()
    const result = await utils.runSteps([() => Result.ok('a'), (value: string) => Promise.resolve(Result.ok(`${value}b`)), (value: string) => Result.ok(`${value}c`)])
    expect(result).toStrictEqual({ ok: true, value: 'abc' })
    await expect(utils.runSteps([])).resolves.toStrictEqual({ ok: true, value: '' })
  })

  it('runSteps skips the next steps once the user stopped the automation', async () => {
    const { Result, utils } = await setup()
    stubBrowser()
    utils.startAutomation(addButton('start'))
    const third = vi.fn<() => { ok: true; value: string }>(() => Result.ok(''))
    const result = await utils.runSteps([
      () => Result.ok(''),
      () => {
        utils.stopAutomation()
        return Result.ok('')
      },
      third,
    ])
    expect(result).toStrictEqual({ error: utils.automationStopMessage, ok: false })
    expect(third).not.toHaveBeenCalled()
    utils.endAutomation()
    await expect(utils.runSteps([() => Result.ok('free')])).resolves.toStrictEqual({ ok: true, value: 'free' })
  })

  it('runSteps reports the stop even when it happens during the last step', async () => {
    const { Result, utils } = await setup()
    stubBrowser()
    utils.startAutomation(addButton('start'))
    const result = await utils.runSteps([
      () => {
        utils.stopAutomation()
        return Result.ok('')
      },
    ])
    expect(result).toStrictEqual({ error: utils.automationStopMessage, ok: false })
    utils.endAutomation()
  })

  it('findMonthIndex ignores the case, the accents and the abbreviations', async () => {
    const { utils } = await setup()
    expect(utils.findMonthIndex('Novembre')).toBe(10)
    expect(utils.findMonthIndex('nov.')).toBe(10)
    expect(utils.findMonthIndex('Févr.')).toBe(1)
    expect(utils.findMonthIndex('juil.')).toBe(6)
    expect(utils.findMonthIndex('juin')).toBe(5)
    expect(utils.findMonthIndex('jui')).toBe(-1)
    expect(utils.findMonthIndex('xx')).toBe(-1)
    expect(utils.findMonthIndex('foo')).toBe(-1)
  })

  it('onUrlChange calls back on change then keeps watching', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    const callback = vi.fn<(...parameters: unknown[]) => void>()
    void utils.onUrlChange(callback, '', 10)
    await vi.advanceTimersByTimeAsync(10)
    expect(callback).toHaveBeenCalledExactlyOnceWith(document.location.href)
    await vi.advanceTimersByTimeAsync(10)
    expect(callback).toHaveBeenCalledOnce()
    void utils.onUrlChange(undefined, '', 10)
    await vi.advanceTimersByTimeAsync(10)
    expect(log).toHaveBeenCalledWith('test :', 'empty callback')
  })

  it('clipboard', async () => {
    const { utils } = await setup()
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)
    const readText = vi.fn<() => Promise<string>>().mockResolvedValue('from clipboard')
    vi.spyOn(console, 'log').mockReturnValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { readText, writeText } })
    await utils.copyToClipboard('text')
    await utils.copyToClipboard({ answer: 1 })
    expect(writeText.mock.calls).toStrictEqual([['text'], ['{"answer":1}']])
    await expect(utils.readClipboard()).resolves.toBe('from clipboard')
  })
})

describe('utils loadTs', () => {
  it('refuses to load without Babel', async () => {
    const { utils } = await setup()
    const error = vi.spyOn(console, 'error').mockReturnValue(undefined)
    await expect(utils.loadTs('a.ts')).resolves.toBe(utils)
    expect(error).toHaveBeenCalledWith('test :', 'Babel is not loaded, cannot load utils')
  })

  it('loads files, handles http errors and import errors', async () => {
    const { Utils } = await setup()
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    const error = vi.spyOn(console, 'error').mockReturnValue(undefined)
    const target = new Utils('loader', false)
    const fetchMock = vi.fn<(url: string) => Promise<unknown>>(url => {
      if (url.endsWith('missing.ts')) return Promise.resolve({ ok: false, status: 404 })
      return Promise.resolve({ ok: true, text: () => Promise.resolve('export const answer = 42') })
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('Babel', { transform: (code: string) => ({ code }) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('data:text/javascript,export const answer = 42')
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined)
    await target.loadTs(['good.ts', 'missing.ts'])
    expect((target as unknown as Record<string, unknown>).answer).toBe(42)
    expect(log).toHaveBeenCalledWith('loader :', 'Loaded : good.ts')
    expect(error).toHaveBeenCalledWith('loader :', 'Failed to load missing.ts', expect.any(Error))
    await target.loadTs('single.ts')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
})

describe('utils dom', () => {
  it('animateCss with and without cleanup', async () => {
    const { utils } = await setup()
    const element = document.createElement('div')
    await utils.animateCss(element, 'bounce', false)
    expect(element.classList.contains('animate__bounce')).toBe(true)
    const promise = utils.animateCss(element, 'bounce')
    element.dispatchEvent(new Event('animationend'))
    await promise
    expect(element.classList.contains('animate__bounce')).toBe(false)
  })

  it('fillInput', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const input = document.createElement('input')
    const onInput = vi.fn<() => void>()
    input.addEventListener('input', onInput)
    const promise = utils.fillInput(input, 22.47)
    await vi.advanceTimersByTimeAsync(300)
    await promise
    expect(input.value).toBe('22.47')
    expect(onInput).toHaveBeenCalledOnce()
  })

  it('fillLikeHuman', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'sleep').mockResolvedValue(undefined)
    const input = document.createElement('input')
    const onChange = vi.fn<() => void>()
    input.addEventListener('change', onChange)
    await utils.fillLikeHuman(input, 'abc')
    expect(input.value).toBe('abc')
    expect(onChange).toHaveBeenCalledOnce()
  })

  it('findAll, findOne', async () => {
    const { debugUtils, utils } = await setup()
    const warn = vi.spyOn(utils, 'warn').mockReturnValue(undefined)
    const error = vi.spyOn(utils, 'error').mockReturnValue(undefined)
    const log = vi.spyOn(debugUtils, 'log').mockReturnValue(undefined)
    document.body.innerHTML = '<p class="a">1</p><p class="a">2</p>'
    expect(utils.findAll('.a')).toHaveLength(2)
    expect(warn).not.toHaveBeenCalled()
    expect(utils.findAll('.none')).toHaveLength(0)
    expect(warn).toHaveBeenCalledOnce()
    expect(utils.findAll('.none', document, true)).toHaveLength(0)
    expect(warn).toHaveBeenCalledOnce()
    expect(debugUtils.findAll('.a')).toHaveLength(2)
    expect(log).toHaveBeenCalledOnce()
    expect(utils.findOne('.a')?.textContent).toBe('1')
    utils.findAll('p.a', document, true)
    expect(error).not.toHaveBeenCalled()
    expect(() => utils.findAll('', document, true)).toThrow(/empty/u)
    utils.findAll('a', document, true)
    expect(error).toHaveBeenCalledTimes(2)
  })

  it('getElement', async () => {
    const { utils } = await setup()
    document.body.innerHTML = '<input id="name" /><div id="box"></div>'
    vi.spyOn(utils, 'warn').mockReturnValue(undefined)
    vi.spyOn(utils, 'waitToDetect').mockImplementation(selector => Promise.resolve(utils.findOne(selector, document, true)))
    const found = await utils.getElement('#name', HTMLInputElement)
    expect(found.ok).toBe(true)
    await expect(utils.getElement('#none', HTMLInputElement)).resolves.toStrictEqual({ error: 'no element found for selector "#none"', ok: false })
    await expect(utils.getElement('#box', HTMLInputElement)).resolves.toStrictEqual({ error: 'element found for selector "#box" is not a HTMLInputElement', ok: false })
    const direct = await utils.getElement('#name', HTMLInputElement, false)
    expect(direct.ok).toBe(true)
  })

  it('waitToDetect finds or gives up', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'warn').mockReturnValue(undefined)
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    document.body.innerHTML = '<span id="here"></span>'
    await expect(utils.waitToDetect('#here', 1)).resolves.toBeInstanceOf(HTMLElement)
    await expect(utils.waitToDetect('#gone', 1)).resolves.toBeUndefined()
    expect(log).toHaveBeenCalledWith('test :', 'stop searching after 5 fails to detect : "#gone"')
  })

  it('hideElement in normal and debug mode', async () => {
    const { debugUtils, utils } = await setup()
    const element = document.createElement('div')
    utils.hideElement(element, 'because')
    expect(element.style.display).toBe('none')
    expect(element.style.visibility).toBe('hidden')
    expect(element.dataset.hiddenCause).toBe('because')
    const other = document.createElement('div')
    debugUtils.hideElement(other, 'debug')
    expect(other.style.visibility).toBe('visible')
    expect(other.style.opacity).toBe('1')
    expect(other.style.boxShadow).toBe('0 0 10px red')
  })

  it('hideElements', async () => {
    const { utils } = await setup()
    const debug = vi.spyOn(utils, 'debug').mockReturnValue(undefined)
    document.body.innerHTML = '<p class="x">1</p><p class="y">2</p>'
    utils.hideElements({ first: '.x', second: '.y' }, 'ads')
    expect(document.querySelectorAll('[data-hidden-cause="ads"]')).toHaveLength(2)
    expect(debug).toHaveBeenCalledWith('hideElements has hidden 2 elements')
    debug.mockClear()
    utils.hideElements({ first: '.x' }, 'ads')
    expect(debug).not.toHaveBeenCalled()
  })

  it('injectStyles', async () => {
    const { utils } = await setup()
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined)
    utils.injectStyles()
    expect(log).toHaveBeenCalledWith('test :', 'cannot inject empty style stuff')
    const insert = vi.spyOn(document.head, 'insertAdjacentHTML').mockReturnValue(undefined)
    utils.injectStyles('https://example.com/style.css')
    expect(insert).toHaveBeenCalledWith('beforeend', '<link rel="stylesheet" href="https://example.com/style.css" />')
    utils.injectStyles('https://example.com/a.css\nbody { color: red }')
    utils.injectStyles('https://example.com/image')
    utils.injectStyles('body { color: red }')
    expect(document.body.querySelectorAll('style')).toHaveLength(3)
  })

  it('onPageMutation ignores toasts, the automation ui, text nodes and removals', async () => {
    const { utils } = await setup()
    const callback = vi.fn<(...parameters: unknown[]) => void>()
    const observer = utils.onPageMutation(callback)
    const added = document.createElement('div')
    document.body.append(added)
    await utils.sleep(5)
    expect(callback).toHaveBeenCalledExactlyOnceWith(added)
    const toast = document.createElement('div')
    toast.className = 'shu-toast'
    document.body.append(toast)
    await utils.sleep(5)
    const ui = document.createElement('div')
    ui.dataset.shuAutomation = 'true'
    document.body.append(ui)
    await utils.sleep(5)
    document.body.append('some text')
    await utils.sleep(5)
    added.remove()
    await utils.sleep(5)
    observer.disconnect()
    expect(callback).toHaveBeenCalledOnce()
  })
})

describe('utils french helpers', () => {
  it('plural : 0 and 1 are singular in french, 2 and more are plural', async () => {
    const { utils } = await setup()
    expect(utils.plural(0)).toBe('')
    expect(utils.plural(1)).toBe('')
    expect(utils.plural(2)).toBe('s')
    expect(utils.plural(5)).toBe('s')
  })

  it('monthNames : 12 french months', async () => {
    const { utils } = await setup()
    expect(utils.monthNames).toHaveLength(12)
    expect(utils.monthNames[10]).toBe('novembre')
  })

  it('getLastDay : 30 days, 31 days and february in a regular and a leap year', async () => {
    const { utils } = await setup()
    expect(utils.getLastDay({ month: 11, year: 2026 })).toStrictEqual({ day: 30, month: 11, year: 2026 })
    expect(utils.getLastDay({ month: 12, year: 2026 }).day).toBe(31)
    expect(utils.getLastDay({ month: 2, year: 2026 }).day).toBe(28)
    expect(utils.getLastDay({ month: 2, year: 2028 }).day).toBe(29)
  })

  it('getClipboardErrorMessage : short messages instead of the browser ones', async () => {
    const { utils } = await setup()
    expect(utils.getClipboardErrorMessage(new Error("Failed to execute 'readText' on 'Clipboard': Document is not focused."))).toBe('Presse-papiers inaccessible : cliquez sur la page')
    expect(utils.getClipboardErrorMessage(new Error('Read permission denied.'))).toBe('Accès au presse-papiers refusé')
    expect(utils.getClipboardErrorMessage('NotAllowedError')).toBe('Accès au presse-papiers refusé')
    expect(utils.getClipboardErrorMessage(new Error('boom'))).toBe('Presse-papiers illisible')
  })
})

/**
 * Stub the browser features that happy-dom does not implement : animations, popovers, scroll and the reduced motion preference
 * @param isReduced true if the user asked to reduce the animations
 * @returns the spies
 */
function stubBrowser(isReduced = false) {
  const animate = vi.fn<(...args: unknown[]) => { addEventListener: (event: string, handler: () => void) => void; cancel: () => void }>(() => ({
    addEventListener: (_event, handler) => {
      handler()
    },
    cancel: vi.fn<() => void>(),
  }))
  // oxlint-disable-next-line typescript/unbound-method
  const originalMatches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function matches(this: Element, selector: string) {
    return selector === ':popover-open' ? (this as HTMLElement).dataset.open === 'true' : originalMatches.call(this, selector)
  })
  const scrollIntoView = vi.fn<() => void>()
  const showPopover = vi.fn<() => void>(function showPopover(this: HTMLElement) {
    this.dataset.open = 'true'
  })
  const hidePopover = vi.fn<() => void>(function hidePopover(this: HTMLElement) {
    this.dataset.open = 'false'
  })
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
  Element.prototype.scrollIntoView = scrollIntoView
  HTMLElement.prototype.showPopover = showPopover
  HTMLElement.prototype.hidePopover = hidePopover
  vi.stubGlobal('matchMedia', () => ({ matches: isReduced }))
  return { animate, hidePopover, scrollIntoView, showPopover }
}

/**
 * Create a button in the page
 * @param label the label of the button
 * @returns the button
 */
function addButton(label = 'target') {
  const button = document.createElement('button')
  button.textContent = label
  document.body.append(button)
  return button
}

/**
 * Get the fake cursor and the stop button added to the page
 * @returns the cursor and the stop button
 */
function getAutomationUi() {
  const stopButton = [...document.querySelectorAll('button')].find(item => item.textContent?.includes('Arrêter'))
  return { cursor: document.querySelector('div svg')?.parentElement, stopButton }
}

describe('utils automation', () => {
  it('isReducedMotion : follows the system preference', async () => {
    const { utils } = await setup()
    stubBrowser(true)
    expect(utils.isReducedMotion()).toBe(true)
    stubBrowser(false)
    expect(utils.isReducedMotion()).toBe(false)
  })

  it('animateSpawn : animates the element unless the motion is reduced', async () => {
    const { utils } = await setup()
    const button = addButton()
    const { animate: reducedAnimate } = stubBrowser(true)
    utils.animateSpawn(button)
    expect(reducedAnimate).not.toHaveBeenCalled()
    const { animate } = stubBrowser(false)
    utils.animateSpawn(button)
    expect(animate).toHaveBeenCalledOnce()
  })

  it('bringToFront : shows the element as a popover, again if it was already shown', async () => {
    const { utils } = await setup()
    const { hidePopover, showPopover } = stubBrowser()
    const button = addButton()
    utils.bringToFront(button)
    expect(button.popover).toBe('manual')
    expect(hidePopover).not.toHaveBeenCalled()
    expect(showPopover).toHaveBeenCalledOnce()
    utils.bringToFront(button)
    expect(hidePopover).toHaveBeenCalledOnce()
    expect(showPopover).toHaveBeenCalledTimes(2)
  })

  it('startAutomation : shows the cursor and the stop button, the stop button stops', async () => {
    const { utils } = await setup()
    stubBrowser()
    utils.startAutomation(addButton('start'))
    const { cursor, stopButton } = getAutomationUi()
    expect(cursor).toBeDefined()
    expect(stopButton).toBeDefined()
    expect(utils.isAutomationStopped).toBe(false)
    stopButton?.click()
    expect(utils.isAutomationStopped).toBe(true)
    expect(stopButton?.textContent).toBe('Arrêt en cours…')
  })

  it('startAutomation : the escape key stops, other keys do not', async () => {
    const { utils } = await setup()
    stubBrowser()
    utils.startAutomation(addButton('start'))
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(utils.isAutomationStopped).toBe(false)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(utils.isAutomationStopped).toBe(true)
  })

  it('startAutomation : starting again resets the stop and the previous ui', async () => {
    const { utils } = await setup()
    stubBrowser()
    const start = addButton('start')
    utils.startAutomation(start)
    utils.stopAutomation()
    utils.startAutomation(start)
    expect(utils.isAutomationStopped).toBe(false)
    expect(document.querySelectorAll('div svg')).toHaveLength(1)
  })

  it('endAutomation : removes the ui and the escape listener', async () => {
    const { utils } = await setup()
    stubBrowser()
    utils.startAutomation(addButton('start'))
    utils.endAutomation()
    const { cursor, stopButton } = getAutomationUi()
    expect(cursor).toBeUndefined()
    expect(stopButton).toBeUndefined()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(utils.isAutomationStopped).toBe(false)
  })

  it('stopAutomation : does nothing when no automation is running', async () => {
    const { Result, utils } = await setup()
    utils.stopAutomation()
    expect(utils.isAutomationStopped).toBe(false)
    await expect(utils.runSteps([() => Result.ok('free')])).resolves.toStrictEqual({ ok: true, value: 'free' })
  })

  it('pointAt : highlights the element, then restores the outline of the previous one', async () => {
    const { utils } = await setup()
    const { scrollIntoView } = stubBrowser()
    const first = addButton('first')
    first.style.outline = '1px solid red'
    const initialOutline = first.style.outline
    const second = addButton('second')
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    utils.startAutomation(addButton('start'))
    await utils.pointAt(first)
    expect(first.style.outline).toContain('rgb(49, 195, 102)')
    await utils.pointAt(second)
    expect(first.style.outline).toBe(initialOutline)
    expect(second.style.outline).toContain('rgb(49, 195, 102)')
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    utils.endAutomation()
  })

  it('clickLikeHuman : does not click when the user stopped during the cursor move', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockImplementation(() => {
      utils.stopAutomation()
      return Promise.resolve()
    })
    utils.startAutomation(addButton('start'))
    const target = addButton('target')
    const onClick = vi.fn<() => void>()
    target.addEventListener('click', onClick)
    await utils.clickLikeHuman(target)
    expect(onClick).not.toHaveBeenCalled()
    utils.endAutomation()
  })

  it('pointAt : does not highlight outside an automation', async () => {
    const { utils } = await setup()
    stubBrowser()
    const target = addButton('target')
    await utils.pointAt(target)
    expect(target.style.outline).toBe('')
  })

  it('pointAt : moves the fake cursor with a transition', async () => {
    const { utils } = await setup()
    stubBrowser()
    const sleep = vi.spyOn(utils, 'sleep').mockResolvedValue()
    utils.startAutomation(addButton('start'))
    await utils.pointAt(addButton('target'))
    const { cursor } = getAutomationUi()
    expect(cursor?.style.transition).toContain('600ms')
    expect(cursor?.style.transform).toContain('translate(')
    expect(sleep).toHaveBeenCalledWith(600)
  })

  it('pointAt : the fake cursor does not animate when the motion is reduced', async () => {
    const { utils } = await setup()
    stubBrowser(true)
    const sleep = vi.spyOn(utils, 'sleep').mockResolvedValue()
    utils.startAutomation(addButton('start'))
    await utils.pointAt(addButton('target'))
    expect(getAutomationUi().cursor?.style.transition).toBe('none')
    expect(sleep).toHaveBeenCalledWith(100)
  })

  it('clickLikeHuman : clicks without any automation running', async () => {
    const { utils } = await setup()
    stubBrowser()
    const target = addButton()
    const onClick = vi.fn<() => void>()
    target.addEventListener('click', onClick)
    await utils.clickLikeHuman(target)
    expect(onClick).toHaveBeenCalledOnce()
    expect(document.querySelectorAll('div')).toHaveLength(0)
  })

  it('clickLikeHuman : shows a ring around the click while an automation is running', async () => {
    const { utils } = await setup()
    const { animate } = stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    utils.startAutomation(addButton('start'))
    const target = addButton()
    const onClick = vi.fn<() => void>()
    target.addEventListener('click', onClick)
    await utils.clickLikeHuman(target)
    expect(onClick).toHaveBeenCalledOnce()
    expect(animate.mock.calls.length).toBeGreaterThan(2)
    expect(document.querySelectorAll('div')).toHaveLength(1) // the ring removed itself at the end of its animation, only the cursor stays
  })

  it('clickLikeHuman : no ring when the motion is reduced', async () => {
    const { utils } = await setup()
    const { animate } = stubBrowser(true)
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    utils.startAutomation(addButton('start'))
    await utils.clickLikeHuman(addButton())
    expect(animate).toHaveBeenCalledOnce() // only the highlight pulse of the target
  })

  it('clickElement : clicks the element found', async () => {
    const { utils } = await setup()
    stubBrowser()
    const target = addButton()
    const onClick = vi.fn<() => void>()
    target.addEventListener('click', onClick)
    vi.spyOn(utils, 'getElement').mockResolvedValue({ ok: true, value: target })
    await expect(utils.clickElement('button')).resolves.toStrictEqual({ ok: true, value: '' })
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('clickElement : returns the error when the element is not found', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'getElement').mockResolvedValue({ error: 'not found', ok: false })
    await expect(utils.clickElement('button')).resolves.toStrictEqual({ error: 'not found', ok: false })
  })

  it('fillField : does not fill when the user stopped during the cursor move', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockImplementation(() => {
      utils.stopAutomation()
      return Promise.resolve()
    })
    utils.startAutomation(addButton('start'))
    document.body.append(document.createElement('input'))
    await expect(utils.fillField({ selector: 'input', type: HTMLInputElement, value: 'hello' })).resolves.toStrictEqual({ error: utils.automationStopMessage, ok: false })
    expect(document.querySelector('input')?.value).toBe('')
    utils.endAutomation()
  })

  it('fillField : fills the field, typed like a human or not', async () => {
    const { utils } = await setup()
    stubBrowser()
    const input = document.createElement('input')
    document.body.append(input)
    vi.spyOn(utils, 'getElement').mockResolvedValue({ ok: true, value: input })
    const fillInput = vi.spyOn(utils, 'fillInput').mockResolvedValue()
    const fillLikeHuman = vi.spyOn(utils, 'fillLikeHuman').mockResolvedValue()
    await expect(utils.fillField({ selector: 'input', type: HTMLInputElement, value: 12 })).resolves.toStrictEqual({ ok: true, value: '' })
    expect(fillInput).toHaveBeenCalledWith(input, 12)
    await utils.fillField({ isTypedLikeHuman: true, selector: 'input', type: HTMLInputElement, value: 'hello' })
    expect(fillLikeHuman).toHaveBeenCalledWith(input, 'hello')
  })

  it('fillField : returns the error when the field is not found', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'getElement').mockResolvedValue({ error: 'not found', ok: false })
    await expect(utils.fillField({ selector: 'input', type: HTMLInputElement, value: 'hello' })).resolves.toStrictEqual({ error: 'not found', ok: false })
  })
})

/**
 * Set if the document has the focus
 * @param hasFocus true if the document has the focus
 * @returns nothing
 */
function setFocus(hasFocus: boolean) {
  vi.spyOn(document, 'hasFocus').mockReturnValue(hasFocus)
}

/**
 * Add a calendar to the page, its buttons really change the displayed month
 * @param shown the month shown at first
 * @param isWorking false if the next and previous buttons do nothing
 * @returns the buttons
 */
function addCalendar(shown: { month: number; year: number }, isWorking = true) {
  const monthNames = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
  let { month, year } = shown
  document.body.innerHTML = '<button class="open">open</button>'
  const head = document.createElement('div')
  head.className = 'head'
  const days = document.createElement('div')
  days.className = 'days'
  const previous = document.createElement('button')
  previous.className = 'previous'
  const next = document.createElement('button')
  next.className = 'next'
  document.body.append(head, previous, next, days)
  const render = () => {
    head.textContent = `${monthNames[month - 1]} ${year}`
    days.innerHTML = [29, 30, 31].map(day => `<button class="day">${day}</button>`).join('')
  }
  render()
  const move = (step: number) => {
    if (!isWorking) return
    month += step
    if (month === 0) [month, year] = [12, year - 1]
    if (month === 13) [month, year] = [1, year + 1]
    render()
  }
  previous.addEventListener('click', () => move(-1))
  next.addEventListener('click', () => move(1))
  const onDay = vi.fn<() => void>()
  days.addEventListener('click', onDay)
  return { head, onDay }
}

describe('utils generic helpers', () => {
  it('formatDate : pads the day and the month', async () => {
    const { utils } = await setup()
    expect(utils.formatDate({ day: 30, month: 11, year: 2026 })).toBe('30/11/2026')
    expect(utils.formatDate({ day: 5, month: 3, year: 2026 })).toBe('05/03/2026')
  })

  it('getMonthLabel : french month name and year', async () => {
    const { utils } = await setup()
    expect(utils.getMonthLabel({ month: 11, year: 2026 })).toBe('novembre 2026')
    expect(utils.getMonthLabel({ month: 2, year: 2026 })).toBe('février 2026')
  })

  it('parseClipboardTable : empty text, text without cells, and real cells', async () => {
    const { utils } = await setup()
    expect(utils.parseClipboardTable(' \n ')).toStrictEqual({ error: 'Presse-papiers vide', ok: false })
    expect(utils.parseClipboardTable('hello')).toStrictEqual({ error: 'Le presse-papiers ne contient pas de cellules de tableur', ok: false })
    expect(utils.parseClipboardTable('a\tb\r\nc\td\r\n\r\n')).toStrictEqual({
      ok: true,
      value: [
        ['a', 'b'],
        ['c', 'd'],
      ],
    })
  })

  it('pause : waits then returns ok', async () => {
    const { utils } = await setup()
    const sleep = vi.spyOn(utils, 'sleep').mockResolvedValue()
    await expect(utils.pause(250)).resolves.toStrictEqual({ ok: true, value: '' })
    expect(sleep).toHaveBeenCalledWith(250)
  })

  it('readClipboardSafe : the text, or a short french error', async () => {
    const { utils } = await setup()
    const readClipboard = vi.spyOn(utils, 'readClipboard').mockResolvedValueOnce('hello')
    await expect(utils.readClipboardSafe()).resolves.toStrictEqual({ ok: true, value: 'hello' })
    readClipboard.mockRejectedValueOnce(new Error('Document is not focused'))
    await expect(utils.readClipboardSafe()).resolves.toStrictEqual({ error: 'Presse-papiers inaccessible : cliquez sur la page', ok: false })
  })

  it('findByText : the exact text only, spaces around are ignored', async () => {
    const { utils } = await setup()
    document.body.innerHTML = '<ul><li>Abonnement téléphone</li><li> Abonnement </li></ul>'
    expect(utils.findByText('li', 'Abonnement')?.textContent).toBe(' Abonnement ')
    expect(utils.findByText('li', 'Gaz')).toBeUndefined()
  })

  it('getElementByText : found, not found, wrong type', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    document.body.innerHTML = '<button class="x">Annuler</button><button>Enregistrer</button><p class="x">Texte</p>'
    const found = await utils.getElementByText('button', 'Enregistrer', HTMLButtonElement)
    expect(found.ok && found.value.textContent).toBe('Enregistrer')
    await expect(utils.getElementByText('button', 'Supprimer')).resolves.toStrictEqual({ error: 'Élément "Supprimer" introuvable sur la page', ok: false })
    await expect(utils.getElementByText('.x', 'Texte', HTMLButtonElement)).resolves.toStrictEqual({ error: 'Élément "Texte" introuvable sur la page', ok: false })
    await expect(utils.getElementByText('button', 'Annuler')).resolves.toMatchObject({ ok: true })
  })

  it('getElementByText : the error when no candidate exists', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'getElement').mockResolvedValue({ error: 'no candidate', ok: false })
    await expect(utils.getElementByText('button', 'Enregistrer')).resolves.toStrictEqual({ error: 'no candidate', ok: false })
  })

  it('clickByText : clicks the element that has the text, or returns the error', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    const target = addButton('Enregistrer')
    const onClick = vi.fn<() => void>()
    target.addEventListener('click', onClick)
    await expect(utils.clickByText('button', 'Enregistrer')).resolves.toStrictEqual({ ok: true, value: '' })
    expect(onClick).toHaveBeenCalledOnce()
    await expect(utils.clickByText('button', 'Supprimer')).resolves.toMatchObject({ ok: false })
  })

  it('checkSelectors : ok when all are found, else the broken names', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    document.body.innerHTML = '<h1>Title</h1>'
    const selectors = { save: 'button.save', title: 'h1' }
    await expect(utils.checkSelectors(selectors, ['title'])).resolves.toStrictEqual({ ok: true, value: '' })
    await expect(utils.checkSelectors(selectors, ['title', 'save'])).resolves.toStrictEqual({ error: 'Le site a changé son interface, ces sélecteurs ne trouvent plus rien : save', ok: false })
  })

  it('checkSelectors : an unknown name is reported as broken', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'getElement').mockResolvedValue({ error: 'nope', ok: false })
    await expect(utils.checkSelectors({}, ['missing'])).resolves.toMatchObject({ ok: false })
  })
})

describe('utils onUserReturn', () => {
  it('calls back with retries when the user returns, with the focus, the visibility or the mouse', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    setFocus(false)
    const refresh = vi.fn<() => void>()
    const stop = utils.onUserReturn(refresh)
    globalThis.dispatchEvent(new Event('focus'))
    vi.advanceTimersByTime(2000)
    expect(refresh).toHaveBeenCalledTimes(4)
    document.dispatchEvent(new Event('mouseover'))
    vi.advanceTimersByTime(2000)
    expect(refresh).toHaveBeenCalledTimes(8)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(2000)
    expect(refresh).toHaveBeenCalledTimes(8)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(2000)
    expect(refresh).toHaveBeenCalledTimes(12)
    stop()
  })

  it('does not stack timers when the mouse events come in a burst', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    setFocus(false)
    const refresh = vi.fn<() => void>()
    const stop = utils.onUserReturn(refresh)
    for (let index = 0; index < 50; index += 1) document.dispatchEvent(new Event('mouseover'))
    vi.advanceTimersByTime(2000)
    expect(refresh).toHaveBeenCalledTimes(4)
    stop()
  })

  it('calls back at each interval only while the document has the focus, until stopped', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const refresh = vi.fn<() => void>()
    const stop = utils.onUserReturn(refresh, 1000)
    setFocus(false)
    vi.advanceTimersByTime(3000)
    expect(refresh).not.toHaveBeenCalled()
    setFocus(true)
    vi.advanceTimersByTime(2000)
    expect(refresh).toHaveBeenCalledTimes(2)
    stop()
    globalThis.dispatchEvent(new Event('focus'))
    vi.advanceTimersByTime(5000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})

describe('utils pickDate', () => {
  const calendar = { days: '.day', head: '.head', next: '.next', previous: '.previous' }
  const date = { day: 30, month: 11, year: 2026 }

  it('picks the day when the month is already shown', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    const { onDay } = addCalendar({ month: 11, year: 2026 })
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toStrictEqual({ ok: true, value: '' })
    expect(onDay).toHaveBeenCalledOnce()
  })

  it('goes to the previous months', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    const { head } = addCalendar({ month: 1, year: 2027 })
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toMatchObject({ ok: true })
    expect(head.textContent).toBe('novembre 2026')
  })

  it('goes to the next months', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    const { head } = addCalendar({ month: 9, year: 2026 })
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toMatchObject({ ok: true })
    expect(head.textContent).toBe('novembre 2026')
  })

  it('gives up when the month never shows up', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    addCalendar({ month: 1, year: 2027 }, false)
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toStrictEqual({ error: "Impossible d'afficher le mois novembre 2026 dans le calendrier", ok: false })
  })

  it('returns the error when the day does not exist', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    addCalendar({ month: 11, year: 2026 })
    await expect(utils.pickDate({ calendar, date: { day: 12, month: 11, year: 2026 }, openSelector: '.open' })).resolves.toStrictEqual({ error: 'Jour 12 introuvable dans le calendrier', ok: false })
  })

  it('returns the error when the calendar can not be opened or has no title', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    document.body.innerHTML = ''
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toMatchObject({ ok: false })
    document.body.innerHTML = '<button class="open">open</button>'
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toMatchObject({ ok: false })
  })

  it('returns the error when a navigation button is missing', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    document.body.innerHTML = '<button class="open">open</button><div class="head">janvier 2027</div>'
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toMatchObject({ ok: false })
  })

  it('handles a title without any year', async () => {
    const { utils } = await setup()
    stubBrowser()
    vi.spyOn(utils, 'sleep').mockResolvedValue()
    document.body.innerHTML = '<button class="open">open</button><div class="head"></div><button class="previous">p</button><button class="next">n</button>'
    await expect(utils.pickDate({ calendar, date, openSelector: '.open' })).resolves.toMatchObject({ ok: false })
  })
})

describe('utils runAutomation', () => {
  it('runs the task between the start and the end of the automation, then shows the result', async () => {
    const { Result, utils } = await setup()
    const start = vi.spyOn(utils, 'startAutomation').mockReturnValue()
    const end = vi.spyOn(utils, 'endAutomation').mockReturnValue()
    const showResult = vi.spyOn(utils, 'showResult').mockReturnValue()
    const result = await utils.runAutomation(addButton(), () => Promise.resolve(Result.ok('done')))
    expect(result).toStrictEqual({ ok: true, value: 'done' })
    expect(start).toHaveBeenCalledOnce()
    expect(end).toHaveBeenCalledOnce()
    expect(showResult).toHaveBeenCalledWith({ ok: true, value: 'done' })
  })

  it('only logs when the user stopped it', async () => {
    const { Result, utils } = await setup()
    vi.spyOn(utils, 'startAutomation').mockReturnValue()
    vi.spyOn(utils, 'endAutomation').mockReturnValue()
    const showResult = vi.spyOn(utils, 'showResult').mockReturnValue()
    const showLog = vi.spyOn(utils, 'showLog').mockReturnValue()
    await utils.runAutomation(addButton(), () => Promise.resolve(Result.error(utils.automationStopMessage)))
    expect(showLog).toHaveBeenCalledWith(utils.automationStopMessage)
    expect(showResult).not.toHaveBeenCalled()
  })

  it('always ends the automation, even when the task throws', async () => {
    const { utils } = await setup()
    vi.spyOn(utils, 'startAutomation').mockReturnValue()
    const end = vi.spyOn(utils, 'endAutomation').mockReturnValue()
    await expect(
      utils.runAutomation(addButton(), () => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(end).toHaveBeenCalledOnce()
  })
})

describe('utils watchClipboard', () => {
  it('tells the clipboard at start, then only when it changes', async () => {
    const { Result, utils } = await setup()
    const read = vi.spyOn(utils, 'readClipboardSafe').mockResolvedValue(Result.ok('first'))
    const onChange = vi.fn<(clipboard: unknown) => void>()
    const { check, stop } = utils.watchClipboard(onChange)
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledOnce())
    expect(onChange).toHaveBeenLastCalledWith({ ok: true, value: 'first' })
    await check()
    expect(onChange).toHaveBeenCalledOnce()
    read.mockResolvedValue(Result.error('Presse-papiers vide'))
    await check()
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith({ error: 'Presse-papiers vide', ok: false })
    stop()
  })

  it('ignores a slow read that finishes after a more recent one', async () => {
    const { Result, utils } = await setup()
    const resolvers: ((value: unknown) => void)[] = []
    // oxlint-disable-next-line promise/avoid-new, vitest/prefer-mock-return-shorthand, no-promise-executor-return
    vi.spyOn(utils, 'readClipboardSafe').mockImplementation(() => new Promise(resolve => void resolvers.push(resolve as (value: unknown) => void)))
    const onChange = vi.fn<(clipboard: unknown) => void>()
    const { check, stop } = utils.watchClipboard(onChange)
    const second = check()
    resolvers[1]?.(Result.ok('new'))
    await second
    resolvers[0]?.(Result.ok('old'))
    await Promise.resolve()
    await Promise.resolve()
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange).toHaveBeenLastCalledWith({ ok: true, value: 'new' })
    stop()
  })

  it('checks when the user comes back to the page', async () => {
    const { Result, utils } = await setup()
    vi.useFakeTimers()
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    const read = vi.spyOn(utils, 'readClipboardSafe').mockResolvedValue(Result.ok('first'))
    const onChange = vi.fn<(clipboard: unknown) => void>()
    const { stop } = utils.watchClipboard(onChange)
    await vi.advanceTimersByTimeAsync(0)
    expect(onChange).toHaveBeenCalledOnce()
    read.mockResolvedValue(Result.ok('second'))
    globalThis.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith({ ok: true, value: 'second' })
    stop()
  })

  it('stops by itself when the owner leaves the page', async () => {
    const { Result, utils } = await setup()
    vi.useFakeTimers()
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    const read = vi.spyOn(utils, 'readClipboardSafe').mockResolvedValue(Result.ok('first'))
    const onChange = vi.fn<(clipboard: unknown) => void>()
    const owner = addButton()
    utils.watchClipboard(onChange, owner)
    await vi.advanceTimersByTimeAsync(0)
    expect(onChange).toHaveBeenCalledOnce()
    owner.remove()
    read.mockResolvedValue(Result.ok('second'))
    await vi.advanceTimersByTimeAsync(10_000)
    expect(onChange).toHaveBeenCalledOnce()
    const readsAfterStop = read.mock.calls.length
    await vi.advanceTimersByTimeAsync(10_000)
    expect(read).toHaveBeenCalledTimes(readsAfterStop)
  })

  it('keeps watching while the owner is on the page', async () => {
    const { Result, utils } = await setup()
    vi.useFakeTimers()
    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    const read = vi.spyOn(utils, 'readClipboardSafe').mockResolvedValue(Result.ok('first'))
    const onChange = vi.fn<(clipboard: unknown) => void>()
    const { stop } = utils.watchClipboard(onChange, addButton())
    await vi.advanceTimersByTimeAsync(0)
    read.mockResolvedValue(Result.ok('second'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(onChange).toHaveBeenCalledTimes(2)
    stop()
  })
})

describe('utils buttons', () => {
  it('createButton : a primary button by default, with the id, label, title and attributes', async () => {
    const { utils } = await setup()
    const button = utils.createButton({ attributes: { 'data-x': '1' }, id: 'go', label: 'Go', title: 'Let us go' })
    expect(button.id).toBe('go')
    expect(button.textContent).toBe('Go')
    expect(button.title).toBe('Let us go')
    expect(button.type).toBe('button')
    expect(button.dataset.x).toBe('1')
    expect(button.style.backgroundColor).toBe('rgb(49, 195, 102)')
    expect(button.style.cursor).toBe('pointer')
  })

  it('createButton : works without any option', async () => {
    const { utils } = await setup()
    const button = utils.createButton()
    expect(button.id).toBe('')
    expect(button.textContent).toBe('')
  })

  it('styleButton : primary, secondary and error looks, also on the buttons of the site', async () => {
    const { utils } = await setup()
    const button = addButton()
    utils.styleButton(button, 'secondary')
    expect(button.style.backgroundColor).toBe('white')
    expect(button.style.color).toBe(utils.theme.neutral)
    utils.styleButton(button, 'error')
    expect(button.style.backgroundColor).toBe(utils.theme.error)
    utils.styleButton(button, 'primary')
    expect(button.style.backgroundColor).toBe(utils.theme.accent)
  })

  it('updateButton : text, title, kind, and the cursor follows the disabled state', async () => {
    const { utils } = await setup()
    const button = utils.createButton()
    utils.updateButton(button, { disabled: true, kind: 'error', text: 'Nope', title: 'Why not' })
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe('Nope')
    expect(button.title).toBe('Why not')
    expect(button.style.backgroundColor).toBe(utils.theme.error)
    expect(button.style.cursor).toBe('not-allowed')
    utils.updateButton(button, { text: 'Go' })
    expect(button.disabled).toBe(false)
    expect(button.title).toBe('')
    expect(button.style.backgroundColor).toBe(utils.theme.accent)
    expect(button.style.cursor).toBe('pointer')
  })
})

describe('utils theme', () => {
  it('has the accent, error and neutral colors shared by the interfaces', async () => {
    const { utils } = await setup()
    expect(utils.theme.accent).toBe('rgb(49, 195, 102)')
    expect(utils.theme.error).toBe('#d32f2f')
    expect(utils.theme.neutral).toBe('#344054')
  })
})

describe('utils onPageChange', () => {
  it('logs the failure of an async start instead of leaving an unhandled rejection', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const warn = vi.spyOn(utils, 'warn').mockReturnValue()
    utils.onPageChange(() => Promise.reject(new Error('boom')), { events: [], wait: 100 })
    await vi.advanceTimersByTimeAsync(200)
    expect(warn).toHaveBeenCalledWith('onPageChange : "page-start" failed', expect.any(Error))
  })

  it('runs at start, on scroll, on page change and on new elements by default, debounced', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const onUrlChange = vi.spyOn(utils, 'onUrlChange').mockResolvedValue()
    const onPageMutation = vi.spyOn(utils, 'onPageMutation').mockReturnValue(new MutationObserver(() => undefined))
    const start = vi.fn<(reason: string) => void>()
    utils.onPageChange(start)
    await vi.advanceTimersByTimeAsync(500)
    expect(start).toHaveBeenLastCalledWith('page-start')
    globalThis.dispatchEvent(new Event('scroll'))
    await vi.advanceTimersByTimeAsync(500)
    expect(start).toHaveBeenLastCalledWith('page-scroll')
    const [onChange] = onUrlChange.mock.calls[0] as [() => void]
    onChange()
    await vi.advanceTimersByTimeAsync(500)
    expect(start).toHaveBeenLastCalledWith('page-url')
    const [onMutation] = onPageMutation.mock.calls[0] as [() => void]
    onMutation()
    await vi.advanceTimersByTimeAsync(500)
    expect(start).toHaveBeenLastCalledWith('page-mutation')
    globalThis.dispatchEvent(new Event('click'))
    globalThis.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(500)
    expect(start).toHaveBeenCalledTimes(4)
  })

  it('only listens to the wanted events, with the wanted wait', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    const onUrlChange = vi.spyOn(utils, 'onUrlChange').mockResolvedValue()
    const onPageMutation = vi.spyOn(utils, 'onPageMutation').mockReturnValue(new MutationObserver(() => undefined))
    const start = vi.fn<(reason: string) => void>()
    utils.onPageChange(start, { events: ['click', 'focus'], wait: 1000 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(start).toHaveBeenCalledOnce()
    globalThis.dispatchEvent(new Event('scroll'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(start).toHaveBeenCalledOnce()
    globalThis.dispatchEvent(new Event('click'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(start).toHaveBeenLastCalledWith('page-click')
    globalThis.dispatchEvent(new Event('focus'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(start).toHaveBeenLastCalledWith('page-focus')
    expect(onUrlChange).not.toHaveBeenCalled()
    expect(onPageMutation).not.toHaveBeenCalled()
  })

  it('returns the debounced function to run it on demand', async () => {
    const { utils } = await setup()
    vi.useFakeTimers()
    vi.spyOn(utils, 'onUrlChange').mockResolvedValue()
    vi.spyOn(utils, 'onPageMutation').mockReturnValue(new MutationObserver(() => undefined))
    const start = vi.fn<(reason: string) => void>()
    const debounced = utils.onPageChange(start)
    await vi.advanceTimersByTimeAsync(500)
    const onDemand = debounced('on-demand')
    await vi.advanceTimersByTimeAsync(500)
    await onDemand
    expect(start).toHaveBeenLastCalledWith('on-demand')
  })
})

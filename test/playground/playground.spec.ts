/// <reference types="vite/client" />
import { expect, it, vi } from 'vitest'
import html from '../../index.html?raw'
import script from '../../playground/index.js?raw'

it('keeps the SVG live while PDF updates are paused', async () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  try {
    const page = frame.contentDocument!
    const win = frame.contentWindow!
    const cards = new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelector('.cards-container')!
    page.body.append(page.importNode(cards, true))
    const auto = page.querySelector<HTMLInputElement>('#auto-update')!
    const button = page.querySelector<HTMLButtonElement>('#update-pdf')!
    const render = vi.fn()
    let change: () => void
    let value = ''
    const doc = {
      getValue: () => value,
      setValue(text: string) {
        value = text
        change()
      }
    }
    Object.assign(win, {
      CodeMirror: () => ({ getDoc: () => doc, on: (_: string, f: () => void) => (change = f) }),
      DOMPurify: { addHook() {}, sanitize: (text: string) => text },
      jspdf: {
        jsPDF: class {
          svg = render
          output = () => 'about:blank'
        }
      }
    })
    win.history.replaceState = () => {}
    const entry = page.createElement('script')
    entry.textContent = script
    page.body.append(entry)

    expect(auto.checked).toBe(true)
    expect(button.disabled).toBe(true)
    auto.click()
    doc.setValue('<svg><text>one</text></svg>')
    await vi.waitFor(() =>
      expect(page.querySelector('#svg-container text')?.textContent).toBe('one')
    )
    expect(render).not.toHaveBeenCalled()

    doc.setValue('<svg><text>two</text></svg>')
    button.click()
    expect(render).toHaveBeenCalledOnce()
    expect(render.mock.calls[0][0].textContent).toBe('two')
    auto.click()
    expect(button.disabled).toBe(true)
    expect(render).toHaveBeenCalledTimes(2)
  } finally {
    frame.remove()
  }
})

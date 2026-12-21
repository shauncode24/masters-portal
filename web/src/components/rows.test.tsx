import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { QuietCell, RowField } from './rows'

afterEach(cleanup)

function Row() {
  const [value, setValue] = useState('')
  return <RowField label="Title" value={value} onChange={(e) => setValue(e.target.value)} />
}

function Cell() {
  const [value, setValue] = useState('')
  return <QuietCell label="Code" value={value} onChange={setValue} />
}

describe('typing into an empty field', () => {
  it('keeps a row field in place after the first character', () => {
    render(<Row />)
    const box = screen.getByRole('textbox', { name: 'Title' })
    box.focus()
    fireEvent.change(box, { target: { value: 'a' } })
    expect(screen.getByRole('textbox', { name: 'Title' })).toBe(box)
    expect(document.activeElement).toBe(box)
  })

  it('folds a row field to text only when it is left', () => {
    render(<Row />)
    const box = screen.getByRole('textbox', { name: 'Title' })
    box.focus()
    fireEvent.change(box, { target: { value: 'abc' } })
    fireEvent.blur(box)
    expect(screen.queryByRole('textbox', { name: 'Title' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit Title' })).toBeTruthy()
  })

  it('keeps a table cell in place after the first character', () => {
    render(<Cell />)
    const box = screen.getByRole('textbox', { name: 'Code' })
    box.focus()
    fireEvent.change(box, { target: { value: 'C' } })
    expect(screen.getByRole('textbox', { name: 'Code' })).toBe(box)
    expect(document.activeElement).toBe(box)
  })
})
